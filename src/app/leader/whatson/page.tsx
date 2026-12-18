
"use client";

import * as React from "react";
import Link from "next/link";
import {
    ClipboardList,
    MoreHorizontal,
    Archive,
    FileEdit,
    PlusCircle,
    RotateCw,
    Ban,
    Trash2,
    Loader2,
    ArrowUpDown,
} from "lucide-react"
import { collection, query, where, onSnapshot, doc, updateDoc, deleteDoc } from "firebase/firestore";
import { useUser, useDoc, useFirestore, useMemoFirebase } from "@/firebase";
import { useToast } from "@/hooks/use-toast";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { updateWhatsonStatusAction, deleteWhatsonItemAction } from "@/lib/actions/whatsonActions";
import { PaginationControls } from "@/components/ui/pagination";

type ItemStatus = "Active" | "Temporarily Closed" | "Archived";

export type WhatsonItem = {
  id: string;
  title: string;
  category: string;
  status: ItemStatus;
  scope?: 'in' | 'around';
  areaName?: string;
};


const StatusBadge = ({ status }: { status: ItemStatus }) => {
  const statusStyles: { [key in ItemStatus]: { variant: "default" | "secondary" | "destructive" | "outline", className: string, text: string } } = {
    Active: { variant: "default", className: "bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300", text: "Active" },
    "Temporarily Closed": { variant: "secondary", className: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300", text: "Temporarily Closed" },
    Archived: { variant: "outline", className: "border-dashed", text: "Archived" },
  };

  const style = statusStyles[status] || { variant: "secondary", className: "", text: "Unknown" };

  return (
    <Badge variant={style.variant} className={cn("capitalize", style.className)}>
      {style.text}
    </Badge>
  );
};


const ItemRow = React.memo(({ item, onUpdateStatus, onDelete, demoPrefix = '' }: { item: WhatsonItem; onUpdateStatus: (id: string, status: ItemStatus) => void; onDelete: (id: string) => void; demoPrefix?: string; }) => {
    const { status } = item;
    return (
        <TableRow>
            <TableCell className="font-medium">
                <div className="flex items-center gap-2 flex-wrap">
                    <span>{item.title}</span>
                    {item.scope === 'around' ? (
                        <Badge variant="outline" className="text-[10px] bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 font-semibold">
                            Around {item.areaName ? `· ${item.areaName}` : ''}
                        </Badge>
                    ) : (
                        <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 font-semibold">
                            In Town
                        </Badge>
                    )}
                </div>
            </TableCell>
            <TableCell>{item.category}</TableCell>
            <TableCell><StatusBadge status={status} /></TableCell>
            <TableCell className="text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="h-8 w-8 p-0">
                      <span className="sr-only">Open menu</span>
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>Actions</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                        <Link href={`${demoPrefix}/leader/whatson/edit/${item.id}`}><FileEdit className="mr-2 h-4 w-4" />Edit Listing</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {status === 'Active' && <DropdownMenuItem onClick={() => onUpdateStatus(item.id, 'Temporarily Closed')}><Ban className="mr-2 h-4 w-4" />Temporarily Close</DropdownMenuItem>}
                    {status === 'Temporarily Closed' && <DropdownMenuItem onClick={() => onUpdateStatus(item.id, 'Active')}><RotateCw className="mr-2 h-4 w-4" />Re-activate</DropdownMenuItem>}
                    {status !== 'Archived' && <DropdownMenuItem onClick={() => onUpdateStatus(item.id, 'Archived')}><Archive className="mr-2 h-4 w-4" />Archive Listing</DropdownMenuItem>}
                    {status === 'Archived' && (
                        <>
                            <DropdownMenuItem onClick={() => onUpdateStatus(item.id, 'Active')}><RotateCw className="mr-2 h-4 w-4" />Re-activate</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onDelete(item.id)}>
                                <Trash2 className="mr-2 h-4 w-4"/>Delete Permanently
                            </DropdownMenuItem>
                        </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
            </TableCell>
        </TableRow>
    );
});
ItemRow.displayName = 'ItemRow';

const TABS: { value: string, label: string }[] = [
    { value: "all", label: "All Items" },
    { value: "Active", label: "Active" },
    { value: "Temporarily Closed", label: "Temporarily Closed" },
    { value: "Archived", label: "Archived" },
];


export default function LeaderWhatsonPage() {
    const { user, isUserLoading } = useUser();
    const db = useFirestore();
    const userProfileRef = useMemoFirebase(() => (user && db ? doc(db, 'users', user.uid) : null), [user, db]);
    const { data: userProfile, isLoading: isProfileLoading } = useDoc(userProfileRef);

    const [whatsonItems, setWhatsonItems] = React.useState<WhatsonItem[]>([]);
    const [loading, setLoading] = React.useState(true);
    const { toast } = useToast();
    const [activeTab, setActiveTab] = React.useState("all");

    const [sorting, setSorting] = React.useState<{ key: keyof WhatsonItem; order: 'asc' | 'desc' }>({ key: 'title', order: 'asc' });
    const [pagination, setPagination] = React.useState({ pageIndex: 0, pageSize: 10 });

    
  const isDemo = typeof window !== 'undefined' && (sessionStorage.getItem('isDemoMode') === 'true' || window.location.pathname.startsWith('/demo'));
  const demoPrefix = isDemo ? '/demo' : '';
  const communityId = isDemo ? '9ayHMyZf4SRw2gof1AM9' : ((typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null) || (userProfile as any)?.impersonating?.communityId || (userProfile as any)?.primaryHomeCommunityId || (userProfile as any)?.homeCommunityId || (userProfile as any)?.communityId || 'N3SarfGXPLxBI7XcsinX');

  React.useEffect(() => {
        if (isUserLoading || isProfileLoading) return;
        
        if (!communityId || !db) {
            setLoading(false);
            return;
        }

        setLoading(true);
        const q = query(
            collection(db, "whatson"),
            where("communityId", "==", communityId)
        );

        const unsubscribe = onSnapshot(q, (querySnapshot) => {
            const itemsData: WhatsonItem[] = [];
            querySnapshot.forEach((doc) => {
                const data = doc.data();
                itemsData.push({ 
                    id: doc.id,
                    ...data
                } as WhatsonItem);
            });
            if (isDemo) {
                try {
                    const localItems: WhatsonItem[] = JSON.parse(
                        sessionStorage.getItem(`demo_whatson_${communityId}`) || 
                        localStorage.getItem(`demo_whatson_${communityId}`) || '[]'
                    );
                    const combined = [...localItems, ...itemsData.filter(d => !localItems.some(l => l.id === d.id))];
                    setWhatsonItems(combined);
                } catch (e) {
                    setWhatsonItems(itemsData);
                }
            } else {
                setWhatsonItems(itemsData);
            }
            setLoading(false);
        }, (error) => {
            console.error("Error fetching what's on items:", error);
            if (isDemo) {
                try {
                    const localItems: WhatsonItem[] = JSON.parse(
                        sessionStorage.getItem(`demo_whatson_${communityId}`) || 
                        localStorage.getItem(`demo_whatson_${communityId}`) || '[]'
                    );
                    setWhatsonItems(localItems);
                } catch (e) {}
            } else {
                toast({
                    title: "Error fetching data",
                    description: "Could not retrieve what's on items from the database.",
                    variant: "destructive"
                });
            }
            setLoading(false);
        });

        return () => unsubscribe();
    }, [userProfile, isUserLoading, isProfileLoading, db, communityId, isDemo, toast]);

    const onTabChange = (value: string) => {
        setActiveTab(value);
    }
    
    const handleUpdateStatus = async (id: string, status: ItemStatus) => {
        if (!communityId) return;
        if (id.startsWith('demo_')) {
            try {
                const localItems: WhatsonItem[] = JSON.parse(
                    sessionStorage.getItem(`demo_whatson_${communityId}`) || 
                    localStorage.getItem(`demo_whatson_${communityId}`) || '[]'
                );
                const updated = localItems.map(item => item.id === id ? { ...item, status } : item);
                sessionStorage.setItem(`demo_whatson_${communityId}`, JSON.stringify(updated));
                localStorage.setItem(`demo_whatson_${communityId}`, JSON.stringify(updated));
                setWhatsonItems(prev => prev.map(item => item.id === id ? { ...item, status } : item));
                toast({ title: "Status Updated", description: "The item's status has been changed." });
            } catch (e) {
                console.error(e);
            }
            return;
        }
        if (!db) return;
        const result = await updateWhatsonStatusAction({
            communityId: communityId,
            itemId: id,
            status,
        });
        if (result.success) {
            toast({ title: "Status Updated", description: "The item's status has been changed." });
        } else {
            toast({ title: "Error", description: result.error, variant: "destructive" });
        }
    }

    const handleDelete = async (id: string) => {
        if (!communityId) return;
        if (!window.confirm("Are you sure you want to permanently delete this listing?")) {
            return;
        }
        if (id.startsWith('demo_')) {
            try {
                const localItems: WhatsonItem[] = JSON.parse(
                    sessionStorage.getItem(`demo_whatson_${communityId}`) || 
                    localStorage.getItem(`demo_whatson_${communityId}`) || '[]'
                );
                const updated = localItems.filter(item => item.id !== id);
                sessionStorage.setItem(`demo_whatson_${communityId}`, JSON.stringify(updated));
                localStorage.setItem(`demo_whatson_${communityId}`, JSON.stringify(updated));
                setWhatsonItems(prev => prev.filter(item => item.id !== id));
                toast({ title: "Item Deleted", description: "The item has been permanently removed." });
            } catch (e) {
                console.error(e);
            }
            return;
        }
        if (!db) return;
        const result = await deleteWhatsonItemAction({
            communityId: communityId,
            itemId: id,
        });
        if (result.success) {
            toast({ title: "Item Deleted", description: "The item has been permanently removed." });
        } else {
            toast({ title: "Error", description: result.error, variant: "destructive" });
        }
    }

    const handleSort = (key: keyof WhatsonItem) => {
        setSorting(prev => ({
            key,
            order: prev.key === key && prev.order === 'asc' ? 'desc' : 'asc'
        }));
    };

    const sortedItems = React.useMemo(() => {
        let filtered = whatsonItems;
        if (activeTab !== 'all') {
            filtered = whatsonItems.filter(item => item.status === activeTab);
        }

        return [...filtered].sort((a,b) => {
            const valA = a[sorting.key] ?? '';
            const valB = b[sorting.key] ?? '';
            const order = sorting.order === 'asc' ? 1 : -1;
            if (valA < valB) return -1 * order;
            if (valA > valB) return 1 * order;
            return 0;
        });
    }, [whatsonItems, activeTab, sorting]);

    const paginatedItems = React.useMemo(() => {
        const start = pagination.pageIndex * pagination.pageSize;
        return sortedItems.slice(start, start + pagination.pageSize);
    }, [sortedItems, pagination]);

    const pageCount = Math.ceil(sortedItems.length / pagination.pageSize);
    
    return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight font-headline flex items-center gap-2">
            <ClipboardList className="h-8 w-8" />
            Manage "What's On"
        </h1>
        <p className="text-muted-foreground">
            Create and manage permanent attractions and venues for your community.
        </p>
      </div>

       <Card>
        <CardHeader>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <Tabs value={activeTab} onValueChange={onTabChange}>
                    <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 h-auto">
                        {TABS.map(tab => (
                            <TabsTrigger key={tab.value} value={tab.value} className="text-xs sm:text-sm">
                                {tab.label}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
                 <Button asChild>
                    <Link href={`${demoPrefix}/leader/whatson/create`}>
                        <PlusCircle className="mr-2 h-4 w-4" /> Create Item
                    </Link>
                </Button>
            </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                    <TableHead><Button variant="ghost" onClick={() => handleSort('title')}>Item / Venue <ArrowUpDown className="ml-2 h-4 w-4" /></Button></TableHead>
                    <TableHead><Button variant="ghost" onClick={() => handleSort('category')}>Category <ArrowUpDown className="ml-2 h-4 w-4" /></Button></TableHead>
                    <TableHead><Button variant="ghost" onClick={() => handleSort('status')}>Status <ArrowUpDown className="ml-2 h-4 w-4" /></Button></TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading || isUserLoading || isProfileLoading ? (
                    <TableRow>
                        <TableCell colSpan={4} className="h-24 text-center">
                            <div className="flex justify-center items-center gap-2">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                <span>Loading items...</span>
                            </div>
                        </TableCell>
                    </TableRow>
                ) : paginatedItems.length > 0 ? (
                  paginatedItems.map((item) => (
                    <ItemRow key={item.id} item={item} onUpdateStatus={handleUpdateStatus} onDelete={handleDelete} demoPrefix={demoPrefix} />
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="h-24 text-center"
                    >
                      No items in this category.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
            <PaginationControls pagination={pagination} setPagination={setPagination} pageCount={pageCount} totalRows={sortedItems.length} />
        </CardContent>
      </Card>
    </div>
  );
}

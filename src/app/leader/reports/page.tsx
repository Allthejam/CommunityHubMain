'use client';

import * as React from 'react';
import {
  MoreHorizontal,
  CheckCircle,
  Eye,
  Loader2,
  ShieldAlert,
  Clock,
  ArrowUpDown,
  User,
  Save,
  Archive,
  AlertTriangle,
  Printer,
  Bot,
} from 'lucide-react';
import { collection, query, where, doc, onSnapshot } from 'firebase/firestore';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { format, isValid } from 'date-fns';
import { printReportAsPdf } from '@/lib/utils/report-pdf';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { FittedCardImage } from '@/components/ui/fitted-card-image';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  updateReportStatusAction,
  runReportsHousekeepingAction,
} from '@/lib/actions/reportActions';
import { PaginationControls } from '@/components/ui/pagination';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type ReportStatus = 'New' | 'In Progress' | 'Resolved' | 'Archived';

type Report = {
  id: string;
  subject: string;
  category: string;
  reporterName: string;
  createdAt: { toDate: () => Date } | any;
  status: ReportStatus;
  description: string;
  severity: 'Low' | 'Moderate' | 'Severe';
  image?: string;
  images?: string[];
  reporterId: string;
  resolutionNotes?: string;
  resolvedAt?: { toDate: () => Date } | any;
  resolvedBy?: string;
  acknowledgedAt?: { toDate: () => Date } | any;
  acknowledgedBy?: string;
  archivedAt?: { toDate: () => Date } | any;
  archivedBy?: string;
  archiveMode?: 'manual' | 'auto';
  communityId?: string;
  communityName?: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const ONE_YEAR_DAYS = 365;
const ONE_YEAR_WARNING_WINDOW_DAYS = 30; // Highlight when <= 30 days left until 1-year deletion

function parseReportDate(date: any): Date | null {
  if (!date) return null;
  if (typeof date?.toDate === 'function') {
    const d = date.toDate();
    return isValid(d) ? d : null;
  }
  if (date instanceof Date) {
    return isValid(date) ? date : null;
  }
  if (typeof date === 'object' && ('_seconds' in date || 'seconds' in date)) {
    const secs = date._seconds ?? date.seconds;
    const d = new Date(Number(secs) * 1000);
    return isValid(d) ? d : null;
  }
  const d = new Date(date);
  return isValid(d) ? d : null;
}

function getOneYearStatus(createdAt: any): {
  daysRemaining: number | null;
  permanentDeleteDate: Date | null;
  isApproachingOneYear: boolean;
} {
  const created = parseReportDate(createdAt);
  if (!created) {
    return { daysRemaining: null, permanentDeleteDate: null, isApproachingOneYear: false };
  }
  const deleteMs = created.getTime() + ONE_YEAR_DAYS * DAY_MS;
  const daysRemaining = Math.max(0, Math.ceil((deleteMs - Date.now()) / DAY_MS));
  return {
    daysRemaining,
    permanentDeleteDate: new Date(deleteMs),
    isApproachingOneYear: daysRemaining <= ONE_YEAR_WARNING_WINDOW_DAYS,
  };
}

const StatusBadge = ({ status }: { status: ReportStatus }) => {
  const statusConfig: { [key in ReportStatus]: string } = {
    New: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    'In Progress':
      'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Resolved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Archived: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  };
  return <Badge className={statusConfig[status]}>{status}</Badge>;
};

const SeverityBadge = ({ severity }: { severity: Report['severity'] }) => {
  const severityStyles = {
    Low: 'bg-gray-100 text-gray-800',
    Moderate: 'bg-yellow-100 text-yellow-800',
    Severe: 'bg-red-100 text-red-800',
  };
  return <Badge className={severityStyles[severity] || severityStyles.Moderate}>{severity}</Badge>;
};

const ACTIVE_TABS: { value: string; label: string }[] = [
  { value: 'all', label: 'All Active' },
  { value: 'New', label: 'New' },
  { value: 'In Progress', label: 'In Progress' },
  { value: 'Resolved', label: 'Resolved' },
];

export default function LeaderReportsPage() {
  const [isExportingPdf, setIsExportingPdf] = React.useState(false);
  const [exportingRowId, setExportingRowId] = React.useState<string | null>(null);
  const { user } = useUser();
  const db = useFirestore();
  const userProfileRef = useMemoFirebase(
    () => (user ? doc(db, 'users', user.uid) : null),
    [user, db]
  );
  const { data: userProfile, isLoading: profileLoading } = useDoc(userProfileRef);

  const { toast } = useToast();
  const [activeTab, setActiveTab] = React.useState('all');
  const [viewingReport, setViewingReport] = React.useState<Report | null>(null);
  const [resolutionNotes, setResolutionNotes] = React.useState('');
  const [isProcessing, setIsProcessing] = React.useState(false);

  const [sorting, setSorting] = React.useState<{ key: keyof Report; order: 'asc' | 'desc' }>({
    key: 'createdAt',
    order: 'desc',
  });
  const [pagination, setPagination] = React.useState({ pageIndex: 0, pageSize: 10 });

  const [archiveSorting, setArchiveSorting] = React.useState<{
    key: keyof Report;
    order: 'asc' | 'desc';
  }>({
    key: 'createdAt',
    order: 'asc', // Oldest (closest to 1-year permanent deletion) shown at the top of Archived table
  });
  const [archivePagination, setArchivePagination] = React.useState({
    pageIndex: 0,
    pageSize: 10,
  });

  const isDemo =
    typeof window !== 'undefined' &&
    (sessionStorage.getItem('isDemoMode') === 'true' ||
      window.location.pathname.startsWith('/demo'));
  const visitedId =
    typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityId') : null;
  const visitedName =
    typeof window !== 'undefined' ? sessionStorage.getItem('visitedCommunityName') : null;
  const communityId = isDemo
    ? '9ayHMyZf4SRw2gof1AM9'
    : visitedId ||
      (userProfile as any)?.impersonating?.communityId ||
      (userProfile as any)?.primaryHomeCommunityId ||
      (userProfile as any)?.homeCommunityId ||
      (userProfile as any)?.communityId ||
      'N3SarfGXPLxBI7XcsinX';
  const communityDocRef = useMemoFirebase(
    () => (communityId && db ? doc(db, 'communities', communityId) : null),
    [communityId, db]
  );
  const { data: communityDocData } = useDoc(communityDocRef);
  const activeCommunityName =
    (communityDocData as any)?.name ||
    (visitedId ? visitedName : null) ||
    (userProfile as any)?.impersonating?.communityName ||
    userProfile?.communityName ||
    'your community';

  const currentActorName =
    userProfile?.name || user?.displayName || user?.email || 'Community Leader';

  const [reports, setReports] = React.useState<Report[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Run automated housekeeping (auto-archive 6mo unopened / 3mo opened & purge 1yr+ expired reports)
  React.useEffect(() => {
    if (!communityId || isDemo) return;
    runReportsHousekeepingAction({ communityId }).catch((err) =>
      console.warn('Report housekeeping check warning:', err)
    );
  }, [communityId, isDemo]);

  React.useEffect(() => {
    if (!communityId || !db) {
      if (!profileLoading) setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(
      collection(db, 'community_reports'),
      where('communityId', '==', communityId)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const reportsData = snapshot.docs.map(
          (docSnap) =>
            ({
              id: docSnap.id,
              ...docSnap.data(),
            }) as Report
        );
        setReports(reportsData);
        setLoading(false);
      },
      (err) => {
        console.error('Reports query failed:', err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [communityId, db, profileLoading]);

  const sortReportsList = React.useCallback(
    (list: Report[], sortCfg: { key: keyof Report; order: 'asc' | 'desc' }) => {
      return [...list].sort((a, b) => {
        const key = sortCfg.key;
        const order = sortCfg.order === 'asc' ? 1 : -1;

        const valA = a[key] as any;
        const valB = b[key] as any;

        if (key === 'createdAt' || key === 'archivedAt') {
          const timeA = parseReportDate(valA)?.getTime() ?? 0;
          const timeB = parseReportDate(valB)?.getTime() ?? 0;
          return (timeA - timeB) * order;
        }

        const strA = String(valA || '').toLowerCase();
        const strB = String(valB || '').toLowerCase();
        if (strA < strB) return -1 * order;
        if (strA > strB) return 1 * order;
        return 0;
      });
    },
    []
  );

  // Active (non-archived) reports
  const activeReports = React.useMemo(
    () => reports.filter((r) => r.status !== 'Archived'),
    [reports]
  );

  const filteredAndSortedActiveReports = React.useMemo(() => {
    const filtered =
      activeTab === 'all'
        ? activeReports
        : activeReports.filter((r) => r.status === activeTab);
    return sortReportsList(filtered, sorting);
  }, [activeReports, activeTab, sorting, sortReportsList]);

  // Archived reports (separate table)
  const archivedReports = React.useMemo(() => {
    const archived = reports.filter((r) => r.status === 'Archived');
    return sortReportsList(archived, archiveSorting);
  }, [reports, archiveSorting, sortReportsList]);

  const expiringSoonArchivedCount = React.useMemo(
    () =>
      archivedReports.filter((r) => getOneYearStatus(r.createdAt).isApproachingOneYear)
        .length,
    [archivedReports]
  );

  const handleUpdateStatus = async (
    report: Report,
    status: ReportStatus,
    notes?: string
  ) => {
    setIsProcessing(true);
    try {
      const result = await updateReportStatusAction({
        reportId: report.id,
        status,
        resolutionNotes: notes,
        resolvedBy: currentActorName,
        acknowledgedBy: currentActorName,
        archivedBy: status === 'Archived' ? currentActorName : undefined,
        archiveMode: status === 'Archived' ? 'manual' : undefined,
        reportType: 'community',
      });
      if (result.success) {
        toast({
          title: status === 'Archived' ? 'Report Archived' : 'Success',
          description:
            status === 'Archived'
              ? `Moved to Archived Reports (Archived by ${currentActorName}).`
              : 'Report status updated.',
        });
      } else {
        throw new Error(result.error);
      }
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update report status.',
        variant: 'destructive',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleResolveClick = () => {
    if (viewingReport) {
      handleUpdateStatus(viewingReport, 'Resolved', resolutionNotes).then(() => {
        setViewingReport(null);
        setResolutionNotes('');
      });
    }
  };

  const handleAcknowledgeClick = () => {
    if (viewingReport) {
      handleUpdateStatus(viewingReport, 'In Progress').then(() => {
        setViewingReport(null);
      });
    }
  };

  const handleArchiveClick = (target?: Report) => {
    const r = target || viewingReport;
    if (r) {
      handleUpdateStatus(r, 'Archived').then(() => {
        if (viewingReport?.id === r.id) {
          setViewingReport(null);
        }
      });
    }
  };

  const handleQuickExportPdf = async (report: Report, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setExportingRowId(report.id);
    try {
      await printReportAsPdf({
        ...report,
        communityName: activeCommunityName || 'Community Network',
      });
    } finally {
      setExportingRowId(null);
    }
  };

  const handleCloseDialog = () => {
    setViewingReport(null);
    setResolutionNotes('');
  };

  const handleSort = (key: keyof Report) => {
    setSorting((prev) => ({
      key,
      order: prev.key === key && prev.order === 'asc' ? 'desc' : 'asc',
    }));
  };

  const handleArchiveSort = (key: keyof Report) => {
    setArchiveSorting((prev) => ({
      key,
      order: prev.key === key && prev.order === 'asc' ? 'desc' : 'asc',
    }));
  };

  const paginatedActiveReports = React.useMemo(() => {
    const start = pagination.pageIndex * pagination.pageSize;
    return filteredAndSortedActiveReports.slice(start, start + pagination.pageSize);
  }, [filteredAndSortedActiveReports, pagination]);

  const activePageCount = Math.ceil(
    filteredAndSortedActiveReports.length / pagination.pageSize
  );

  const paginatedArchivedReports = React.useMemo(() => {
    const start = archivePagination.pageIndex * archivePagination.pageSize;
    return archivedReports.slice(start, start + archivePagination.pageSize);
  }, [archivedReports, archivePagination]);

  const archivePageCount = Math.ceil(
    archivedReports.length / archivePagination.pageSize
  );

  const overallLoading = profileLoading || loading;

  const formatDate = (date: any) => {
    const d = parseReportDate(date);
    return d ? format(d, 'PPP') : 'N/A';
  };

  const renderArchivedByCell = (report: Report) => {
    const isAuto =
      report.archiveMode === 'auto' ||
      report.archivedBy?.toLowerCase() === 'auto-archived' ||
      report.archivedBy?.toLowerCase() === 'auto archived';

    return (
      <div className="flex flex-col items-start gap-0.5">
        {isAuto ? (
          <Badge
            variant="outline"
            className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800 text-[11px] font-semibold gap-1"
          >
            <Bot className="h-3 w-3" />
            Auto-Archived
          </Badge>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <User className="h-3 w-3 text-primary shrink-0" />
            Archived by {report.archivedBy || 'Leader'}
          </span>
        )}
        {report.archivedAt && (
          <span className="text-[10px] text-muted-foreground">
            {formatDate(report.archivedAt)}
          </span>
        )}
      </div>
    );
  };

  return (
    <>
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight font-headline flex items-center gap-2">
            <ShieldAlert className="h-8 w-8" />
            Reports Management
          </h1>
          <p className="text-muted-foreground">
            Review active reports and manage archived records for {activeCommunityName}.
          </p>
        </div>

        {/* Automated Retention & Cleanup Notice */}
        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/60 dark:border-amber-900/40 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-3 shadow-sm">
          <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <span className="font-bold text-sm block">
              Automated Report Archiving &amp; 1-Year Permanent Deletion Schedule
            </span>
            <p className="leading-relaxed text-amber-800 dark:text-amber-300">
              Under community GDPR policy, reports automatically move to the{' '}
              <strong>Archived Reports</strong> table below after{' '}
              <strong>6 months if unopened</strong>, or{' '}
              <strong>3 months after being opened / resolved</strong> (marked as{' '}
              <em>Auto-Archived</em>, or <em>Archived by [Leader Name]</em> when archived manually).
              Any archived report within <strong>30 days of reaching 1 year</strong> from its original
              report date is <strong>highlighted in red</strong>, and at{' '}
              <strong>1 year (365 days)</strong> the report and all evidence photos are{' '}
              <strong>permanently deleted from the database</strong>. Use{' '}
              <strong>&ldquo;Export Official PDF&rdquo;</strong> before the 1-year cutoff to retain
              permanent records for Police Liaison or Council archives.
            </p>
          </div>
        </div>

        {/* 1. ACTIVE REPORTS TABLE */}
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg font-bold">Active Community Reports</CardTitle>
                <CardDescription className="text-xs">
                  Open and resolved reports currently within their active review window.
                </CardDescription>
              </div>
              <Badge variant="outline" className="text-xs font-semibold">
                {activeReports.length} Active
              </Badge>
            </div>
            <Tabs
              value={activeTab}
              onValueChange={(val) => {
                setActiveTab(val);
                setPagination((p) => ({ ...p, pageIndex: 0 }));
              }}
            >
              <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 h-auto">
                {ACTIVE_TABS.map((tab) => {
                  const count =
                    tab.value === 'all'
                      ? activeReports.length
                      : activeReports.filter((r) => r.status === tab.value).length;
                  return (
                    <TabsTrigger
                      key={tab.value}
                      value={tab.value}
                      className="text-xs sm:text-sm"
                    >
                      {tab.label} ({count})
                    </TabsTrigger>
                  );
                })}
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>
                      <Button
                        variant="ghost"
                        className="p-0 h-auto hover:bg-transparent"
                        onClick={() => handleSort('subject')}
                      >
                        Subject <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        variant="ghost"
                        className="p-0 h-auto hover:bg-transparent"
                        onClick={() => handleSort('category')}
                      >
                        Category <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        variant="ghost"
                        className="p-0 h-auto hover:bg-transparent"
                        onClick={() => handleSort('status')}
                      >
                        Status <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        variant="ghost"
                        className="p-0 h-auto hover:bg-transparent"
                        onClick={() => handleSort('severity')}
                      >
                        Severity <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        variant="ghost"
                        className="p-0 h-auto hover:bg-transparent"
                        onClick={() => handleSort('reporterName')}
                      >
                        Reported By <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        variant="ghost"
                        className="p-0 h-auto hover:bg-transparent"
                        onClick={() => handleSort('createdAt')}
                      >
                        Reported Date <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overallLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-24 text-center">
                        <div className="flex justify-center items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Loading reports...</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : paginatedActiveReports.length > 0 ? (
                    paginatedActiveReports.map((report) => (
                      <ContextMenu key={report.id}>
                        <ContextMenuTrigger asChild>
                          <TableRow
                            className="cursor-pointer"
                            onClick={() => setViewingReport(report)}
                          >
                            <TableCell className="font-medium">{report.subject}</TableCell>
                            <TableCell className="capitalize">{report.category}</TableCell>
                            <TableCell>
                              <div className="flex flex-col items-start">
                                <StatusBadge status={report.status} />
                                {report.status === 'In Progress' && report.acknowledgedAt && (
                                  <span className="text-[10px] text-muted-foreground mt-1 whitespace-nowrap">
                                    Acknowledged: {formatDate(report.acknowledgedAt)}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <SeverityBadge severity={report.severity} />
                            </TableCell>
                            <TableCell>
                              {report.reporterName ? (
                                <div className="flex items-center gap-2 text-xs">
                                  <User className="h-3 w-3" />
                                  {report.reporterName}
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground">Anonymous</span>
                              )}
                            </TableCell>
                            <TableCell>{formatDate(report.createdAt)}</TableCell>
                            <TableCell className="text-right">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    className="h-8 w-8 p-0"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <span className="sr-only">More options</span>
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                  align="end"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                  <DropdownMenuItem
                                    onSelect={(e) => {
                                      e.preventDefault();
                                      setTimeout(() => setViewingReport(report), 100);
                                    }}
                                  >
                                    <Eye className="mr-2 h-4 w-4" />
                                    View Details &amp; Manage
                                  </DropdownMenuItem>
                                  {report.status === 'Resolved' && (
                                    <DropdownMenuItem
                                      onSelect={(e) => {
                                        e.preventDefault();
                                        handleArchiveClick(report);
                                      }}
                                    >
                                      <Archive className="mr-2 h-4 w-4" />
                                      Archive Report
                                    </DropdownMenuItem>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        </ContextMenuTrigger>
                        <ContextMenuContent>
                          <ContextMenuItem onSelect={() => setViewingReport(report)}>
                            <Eye className="mr-2 h-4 w-4" />
                            View Details &amp; Manage
                          </ContextMenuItem>
                          {report.status === 'Resolved' && (
                            <ContextMenuItem onSelect={() => handleArchiveClick(report)}>
                              <Archive className="mr-2 h-4 w-4" />
                              Archive Report
                            </ContextMenuItem>
                          )}
                        </ContextMenuContent>
                      </ContextMenu>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="h-24 text-center text-muted-foreground italic"
                      >
                        No active reports found for this community hub.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <PaginationControls
              pagination={pagination}
              setPagination={setPagination}
              pageCount={activePageCount}
              totalRows={filteredAndSortedActiveReports.length}
            />
          </CardContent>
        </Card>

        {/* 2. ARCHIVED REPORTS TABLE (WITH "ARCHIVED BY" + 1-YEAR DELETION HIGHLIGHT) */}
        <Card className="border-2 border-slate-200 dark:border-slate-800">
          <CardHeader className="space-y-3 bg-muted/20 border-b">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <Archive className="h-5 w-5 text-slate-600 dark:text-slate-300" />
                  Archived Reports
                </CardTitle>
                <CardDescription className="text-xs">
                  Reports archived manually by leaders or auto-archived after 6 months unopened / 3
                  months opened. Permanently deleted from the database 1 year after the reported
                  date.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {expiringSoonArchivedCount > 0 && (
                  <Badge variant="destructive" className="text-xs font-bold gap-1 animate-pulse">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {expiringSoonArchivedCount} Approaching 1-Year Deletion
                  </Badge>
                )}
                <Badge variant="secondary" className="text-xs font-semibold">
                  {archivedReports.length} Archived
                </Badge>
              </div>
            </div>

            {expiringSoonArchivedCount > 0 && (
              <div className="p-3 rounded-xl border border-red-300 bg-red-50/90 dark:bg-red-950/40 dark:border-red-800 text-xs text-red-900 dark:text-red-200 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold">
                    Action Required — Permanent 1-Year Database Deletion Approaching:
                  </strong>{' '}
                  Highlighted report{expiringSoonArchivedCount === 1 ? ' is' : 's are'} within 30
                  days of reaching 1 year old and will be permanently erased from the database and
                  cloud storage. Click <strong>Export PDF</strong> now if you need to keep an
                  offline record.
                </div>
              </div>
            )}
          </CardHeader>

          <CardContent className="pt-4">
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>
                      <Button
                        variant="ghost"
                        className="p-0 h-auto hover:bg-transparent"
                        onClick={() => handleArchiveSort('subject')}
                      >
                        Subject <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        variant="ghost"
                        className="p-0 h-auto hover:bg-transparent"
                        onClick={() => handleArchiveSort('category')}
                      >
                        Category <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        variant="ghost"
                        className="p-0 h-auto hover:bg-transparent"
                        onClick={() => handleArchiveSort('archivedBy')}
                      >
                        Archived By <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        variant="ghost"
                        className="p-0 h-auto hover:bg-transparent"
                        onClick={() => handleArchiveSort('reporterName')}
                      >
                        Reported By <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead>
                      <Button
                        variant="ghost"
                        className="p-0 h-auto hover:bg-transparent"
                        onClick={() => handleArchiveSort('createdAt')}
                      >
                        Reported Date &amp; 1-Yr Cutoff <ArrowUpDown className="ml-2 h-4 w-4" />
                      </Button>
                    </TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overallLoading ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center">
                        <div className="flex justify-center items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Loading archived reports...</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : paginatedArchivedReports.length > 0 ? (
                    paginatedArchivedReports.map((report) => {
                      const oneYear = getOneYearStatus(report.createdAt);
                      return (
                        <TableRow
                          key={report.id}
                          onClick={() => setViewingReport(report)}
                          className={cn(
                            'cursor-pointer transition-colors',
                            oneYear.isApproachingOneYear &&
                              'bg-red-50/90 hover:bg-red-100/80 dark:bg-red-950/35 dark:hover:bg-red-950/55 border-l-4 border-l-red-600'
                          )}
                        >
                          <TableCell className="font-medium">
                            <div className="space-y-1">
                              <div>{report.subject}</div>
                              {oneYear.isApproachingOneYear && (
                                <Badge
                                  variant="destructive"
                                  className="text-[10px] font-bold gap-1"
                                >
                                  <AlertTriangle className="h-3 w-3" />
                                  {oneYear.daysRemaining !== null && oneYear.daysRemaining <= 1
                                    ? 'Deletes within 24h — Export PDF!'
                                    : `Deletes in ${oneYear.daysRemaining} days — Export PDF!`}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="capitalize">{report.category}</TableCell>
                          <TableCell>{renderArchivedByCell(report)}</TableCell>
                          <TableCell>
                            {report.reporterName ? (
                              <div className="flex items-center gap-1.5 text-xs">
                                <User className="h-3 w-3" />
                                {report.reporterName}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">Anonymous</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="text-xs font-medium">
                                {formatDate(report.createdAt)}
                              </span>
                              {oneYear.daysRemaining !== null && (
                                <span
                                  className={cn(
                                    'text-[10px]',
                                    oneYear.isApproachingOneYear
                                      ? 'font-bold text-red-700 dark:text-red-300'
                                      : 'text-muted-foreground'
                                  )}
                                >
                                  {oneYear.daysRemaining} day
                                  {oneYear.daysRemaining === 1 ? '' : 's'} until 1-yr deletion
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div
                              className="inline-flex items-center justify-end gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Button
                                type="button"
                                size="sm"
                                variant={oneYear.isApproachingOneYear ? 'destructive' : 'outline'}
                                className="h-7 px-2.5 text-xs font-semibold gap-1"
                                disabled={exportingRowId === report.id}
                                onClick={(e) => handleQuickExportPdf(report, e)}
                              >
                                {exportingRowId === report.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Printer className="h-3.5 w-3.5" />
                                )}
                                Export PDF
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs"
                                onClick={() => setViewingReport(report)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="h-24 text-center text-muted-foreground italic"
                      >
                        No archived reports for this community hub.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
            <PaginationControls
              pagination={archivePagination}
              setPagination={setArchivePagination}
              pageCount={archivePageCount}
              totalRows={archivedReports.length}
            />
          </CardContent>
        </Card>
      </div>

      {/* Report Detail Dialog */}
      <Dialog open={!!viewingReport} onOpenChange={handleCloseDialog}>
        <DialogContent className="sm:max-w-lg grid grid-rows-[auto,1fr,auto] p-0 max-h-[90vh]">
          <DialogHeader className="p-6 pb-2 border-b">
            <DialogTitle>{viewingReport?.subject}</DialogTitle>
            <DialogDescription>
              Reported on {viewingReport?.createdAt ? formatDate(viewingReport.createdAt) : ''}
            </DialogDescription>
          </DialogHeader>
          <ScrollArea className="h-full">
            <div className="px-6">
              <div className="space-y-4 py-4">
                {viewingReport?.status === 'Archived' &&
                  (() => {
                    const oneYear = getOneYearStatus(viewingReport.createdAt);
                    return oneYear.isApproachingOneYear ? (
                      <div className="p-3 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/40 dark:border-red-800 text-xs text-red-900 dark:text-red-200 flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                        <div>
                          <strong>Permanent Deletion in {oneYear.daysRemaining} days:</strong> This
                          report is approaching 1 year old and will be permanently erased from the
                          database. Click <strong>Export Official PDF</strong> below to save a copy.
                        </div>
                      </div>
                    ) : null;
                  })()}

                {/* Attached Evidence Photos */}
                {((viewingReport?.images && viewingReport.images.length > 0) ||
                  viewingReport?.image) && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold">Attached Evidence / Photos</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(viewingReport?.images && viewingReport.images.length > 0
                        ? viewingReport.images
                        : [viewingReport?.image!]
                      ).map((imgSrc, i) => (
                        <a
                          key={i}
                          href={imgSrc}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="relative w-full aspect-video rounded-md overflow-hidden border bg-muted block group hover:ring-2 hover:ring-primary transition-all"
                        >
                          <FittedCardImage
                            src={imgSrc}
                            alt={`Report image ${i + 1}`}
                            className="w-full h-full"
                            imgClassName="group-hover:scale-105 transition-transform duration-300"
                          />
                          <span className="absolute bottom-1 right-1 z-20 bg-black/70 text-white text-[10px] px-2 py-0.5 rounded">
                            Photo #{i + 1} (Click to expand)
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <h4 className="text-sm font-semibold">Description</h4>
                  <p className="text-sm text-muted-foreground bg-muted/50 p-3 rounded-md">
                    {viewingReport?.description}
                  </p>
                </div>

                <div className="space-y-4 pt-4 border-t">
                  <h4 className="text-sm font-semibold">Details</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center gap-2">
                      <strong>Status:</strong>{' '}
                      {viewingReport?.status && <StatusBadge status={viewingReport.status} />}
                    </div>
                    <div className="flex items-center gap-2">
                      <strong>Severity:</strong>{' '}
                      {viewingReport?.severity && (
                        <SeverityBadge severity={viewingReport.severity} />
                      )}
                    </div>
                    <div>
                      <strong>Reported By:</strong> {viewingReport?.reporterName || 'Anonymous'}
                    </div>
                    {viewingReport?.status === 'Archived' && (
                      <div className="pt-1 flex items-center gap-2">
                        <strong>Archive Record:</strong>
                        {renderArchivedByCell(viewingReport)}
                      </div>
                    )}
                  </div>
                </div>

                {viewingReport?.status !== 'New' && viewingReport?.acknowledgedAt && (
                  <div className="space-y-2 pt-4 border-t">
                    <h4 className="text-sm font-semibold">Acknowledgement Details</h4>
                    <p className="text-xs text-muted-foreground">
                      Acknowledged by {viewingReport.acknowledgedBy} on{' '}
                      {formatDate(viewingReport.acknowledgedAt)}
                    </p>
                  </div>
                )}

                {(viewingReport?.status === 'Resolved' ||
                  viewingReport?.status === 'Archived') &&
                  viewingReport?.resolutionNotes && (
                    <div className="space-y-2 pt-4 border-t">
                      <h4 className="text-sm font-semibold">Resolution Notes</h4>
                      {viewingReport.resolvedBy && viewingReport.resolvedAt && (
                        <p className="text-xs text-muted-foreground">
                          Resolved by {viewingReport.resolvedBy} on{' '}
                          {formatDate(viewingReport.resolvedAt)}
                        </p>
                      )}
                      <div className="text-sm text-muted-foreground bg-green-50 dark:bg-green-900/20 p-3 rounded-md border border-green-200 dark:border-green-800">
                        {viewingReport.resolutionNotes}
                      </div>
                    </div>
                  )}

                {viewingReport?.status === 'In Progress' && (
                  <div className="space-y-2 pt-4 border-t">
                    <Label htmlFor="resolution-notes">Resolution Notes</Label>
                    <Textarea
                      id="resolution-notes"
                      placeholder="Describe the actions taken and the outcome..."
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      className="min-h-[100px]"
                    />
                  </div>
                )}
              </div>
            </div>
          </ScrollArea>
          <DialogFooter className="p-6 pt-4 border-t flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={isExportingPdf}
                className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
                onClick={async () => {
                  if (!viewingReport) return;
                  setIsExportingPdf(true);
                  try {
                    await printReportAsPdf({
                      ...viewingReport,
                      communityName: activeCommunityName || 'Community Network',
                    });
                  } finally {
                    setIsExportingPdf(false);
                  }
                }}
              >
                {isExportingPdf ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
                ) : (
                  <Printer className="mr-2 h-4 w-4 text-primary" />
                )}
                {isExportingPdf ? 'Preparing PDF...' : 'Export Official PDF'}
              </Button>
              <Button variant="outline" onClick={handleCloseDialog}>
                Close
              </Button>
            </div>
            <div className="flex gap-2">
              {viewingReport?.status === 'New' && (
                <Button onClick={handleAcknowledgeClick} disabled={isProcessing}>
                  {isProcessing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  <CheckCircle className="mr-2 h-4 w-4" /> Acknowledge
                </Button>
              )}
              {viewingReport?.status === 'In Progress' && (
                <Button
                  onClick={handleResolveClick}
                  disabled={!resolutionNotes.trim() || isProcessing}
                >
                  {isProcessing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  <Save className="mr-2 h-4 w-4" /> Resolve
                </Button>
              )}
              {viewingReport?.status === 'Resolved' && (
                <Button onClick={() => handleArchiveClick()} disabled={isProcessing}>
                  {isProcessing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  <Archive className="mr-2 h-4 w-4" /> Archive
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

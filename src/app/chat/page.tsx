

'use client';

import * as React from 'react';
import MainAppLayout from '../(main)/layout';
import {
  Archive,
  ArrowLeft,
  ChevronDown,
  Circle,
  Clock,
  File,
  MessageSquare,
  MoreVertical,
  Paperclip,
  Phone,
  Pin,
  PlusCircle,
  Search,
  Send,
  Settings,
  Smile,
  Star,
  ThumbsUp,
  Trash2,
  User as UserIcon,
  UserPlus,
  Users,
  Video,
  VolumeX,
  X,
  Maximize,
  Minimize,
  Check,
  Flag,
  Camera,
  LogOut,
  ArchiveRestore,
  Home,
  Lock,
  LifeBuoy,
  Upload,
  RefreshCw,
  Loader2,
  Sparkles,
  Bell,
  Mail,
  ShieldCheck,
  ShoppingCart,
  HeartHandshake,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useCollection, useDoc, useFirestore, useUser, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, orderBy, query, getDocs, where, addDoc, serverTimestamp, updateDoc, arrayUnion, arrayRemove, deleteDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { format, formatDistanceToNow, isValid } from "date-fns";
import EmojiPicker, { Theme as EmojiTheme } from "emoji-picker-react";
import { sendPushNotificationAction } from '@/lib/actions/notificationActions';
import {
  canAccessChat,
  canBrowseChatDirectory,
  canChatWithTarget,
  canContactPlatformSupport,
  getActiveCommunityId,
  getChatRoleLabel,
  getChatTier,
} from '@/lib/chat-permissions';
import { performGlobalLogout } from '@/lib/auth-logout';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import Link from 'next/link';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DialogClose } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from '@/components/ui/textarea';
import Image from 'next/image';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { deleteMessageAction, findOrCreateChatForLostFoundItem } from '@/lib/actions/chatActions';
import { useRouter, useSearchParams } from 'next/navigation';
import { signOut } from 'firebase/auth';


type Message = {
    senderId: string;
    sender: string;
    text: string;
    image?: string;
    timestamp: any;
    isOwn: boolean;
    avatar: string;
    members?: { id: string; name: string }[];
};

type Conversation = {
    id: string;
    name: string;
    avatar: string;
    lastMessage: string;
    isArchived: boolean;
    hasUnread?: boolean;
    lastMessageTimestamp: any;
    createdBy: string;
    scope: 'public' | 'private' | 'platform';
    memberIds: string[];
    archivedBy?: string[];
    communityId: string;
    isPlatformChat?: boolean;
    otherMember?: TeamMember; // Used for provisional chats
};

type TeamMember = {
    id: string;
    name: string;
    avatar?: string;
    roleLabel?: string;
};

type ReadStatus = {
    [conversationId: string]: { lastRead: any };
}

type User = {
  isOnline?: boolean;
  lastSeen?: { toDate: () => Date };
};

const MemberListDialog = ({ members }: { members: { id: string; name: string }[] }) => (
    <Dialog>
        <DialogTrigger asChild>
            <Button variant="link" className="p-0 h-auto text-primary">...and {members.length - 4} more</Button>
        </DialogTrigger>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>All Members</DialogTitle>
            </DialogHeader>
            <ScrollArea className="max-h-64">
                <div className="space-y-2 pr-4">
                    {members.map(member => (
                        <div key={member.id} className="flex items-center gap-2 p-2 rounded-md bg-muted/50">
                            <UserIcon className="h-4 w-4" />
                            <span>{member.name}</span>
                        </div>
                    ))}
                </div>
            </ScrollArea>
        </DialogContent>
    </Dialog>
);

export function ChatPageContent() {
    const { toast } = useToast();
    const { user, isUserLoading } = useUser();
    const db = useFirestore();
    const userProfileRef = useMemoFirebase(() => user ? doc(db, 'users', user.uid) : null, [user, db]);
    const { data: userProfile, isLoading: profileLoading } = useDoc(userProfileRef);

    const [sidebarWidth, setSidebarWidth] = React.useState(320);
    const [isResizing, setIsResizing] = React.useState(false);
    const sidebarRef = React.useRef<HTMLDivElement>(null);
    
    const communityId = userProfile?.communityId;
    const chatTheme = userProfile?.settings?.chatTheme || { mode: 'light', texture: '', cardTexture: '' };

    const [currentPage, setCurrentPage] = React.useState('main');
    const [currentChatId, setCurrentChatId] = React.useState<string | null>(null);
    const [conversations, setConversations] = React.useState<Conversation[]>([]);
    const [messages, setMessages] = React.useState<Message[]>([]);
    const [newMessage, setNewMessage] = React.useState('');
    const [imageToSend, setImageToSend] = React.useState<string | null>(null);
    const [loadingConversations, setLoadingConversations] = React.useState(true);
    const [loadingMessages, setLoadingMessages] = React.useState(false);
    const [teamMembers, setTeamMembers] = React.useState<TeamMember[]>([]);

    const [isMobileChatOpen, setIsMobileChatOpen] = React.useState(false);
    const [isMenuOpen, setMenuOpen] = React.useState(false);
    const [isActionsOpen, setActionsOpen] = React.useState(false);
    const [searchQuery, setSearchQuery] = React.useState('');
    
    const [openNewChatDialog, setOpenNewChatDialog] = React.useState(false);
    const [newGroupName, setNewGroupName] = React.useState("");
    const [selectedMembers, setSelectedMembers] = React.useState<string[]>([]);
    const [isCreatingChat, setIsCreatingChat] = React.useState(false);
    const messagesContainerRef = React.useRef<HTMLDivElement>(null);
    const [conversationToDelete, setConversationToDelete] = React.useState<Conversation | null>(null);
    const [pinnedConversations, setPinnedConversations] = React.useState<string[]>([]);
    const [favoriteConversations, setFavoriteConversations] = React.useState<string[]>([]);
    const [readStatus, setReadStatus] = React.useState<ReadStatus>({});
    const isInitialLoadRef = React.useRef(true);
    const [isChatFullScreen, setChatFullScreen] = React.useState(false);
    const [provisionalConversation, setProvisionalConversation] = React.useState<Conversation | null>(null);
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    
    const [isCameraOpen, setIsCameraOpen] = React.useState(false);
    const [hasCameraPermission, setHasCameraPermission] = React.useState<boolean | null>(null);
    const videoRef = React.useRef<HTMLVideoElement>(null);
    const canvasRef = React.useRef<HTMLCanvasElement>(null);
    const fileInputRef = React.useRef<HTMLInputElement>(null);
    const [facingMode, setFacingMode] = React.useState<'user' | 'environment'>('environment');
    const [videoDevices, setVideoDevices] = React.useState<MediaDeviceInfo[]>([]);
    const streamRef = React.useRef<MediaStream | null>(null);

    const router = useRouter();
    const searchParams = useSearchParams();
    const auth = useAuth();

    const textAreaRef = React.useRef<HTMLTextAreaElement>(null);

    React.useEffect(() => {
        const conversationIdFromUrl = searchParams.get('conversationId');
        if (conversationIdFromUrl) {
            setCurrentChatId(conversationIdFromUrl);
            setIsMobileChatOpen(true);
            return;
        }

        const contactFromUrl = searchParams.get('contact');
        const itemIdFromUrl = searchParams.get('itemId');
        if (contactFromUrl && user && user.uid !== contactFromUrl && contactFromUrl !== 'demo-personal') {
            const autoConnect = async () => {
                const res = await findOrCreateChatForLostFoundItem({
                    currentUserId: user.uid,
                    reporterId: contactFromUrl,
                    itemId: itemIdFromUrl || 'general',
                    itemDescription: 'Community item inquiry',
                    communityId: communityId || undefined,
                });
                if (res.success && res.conversationId) {
                    setCurrentChatId(res.conversationId);
                    setIsMobileChatOpen(true);
                }
            };
            autoConnect();
        }
    }, [searchParams, user, communityId]);

    React.useEffect(() => {
        const storedPinned = localStorage.getItem('pinnedLeaderChats');
        if (storedPinned) setPinnedConversations(JSON.parse(storedPinned));
        
        const storedFavorites = localStorage.getItem('favoriteLeaderChats');
        if (storedFavorites) setFavoriteConversations(JSON.parse(storedFavorites));
    }, []);

    const togglePin = (conversationId: string) => {
        const newPinned = pinnedConversations.includes(conversationId)
            ? pinnedConversations.filter(id => id !== conversationId)
            : [...pinnedConversations, conversationId];
        setPinnedConversations(newPinned);
        localStorage.setItem('pinnedLeaderChats', JSON.stringify(newPinned));
    };

    const toggleFavorite = (conversationId: string) => {
        const newFavorites = favoriteConversations.includes(conversationId)
            ? favoriteConversations.filter(id => id !== conversationId)
            : [...favoriteConversations, conversationId];
        setFavoriteConversations(newFavorites);
        localStorage.setItem('favoriteLeaderChats', JSON.stringify(newFavorites));
    };
    
    const formatTimestamp = (timestamp: any) => {
        if (!timestamp) return '';
        const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
        if (isValid(date)) {
            return format(date, 'p');
        }
        return '';
    };

    React.useEffect(() => {
        if (!user || !db || !userProfile) {
            setLoadingConversations(false);
            setTeamMembers([]);
            return;
        }

        const readStatusQuery = query(collection(db, "users", user.uid, "readStatus"));
        const unsubscribeReadStatus = onSnapshot(readStatusQuery, (snapshot) => {
            const status: ReadStatus = {};
            snapshot.forEach(doc => {
                status[doc.id] = doc.data() as { lastRead: any };
            });
            setReadStatus(status);
        });

        const conversationsQuery = query(
            collection(db, "conversations"),
            where("memberIds", "array-contains", user.uid)
        );

        const unsubscribeConvos = onSnapshot(conversationsQuery, async (snapshot) => {
            let currentReadStatus: ReadStatus = {};
            const readStatusRef = collection(db, "users", user.uid, "readStatus");
            const readSnapshot = await getDocs(readStatusRef);
            readSnapshot.forEach(doc => {
                currentReadStatus[doc.id] = doc.data() as { lastRead: any };
            });

            const allUserConvos = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Conversation));
            
            const filteredConvos = allUserConvos.map(convo => {
                const lastReadTimestamp = currentReadStatus[convo.id]?.lastRead?.seconds || 0;
                const hasUnread = (convo.lastMessageTimestamp?.seconds || 0) > lastReadTimestamp;
                return {
                    ...convo,
                    isArchived: convo.archivedBy?.includes(user.uid) || false,
                    hasUnread,
                };
            });
            
            filteredConvos.sort((a, b) => (b.lastMessageTimestamp?.seconds || 0) - (a.lastMessageTimestamp?.seconds || 0));
            setConversations(filteredConvos);
            setLoadingConversations(false);
        });

        // Basic users only have access to their active item/listing inquiry threads — never load a user directory!
        if (!canBrowseChatDirectory(userProfile)) {
            setTeamMembers([]);
            return () => {
                unsubscribeConvos();
                unsubscribeReadStatus();
            };
        }
        
        const activeCommId = getActiveCommunityId(userProfile);
        if (!activeCommId) {
            setTeamMembers([]);
            return () => {
                unsubscribeConvos();
                unsubscribeReadStatus();
            };
        }

        // Security & Privacy: query ONLY users registered in this exact active community
        const membersQuery = query(
            collection(db, 'users'),
            where('communityId', '==', activeCommId)
        );
        const unsubscribeMembers = onSnapshot(membersQuery, (snapshot) => {
            const members: TeamMember[] = [];
            snapshot.forEach(docSnap => {
                if (docSnap.id === user.uid) return;
                const data = docSnap.data();
                if (!canChatWithTarget(userProfile, data)) return;
                const displayName =
                    data.name ||
                    [data.firstName, data.lastName].filter(Boolean).join(' ') ||
                    data.organizationName ||
                    data.businessName ||
                    data.email ||
                    'Back Office Member';
                members.push({
                    id: docSnap.id,
                    name: displayName,
                    avatar: data.avatar,
                    roleLabel: getChatRoleLabel(data),
                });
            });
            members.sort((a, b) => a.name.localeCompare(b.name));
            setTeamMembers(members);
        });

        return () => {
            unsubscribeConvos();
            unsubscribeReadStatus();
            unsubscribeMembers();
        };

    }, [user, userProfile, db]);
    
     React.useEffect(() => {
        if (!currentChatId || !user || !db || currentChatId.startsWith('temp_')) {
            setMessages([]);
            if (!currentChatId?.startsWith('temp_')) {
                setLoadingMessages(false);
            }
            return;
        }
        
        isInitialLoadRef.current = true;
        const markAsRead = async () => {
            const readStatusRef = doc(db, `users/${user.uid}/readStatus`, currentChatId);
            await setDoc(readStatusRef, { lastRead: serverTimestamp() }, { merge: true });
        };
        markAsRead();

        setLoadingMessages(true);
        const messagesQuery = query(collection(db, `conversations/${currentChatId}/messages`), orderBy("timestamp", "asc"));
        
        const unsubscribeMessages = onSnapshot(messagesQuery, (snapshot) => {
            const msgs: Message[] = [];
            snapshot.forEach(doc => {
                const data = doc.data();
                msgs.push({
                    ...data,
                    isOwn: data.senderId === user?.uid
                } as Message);
            });
            setMessages(msgs);
            setLoadingMessages(false);
        }, () => setLoadingMessages(false));

        return () => unsubscribeMessages();
    }, [currentChatId, user, db]);
    
    React.useEffect(() => {
        if (!loadingMessages && messagesContainerRef.current) {
          messagesContainerRef.current.scrollTo({
            top: messagesContainerRef.current.scrollHeight,
            behavior: 'smooth'
          });
        }
      }, [messages, loadingMessages]);


    const handleSendMessage = async (e: React.FormEvent) => {
        e.preventDefault();
        if ((!newMessage.trim() && !imageToSend) || !user || !userProfile || !db) return;

        if (provisionalConversation && currentChatId === provisionalConversation.id) {
            setIsSubmitting(true);
            try {
                const memberIds = [user.uid, provisionalConversation.otherMember!.id];
                const newGroupName = `${userProfile.name} & ${provisionalConversation.otherMember!.name}`;
                const avatarSeed = memberIds.sort().join('');
                
                const newConvoRef = await addDoc(collection(db, 'conversations'), {
                    name: newGroupName,
                    avatar: `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(avatarSeed)}`,
                    communityId: communityId,
                    memberIds: memberIds,
                    scope: 'private',
                    lastMessage: newMessage.trim() || "Sent an image",
                    lastMessageTimestamp: serverTimestamp(),
                    createdBy: user.uid,
                    createdAt: serverTimestamp(),
                    archivedBy: [],
                });

                // Now add the first message
                await addDoc(collection(newConvoRef, 'messages'), {
                    senderId: user.uid,
                    sender: userProfile.name,
                    avatar: userProfile.avatar || '',
                    text: newMessage.trim(),
                    image: imageToSend,
                    timestamp: serverTimestamp(),
                });

                const recipientId = provisionalConversation.otherMember!.id;
                const firstMsgPreview = newMessage.trim() || 'Sent an image';
                const chatUrl = `/chat?conversationId=${newConvoRef.id}`;

                await sendPushNotificationAction({
                    audience: { type: 'users', value: [recipientId] },
                    notification: {
                        title: `New message from ${userProfile.name}`,
                        body: firstMsgPreview,
                        tag: newConvoRef.id,
                        url: chatUrl,
                    },
                }).catch(() => {});

                await addDoc(collection(db, 'notifications'), {
                    recipientId,
                    type: 'New Message',
                    subject: `New message from ${userProfile.name}`,
                    from: userProfile.name,
                    date: new Date().toISOString(),
                    status: 'new',
                    relatedId: newConvoRef.id,
                    actionUrl: chatUrl,
                    details: {
                        message: firstMsgPreview,
                        conversationId: newConvoRef.id,
                    },
                });

                setCurrentChatId(newConvoRef.id);
                setProvisionalConversation(null);
                setNewMessage('');
                setImageToSend(null);
                router.replace(chatUrl);

            } catch (error) {
                console.error("Error creating new conversation:", error);
                toast({ title: "Error", description: "Could not start conversation.", variant: "destructive" });
            } finally {
                setIsSubmitting(false);
            }
            return;
        }

        if (!currentChatId) return;

        const convoRef = doc(db, 'conversations', currentChatId);
        const messagesRef = collection(convoRef, 'messages');
    
        try {
            setIsSubmitting(true);
            const messageData: Partial<Message> = {
                senderId: user.uid,
                sender: userProfile.name,
                avatar: userProfile.avatar || '',
                timestamp: serverTimestamp()
            };

            if (newMessage.trim()) {
                messageData.text = newMessage;
            }

            if (imageToSend) {
                messageData.image = imageToSend;
            }

            await addDoc(messagesRef, messageData);
    
            await updateDoc(convoRef, {
                lastMessage: newMessage || "Sent an image",
                lastMessageTimestamp: serverTimestamp(),
            });
    
            const conversation = conversations.find(c => c.id === currentChatId);
            if (conversation) {
                const msgPreview = newMessage.trim() || 'Sent an image';
                const chatUrl = `/chat?conversationId=${conversation.id}`;

                if (conversation.isPlatformChat || conversation.scope === 'platform') {
                    await addDoc(collection(db, 'notifications'), {
                        recipientId: 'platform_admin',
                        type: 'Platform Admin Chat',
                        subject: `New Platform Admin message from ${userProfile.name}`,
                        from: userProfile.name,
                        date: new Date().toISOString(),
                        status: 'new',
                        relatedId: currentChatId,
                        actionUrl: chatUrl,
                        details: {
                            message: msgPreview,
                            conversationId: currentChatId,
                            senderId: user.uid,
                            senderRole: getChatRoleLabel(userProfile),
                            communityId: communityId || '',
                        },
                    });
                } else {
                    const otherMembers = (conversation as any).memberIds.filter((id: string) => id !== user.uid);
                    
                    await sendPushNotificationAction({
                        audience: { type: 'users', value: otherMembers },
                        notification: {
                            title: `New message in "${conversation.name}"`,
                            body: `${userProfile.name}: ${msgPreview}`,
                            tag: conversation.id,
                            url: chatUrl,
                        },
                    }).catch(() => {});

                    for (const memberId of otherMembers) {
                        await addDoc(collection(db, 'notifications'), {
                            recipientId: memberId,
                            type: 'New Message',
                            subject: `New message in "${conversation.name}"`,
                            from: userProfile.name,
                            date: new Date().toISOString(),
                            status: 'new',
                            relatedId: currentChatId,
                            actionUrl: chatUrl,
                            details: {
                                message: msgPreview,
                                conversationId: currentChatId,
                            },
                        });
                    }
                }
            }
    
            setNewMessage("");
            setImageToSend(null);
    
        } catch (error) {
            console.error("Error sending message:", error);
            toast({ title: "Error", description: "Could not send message.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => setImageToSend(reader.result as string);
            reader.readAsDataURL(file);
        }
    };

    const handleEnter = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSendMessage(e);
        }
    };

    React.useEffect(() => {
        if (textAreaRef.current) {
            textAreaRef.current.style.height = 'auto';
            textAreaRef.current.style.height = textAreaRef.current.scrollHeight + 'px';
        }
    }, [newMessage]);


    const handleMouseDown = React.useCallback((e: React.MouseEvent) => {
        setIsResizing(true);
        document.body.style.cursor = 'col-resize';
    }, []);

    const handleMouseUp = React.useCallback(() => {
        setIsResizing(false);
        document.body.style.cursor = 'default';
    }, []);

    const handleMouseMove = React.useCallback((e: MouseEvent) => {
        if (isResizing && sidebarRef.current) {
            const sidebarLeft = sidebarRef.current.getBoundingClientRect().left;
            let newWidth = e.clientX - sidebarLeft;
            
            if (newWidth < 250) newWidth = 250;
            if (newWidth > 600) newWidth = 600;
            
            setSidebarWidth(newWidth);
        }
    }, [isResizing]);
    
    React.useEffect(() => {
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
    
        return () => {
          document.removeEventListener('mousemove', handleMouseMove);
          document.removeEventListener('mouseup', handleMouseUp);
        };
    }, [handleMouseMove, handleMouseUp]);


    const loadChat = (chat: any) => {
        setCurrentChatId(chat.id);
        setProvisionalConversation(null);
        setIsMobileChatOpen(true);
        setMenuOpen(false);
        setActionsOpen(false);
    };

    const switchPage = (page: string) => {
        setCurrentPage(page);
    }
    
    const closeChat = () => setIsMobileChatOpen(false);
    
    const handleCreateChat = async () => {
        if (!newGroupName.trim() || selectedMembers.length === 0 || !user || !communityId || !db) {
            return;
        }
        setIsCreatingChat(true);

        const memberIds = [user.uid, ...selectedMembers];
        const allMemberObjects = [
            { id: user.uid, name: userProfile?.name || 'You' },
            ...selectedMembers.map(id => {
                const member = teamMembers.find(m => m.id === id);
                return { id: id, name: member?.name || 'Unknown User' };
            })
        ];
        const avatarSeed = memberIds.sort().join('');
        const initialMessage = `${userProfile?.name} created this group.`;
        
        try {
            const newConvoRef = await addDoc(collection(db, 'conversations'), {
                name: newGroupName,
                avatar: `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(avatarSeed)}`,
                communityId: communityId,
                memberIds: memberIds,
                scope: 'private',
                lastMessage: initialMessage,
                lastMessageTimestamp: serverTimestamp(),
                createdBy: user.uid,
                createdAt: serverTimestamp(),
                archivedBy: [],
            });

            for (const memberId of selectedMembers) {
                await addDoc(collection(db, 'notifications'), {
                    recipientId: memberId,
                    type: 'New Message',
                    subject: `You were added to a new chat: "${newGroupName}"`,
                    from: userProfile?.name,
                    date: new Date().toISOString(),
                    status: 'new',
                    relatedId: newConvoRef.id
                });
            }

            const initialMsgRef = collection(newConvoRef, 'messages');
            await addDoc(initialMsgRef, {
                senderId: "system",
                sender: "System",
                avatar: "",
                text: `${userProfile?.name} created the group.`,
                members: allMemberObjects,
                timestamp: serverTimestamp(),
            });

            setCurrentChatId(newConvoRef.id);
            setOpenNewChatDialog(false);
            setNewGroupName("");
            setSelectedMembers([]);
        } catch (error) {
            console.error("Error creating chat:", error);
            toast({ title: "Error", description: "Failed to create new chat.", variant: "destructive"});
        } finally {
            setIsCreatingChat(false);
        }
    };
    
    const findOrCreatePlatformChat = async () => {
        if (!user || !userProfile || !db) return;
        
        const q = query(
            collection(db, "conversations"),
            where("isPlatformChat", "==", true),
            where("memberIds", "array-contains", user.uid)
        );
        const querySnapshot = await getDocs(q);
        
        if (!querySnapshot.empty) {
            const existingDoc = querySnapshot.docs[0];
            loadChat({ id: existingDoc.id, ...(existingDoc.data() as any) });
        } else {
             try {
                const newConvoRef = await addDoc(collection(db, 'conversations'), {
                    name: "Platform Administration",
                    avatar: `https://i.postimg.cc/HnhWpVyt/Hub-Logo192x192.png`,
                    isPlatformChat: true,
                    scope: 'platform',
                    communityId: communityId || '',
                    memberIds: [user.uid],
                    createdBy: user.uid,
                    lastMessage: "You have started a conversation with Platform Administration.",
                    lastMessageTimestamp: serverTimestamp(),
                    createdAt: serverTimestamp(),
                    archivedBy: [],
                });

                const initialMsgRef = collection(newConvoRef, 'messages');
                await addDoc(initialMsgRef, {
                    senderId: "system",
                    sender: "System",
                    avatar: "",
                    text: "Welcome to Platform Administration. Send your message below — it will go straight to Admin Notifications.",
                    timestamp: serverTimestamp(),
                });

                loadChat({
                    id: newConvoRef.id,
                    name: "Platform Administration",
                    avatar: `https://i.postimg.cc/HnhWpVyt/Hub-Logo192x192.png`,
                    lastMessage: "You have started a conversation with Platform Administration.",
                    isArchived: false,
                    isPlatformChat: true,
                    lastMessageTimestamp: serverTimestamp(),
                    createdBy: user.uid,
                    scope: 'platform',
                    memberIds: [user.uid],
                    communityId: communityId || '',
                });
            } catch (error) {
                console.error("Error creating platform chat:", error);
                toast({ title: "Error", description: "Failed to create Platform Administration chat.", variant: "destructive"});
            }
        }
    }
    
    const toggleArchive = async (conversationId: string) => {
        if (!user || !db) return;
        const convoRef = doc(db, 'conversations', conversationId);
        const conversation = conversations.find(c => c.id === conversationId);
        if (!conversation) return;

        const isArchived = conversation.isArchived;
        const currentArchivedBy = (conversation as any).archivedBy || [];
        
        const newArchivedBy = isArchived
            ? currentArchivedBy.filter((uid: string) => uid !== user.uid)
            : [...currentArchivedBy, user.uid];

        try {
            await updateDoc(convoRef, { archivedBy: newArchivedBy });
             toast({
                title: `Conversation ${isArchived ? 'Unarchived' : 'Archived'}`,
                description: `"${conversation.name}" has been moved.`
            });
            if (currentChatId === conversationId && !isArchived) {
                const nextConvo = conversations.find(c => !(c as any).archivedBy?.includes(user.uid) && c.id !== conversationId);
                setCurrentChatId(nextConvo?.id || null);
            }
        } catch (error) {
            console.error("Error archiving chat:", error);
            toast({ title: "Error", description: "Failed to update chat.", variant: "destructive" });
        }
    };
    
    const handleLeaveGroup = async (conversationId: string | null) => {
        if (!conversationId || !user || !db) return;
        const convoRef = doc(db, 'conversations', conversationId);

        try {
            await updateDoc(convoRef, {
                memberIds: arrayRemove(user.uid)
            });
            toast({
                title: "You have left the group",
                description: "You will no longer receive messages from this conversation."
            });
            if (currentChatId === conversationId) {
                setCurrentChatId(null);
            }
        } catch (error) {
            console.error("Error leaving group:", error);
            toast({ title: "Error", description: "Could not leave the group.", variant: "destructive" });
        }
    }
    
    const handleDeleteChat = async () => {
        if (!conversationToDelete || !db) return;
        try {
            const result = await deleteMessageAction({
              conversationId: conversationToDelete.id,
              messageId: '',
            });
            toast({ title: "Chat Deleted", description: `The chat "${conversationToDelete.name}" has been permanently deleted.` });
            if (currentChatId === conversationToDelete.id) {
                setCurrentChatId(null);
            }
        } catch (error) {
            console.error("Error deleting chat:", error);
            toast({ title: "Error", description: "Failed to delete the chat.", variant: "destructive" });
        } finally {
            setConversationToDelete(null);
        }
    }

    const handleSelectUser = async (member: TeamMember) => {
        if (!user || !db || !userProfile) return;

        const q = query(
            collection(db, "conversations"),
            where("memberIds", "array-contains", user.uid),
            where("scope", "==", "private"),
        );

        const snapshot = await getDocs(q);
        const existingChat = snapshot.docs
            .map(doc => ({ id: doc.id, ...doc.data() } as Conversation))
            .find(convo => convo.memberIds.length === 2 && convo.memberIds.includes(member.id));

        if (existingChat) {
            loadChat(existingChat);
        } else {
            // Create a temporary conversation object without saving it to Firestore
            const tempChatId = `temp_${member.id}`;
            const tempConversation: Conversation = {
                id: tempChatId,
                name: `${userProfile.name} & ${member.name}`,
                avatar: member.avatar || '',
                lastMessage: `Start a conversation with ${member.name}`,
                isArchived: false,
                lastMessageTimestamp: null,
                createdBy: user.uid,
                scope: 'private',
                memberIds: [user.uid, member.id],
                otherMember: member,
                communityId: communityId!,
                isPlatformChat: false,
            };
            
            setProvisionalConversation(tempConversation);
            setCurrentChatId(tempChatId);
            setIsMobileChatOpen(true);
            setMessages([]);
        }
    };
    
    const sortedConversations = React.useMemo(() => {
        const active = conversations.filter(c => !c.isArchived);
        const pinned = active.filter(c => pinnedConversations.includes(c.id));
        const unpinned = active.filter(c => !pinnedConversations.includes(c.id));
        return [...pinned, ...unpinned];
    }, [conversations, pinnedConversations]);

    const archivedConversations = conversations.filter(c => c.isArchived && !c.isPlatformChat);
    const selectedConversation = conversations.find(c => c.id === currentChatId) || (provisionalConversation && provisionalConversation.id === currentChatId ? provisionalConversation : null);

    
    const otherMemberId = React.useMemo(() => {
        if (!selectedConversation || !user) return null;
        if (selectedConversation.id.startsWith('temp_')) {
            return selectedConversation.otherMember?.id;
        }
        return selectedConversation.memberIds.find(id => id !== user.uid);
    }, [selectedConversation, user]);

    const otherMemberProfileRef = useMemoFirebase(() => {
        if (!otherMemberId || !db) return null;
        return doc(db, 'users', otherMemberId);
    }, [otherMemberId, db]);
    const { data: otherMemberProfile } = useDoc<User>(otherMemberProfileRef);

    let lastDisplayedDate: string | null = null;
    
    React.useEffect(() => {
        const getCameraStream = async () => {
            if (isCameraOpen) {
                if (streamRef.current) {
                    streamRef.current.getTracks().forEach(track => track.stop());
                }

                const constraints: MediaStreamConstraints = {
                    video: { facingMode }
                };

                try {
                    const stream = await navigator.mediaDevices.getUserMedia(constraints);
                    if (videoRef.current) {
                        videoRef.current.srcObject = stream;
                    }
                    streamRef.current = stream;
                    setHasCameraPermission(true);
                    
                    const devices = await navigator.mediaDevices.enumerateDevices();
                    setVideoDevices(devices.filter(d => d.kind === 'videoinput'));

                } catch (error) {
                    console.error("Error accessing camera:", error);
                    setHasCameraPermission(false);
                    setIsCameraOpen(false);
                    toast({
                        variant: "destructive",
                        title: "Camera Access Error",
                        description: "Could not access the specified camera. Please check permissions."
                    });
                }
            } else {
                if (streamRef.current) {
                    streamRef.current.getTracks().forEach(track => track.stop());
                    streamRef.current = null;
                }
            }
        };

        getCameraStream();

        return () => {
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
            }
        };
    }, [isCameraOpen, facingMode, toast]);

    const handleCapture = () => {
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            canvas.getContext('2d')?.drawImage(video, 0, 0, video.videoWidth, video.videoHeight);
            setImageToSend(canvas.toDataURL('image/jpeg', 0.9));
            setIsCameraOpen(false);
        }
    };
    
    const handleSwitchCamera = () => {
        setFacingMode(prev => (prev === 'user' ? 'environment' : 'user'));
    };

    const handleLogout = async () => {
        await performGlobalLogout(auth, firestore, user);
    };

    const getInitials = (name: string | undefined) => {
        if (!name) return 'U';
        return name.split(' ').map(n => n[0]).join('');
    };


    if (isUserLoading || profileLoading) {
      return (
        <div className="flex items-center justify-center h-full">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      );
    }

    if (!user) {
      return (
        <div className="container mx-auto max-w-lg py-16 px-4">
          <Card className="border-t-4 border-t-primary shadow-md text-center">
            <CardHeader className="space-y-3">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                <Lock className="h-6 w-6" />
              </div>
              <CardTitle className="text-xl font-black">Sign In to View Your Messages</CardTitle>
              <CardDescription className="text-sm leading-relaxed">
                Please sign in to read or reply to your Buy, Swap &amp; Sell, Lost &amp; Found, or community messages.
              </CardDescription>
            </CardHeader>
            <CardFooter className="flex flex-wrap justify-center gap-3 pt-2">
              <Button asChild>
                <Link href="/">Sign In</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/home">Back to Home</Link>
              </Button>
            </CardFooter>
          </Card>
        </div>
      );
    }
    
    const chatTier = getChatTier(userProfile);
    const isBasicInquiryOnly = chatTier === 'basic';
    const tierBanner =
      chatTier === 'staff_admin'
        ? {
            gradient: 'from-slate-900 via-indigo-800 to-teal-700',
            badge: 'Platform Administration',
            title: 'Platform Administration Messaging',
            caveat:
              'Direct staff-to-staff messaging plus live channels with Community Leaders and Regional, National & Enterprise partners.',
          }
        : chatTier === 'community_leader'
          ? {
              gradient: 'from-amber-500 via-orange-500 to-sky-600',
              badge: 'Community Leader Hub',
              title: 'Leader Operations & Comms Hub',
              caveat:
                'Communicate directly with your community’s Back-Office members (Businesses, Couriers, Reporters, Police Liaisons & Partners) as well as Platform Administration. Standard residents can reach you via the Contact page.',
            }
          : chatTier === 'regional_national_enterprise'
            ? {
                gradient: 'from-indigo-600 via-violet-600 to-sky-600',
                badge: 'Partner & Authority Comms',
                title: 'Partner & Authority Messaging',
                caveat:
                  'Use this hub to message Community Leaders in your linked communities (where applicable) or contact Platform Administration directly.',
              }
            : chatTier === 'community_backoffice'
              ? {
                  gradient: 'from-teal-600 via-sky-600 to-indigo-600',
                  badge: 'Back-Office Direct Messaging',
                  title: 'Back-Office Communications Hub',
                  caveat:
                    'Because your account includes Back-Office access, you can message your Community Leader(s) directly here. Need to contact Platform Administration? Please use the Contact page.',
                }
              : {
                  gradient: 'from-purple-600 via-indigo-600 to-teal-600',
                  badge: 'Listing & Item Inquiries',
                  title: 'Marketplace & Lost and Found Inbox',
                  caveat:
                    'This private inbox holds your active 1-to-1 threads from Buy, Swap & Sell and Lost & Found items. Need to reach your Community Leader or Platform Support? Please use the Contact page.',
                };

    const getRoleBadgeClass = (label?: string) => {
      if (!label) return 'bg-slate-100 text-slate-700';
      if (label.includes('Admin')) return 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200';
      if (label.includes('Leader')) return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200';
      if (label.includes('Business')) return 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200';
      if (label.includes('Courier')) return 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200';
      if (label.includes('Regional') || label.includes('National') || label.includes('Enterprise')) {
        return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200';
      }
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200';
    };

    const filteredDirectoryMembers = teamMembers.filter((m) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        m.name.toLowerCase().includes(q) ||
        (m.roleLabel || '').toLowerCase().includes(q)
      );
    });

    return (
        <>
        <div className="space-y-4">
          {/* Colourful Role-Aware Operations & Caveat Banner */}
          <div className={cn("rounded-2xl overflow-hidden shadow-md border border-white/20 bg-gradient-to-r text-white p-4 sm:p-5", tierBanner.gradient)}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="bg-white/20 text-white border-white/30 text-[10px] font-bold uppercase tracking-wider">
                    <Sparkles className="h-3 w-3 mr-1" /> {tierBanner.badge}
                  </Badge>
                  <Badge className="bg-black/20 text-white border-white/20 text-[10px] font-semibold">
                    <Bell className="h-3 w-3 mr-1" /> Live Mobile &amp; PC Notifications Active
                  </Badge>
                </div>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight">{tierBanner.title}</h1>
                <p className="text-xs sm:text-sm text-white/90 leading-relaxed">{tierBanner.caveat}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isBasicInquiryOnly ? (
                  <>
                    <Button
                      asChild
                      size="sm"
                      className="bg-white text-slate-900 hover:bg-white/90 font-bold text-xs shadow-xs gap-1.5"
                    >
                      <Link href="/marketplace">
                        <ShoppingCart className="h-3.5 w-3.5 text-purple-600" />
                        Buy, Swap &amp; Sell
                      </Link>
                    </Button>
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="bg-white/15 border-white/35 text-white hover:bg-white/25 font-bold text-xs gap-1.5"
                    >
                      <Link href="/lost-and-found">
                        <HeartHandshake className="h-3.5 w-3.5" />
                        Lost &amp; Found
                      </Link>
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => switchPage('search')}
                    className="bg-white text-slate-900 hover:bg-white/90 font-bold text-xs shadow-xs gap-1.5"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-teal-600" />
                    {chatTier === 'community_backoffice' ? 'Message Community Leader' : 'Browse Directory'}
                  </Button>
                )}
                {canContactPlatformSupport(userProfile) ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={findOrCreatePlatformChat}
                    className="bg-white/15 border-white/35 text-white hover:bg-white/25 font-bold text-xs gap-1.5"
                  >
                    <LifeBuoy className="h-3.5 w-3.5" />
                    Contact Platform Admin
                  </Button>
                ) : (
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="bg-white/15 border-white/35 text-white hover:bg-white/25 font-bold text-xs gap-1.5"
                  >
                    <Link href="/contact">
                      <Mail className="h-3.5 w-3.5" />
                      Contact Page
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          </div>

        <div className={cn("bg-card h-[calc(100vh-14.5rem)] min-h-[560px] rounded-2xl border-2 border-indigo-200/70 dark:border-indigo-900/50 shadow-md flex flex-col overflow-hidden font-sans text-foreground", chatTheme?.mode, chatTheme?.texture )}>
            <nav className="w-full h-14 bg-gradient-to-r from-indigo-50/90 via-sky-50/70 to-teal-50/80 dark:from-slate-900 dark:via-indigo-950/60 dark:to-teal-950/50 border-b flex flex-row items-center justify-between px-3 sm:px-4 text-foreground flex-shrink-0 z-40 overflow-x-auto">
                <div className="flex items-center gap-1.5">
                    <Button variant="ghost" size="sm" onClick={() => switchPage('main')} className={cn("gap-1.5 font-medium text-xs rounded-xl transition-all", currentPage === 'main' && "bg-indigo-600 text-white hover:bg-indigo-700 hover:text-white shadow-xs font-bold")} title="Recent Chats">
                        <MessageSquare className="h-4 w-4" />
                        <span>{isBasicInquiryOnly ? 'My Inquiries' : 'Inbox'}</span>
                    </Button>
                    {!isBasicInquiryOnly && (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => switchPage('search')} className={cn("gap-1.5 font-medium text-xs rounded-xl transition-all", currentPage === 'search' && "bg-teal-600 text-white hover:bg-teal-700 hover:text-white shadow-xs font-bold")} title="Contacts Directory">
                            <UserPlus className="h-4 w-4" />
                            <span>Directory ({teamMembers.length})</span>
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => switchPage('groups')} className={cn("gap-1.5 font-medium text-xs rounded-xl transition-all", currentPage === 'groups' && "bg-violet-600 text-white hover:bg-violet-700 hover:text-white shadow-xs font-bold")} title="Group Chats">
                            <Users className="h-4 w-4" />
                            <span>Groups</span>
                        </Button>
                      </>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => switchPage('favorites')} className={cn("gap-1.5 font-medium text-xs rounded-xl transition-all", currentPage === 'favorites' && "bg-amber-500 text-slate-950 hover:bg-amber-600 hover:text-slate-950 shadow-xs font-bold")} title="Starred Chats">
                        <Star className="h-4 w-4" />
                        <span>Starred</span>
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => switchPage('archived')} className={cn("gap-1.5 font-medium text-xs rounded-xl transition-all", currentPage === 'archived' && "bg-slate-700 text-white hover:bg-slate-800 hover:text-white shadow-xs font-bold")} title="Archived">
                        <Archive className="h-4 w-4" />
                        <span>Archived</span>
                    </Button>
                </div>
                
                {!isBasicInquiryOnly && (
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                      <Button size="sm" className="gap-1.5 text-xs font-bold shadow-xs bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 text-white rounded-xl" onClick={() => setOpenNewChatDialog(true)}>
                          <PlusCircle className="h-4 w-4" />
                          <span>New Group</span>
                      </Button>
                  </div>
                )}
            </nav>
             <main className="flex-1 flex overflow-hidden relative">
                <aside id="sidebarPanel" ref={sidebarRef} className={cn("w-full md:w-80 bg-white border-r border-slate-200 flex flex-col transition-all duration-300 flex-shrink-0 z-30", (currentChatId || provisionalConversation) && "hidden md:flex")}
                    style={{ width: `${sidebarWidth}px` }}
                >
                    <div className="p-4 pb-2">
                        <h1 id="sidebarTitle" className="text-2xl font-bold text-slate-800 mb-4">Conversations</h1>
                        <div className="relative">
                            <Input 
                                type="text" 
                                id="searchBar"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search..."
                                className="w-full bg-slate-100 border-none rounded-xl py-3 pl-10 pr-4 text-sm focus:ring-2 focus:ring-indigo-500 transition-all"
                            />
                            <Search className="absolute left-3.5 top-3.5 text-slate-400 text-sm h-4 w-4" />
                        </div>
                    </div>
                    <div id="sidebarList" className="flex-1 overflow-y-auto min-h-0 custom-scrollbar overscroll-contain">
                        {currentPage === 'main' && sortedConversations.length === 0 && !loadingConversations && (
                            <div className="p-6 text-center text-xs text-muted-foreground space-y-2">
                                <p className="font-semibold text-foreground">No active conversations yet</p>
                                <p>
                                  {isBasicInquiryOnly
                                    ? 'When you contact a seller on Buy, Swap & Sell or message someone on Lost & Found, your thread will appear here.'
                                    : 'Select a contact from the Directory to start a conversation.'}
                                </p>
                            </div>
                        )}
                        {currentPage === 'main' && sortedConversations.map((item) => (
                            <ContextMenu key={item.id}>
                                <ContextMenuTrigger>
                                    <Button
                                        variant="ghost"
                                        className={cn("w-full justify-start p-3 h-auto relative", currentChatId === item.id && "bg-secondary")}
                                        onClick={() => loadChat(item)}
                                    >
                                         {item.hasUnread && <span className="absolute left-2 top-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full bg-blue-500" />}
                                        <div className="flex items-center gap-3 w-full pl-4">
                                            <Avatar><AvatarImage src={item.avatar} /><AvatarFallback>{item.name.charAt(0)}</AvatarFallback></Avatar>
                                            <div className="flex-1 text-left overflow-hidden min-w-0">
                                                <p className="font-semibold truncate flex items-center gap-2"><Lock className="h-3 w-3"/>{item.name}</p>
                                                <p className="text-xs text-muted-foreground truncate">{item.lastMessage}</p>
                                            </div>
                                            <div className="flex items-center shrink-0">
                                                {favoriteConversations.includes(item.id) && <Star className="h-4 w-4 text-yellow-500 mr-1" />}
                                                {pinnedConversations.includes(item.id) && <Pin className="h-4 w-4 text-muted-foreground" />}
                                            </div>
                                        </div>
                                    </Button>
                                </ContextMenuTrigger>
                                 <ContextMenuContent>
                                    <ContextMenuLabel>{item.name}</ContextMenuLabel>
                                    <ContextMenuSeparator />
                                        <ContextMenuItem onSelect={() => togglePin(item.id)}><Pin className="mr-2 h-4 w-4" />{pinnedConversations.includes(item.id) ? "Unpin" : "Pin"}</ContextMenuItem>
                                    <ContextMenuItem onSelect={() => toggleFavorite(item.id)}><Star className="mr-2 h-4 w-4" />{favoriteConversations.includes(item.id) ? "Unfavorite" : "Favorite"}</ContextMenuItem>
                                    <ContextMenuSeparator />
                                    <ContextMenuItem onSelect={() => toggleArchive(item.id)}>
                                        <Archive className="mr-2 h-4 w-4"/> Archive Chat
                                    </ContextMenuItem>
                                     <ContextMenuSeparator />
                                    <ContextMenuItem className="text-destructive focus:text-destructive" onSelect={() => handleLeaveGroup(item.id)}><LogOut className="mr-2 h-4 w-4"/> Leave Group</ContextMenuItem>
                                        {item.createdBy === user?.uid && (
                                        <ContextMenuItem className="text-destructive focus:text-destructive" onSelect={() => setConversationToDelete(item as any)}>
                                            <Trash2 className="mr-2 h-4 w-4"/> Delete Chat
                                        </ContextMenuItem>
                                    )}
                                </ContextMenuContent>
                            </ContextMenu>
                        ))}
                        {currentPage === 'archived' && archivedConversations.map((item) => (
                            <Button key={item.id} variant="ghost" className="w-full justify-start p-3 h-auto relative" onClick={() => toggleArchive(item.id)}>
                                <ArchiveRestore className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <div className="flex items-center gap-3 w-full pl-8">
                                    <Avatar><AvatarImage src={item.avatar} /><AvatarFallback>{item.name.charAt(0)}</AvatarFallback></Avatar>
                                    <div className="flex-1 text-left overflow-hidden min-w-0">
                                        <p className="font-semibold truncate">{item.name}</p>
                                        <p className="text-xs text-muted-foreground truncate">{item.lastMessage}</p>
                                    </div>
                                </div>
                            </Button>
                        ))}
                        {currentPage === 'search' && (
                            <>
                            {canContactPlatformSupport(userProfile) && chatTier !== 'staff_admin' && (
                                <Button
                                    variant="ghost"
                                    className="w-full justify-start p-3 h-auto bg-violet-50/70 hover:bg-violet-100/70 dark:bg-violet-950/30 dark:hover:bg-violet-950/50 rounded-none border-b border-violet-200/70 dark:border-violet-800/50"
                                    onClick={findOrCreatePlatformChat}
                                >
                                    <div className="flex items-center gap-3 w-full">
                                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                                            <LifeBuoy className="h-5 w-5" />
                                        </div>
                                        <div className="text-left min-w-0 flex-1">
                                            <p className="font-bold text-sm truncate text-violet-950 dark:text-violet-100">Platform Administration</p>
                                            <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-200/80 text-violet-900 dark:bg-violet-900 dark:text-violet-100">
                                                Admin Notifications Channel
                                            </span>
                                        </div>
                                    </div>
                                </Button>
                            )}
                            {filteredDirectoryMembers.length === 0 ? (
                                <div className="p-6 text-center text-xs text-muted-foreground space-y-2">
                                    <p className="font-semibold text-foreground">No matching community contacts found</p>
                                    <p>Only authorised back-office members registered in your community appear here.</p>
                                </div>
                            ) : (
                                filteredDirectoryMembers.map((member) => (
                                    <Button key={member.id} variant="ghost" className="w-full justify-start p-3 h-auto hover:bg-indigo-50/70 dark:hover:bg-indigo-950/30 rounded-none border-b border-border/40" onClick={() => handleSelectUser(member)}>
                                        <div className="flex items-center gap-3 w-full">
                                            <Avatar className="ring-2 ring-teal-500/30">
                                                <AvatarImage src={member.avatar} alt={member.name} />
                                                <AvatarFallback className="bg-teal-100 text-teal-800 font-bold">{member.name.charAt(0)}</AvatarFallback>
                                            </Avatar>
                                            <div className="text-left min-w-0 flex-1">
                                                <p className="font-semibold text-sm truncate">{member.name}</p>
                                                {member.roleLabel && (
                                                    <span className={cn("inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold", getRoleBadgeClass(member.roleLabel))}>
                                                        {member.roleLabel}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </Button>
                                ))
                            )}
                            </>
                        )}
                    </div>
                    {!isBasicInquiryOnly && (
                    <CardFooter className="p-2 border-t flex flex-col gap-2">
                        <Dialog open={openNewChatDialog} onOpenChange={setOpenNewChatDialog}>
                            <DialogTrigger asChild>
                                <Button variant="outline" className="w-full justify-start">
                                    <PlusCircle className="mr-2 h-4 w-4" />
                                    New Group Chat
                                </Button>
                            </DialogTrigger>
                             <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Create a New Group Chat</DialogTitle>
                                    <DialogDescription>
                                        Name your group and select members to invite.
                                    </DialogDescription>
                                </DialogHeader>
                                <div className="py-4 space-y-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="group-name">Group Name</Label>
                                        <Input id="group-name" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} placeholder="e.g., Event Planning Committee" />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Invite Members</Label>
                                        <ScrollArea className="h-48 rounded-md border p-4">
                                            <div className="space-y-2">
                                                {teamMembers.filter(m => m.id !== user?.uid).map(member => (
                                                    <div key={member.id} className="flex items-center space-x-3">
                                                        <Checkbox 
                                                            id={`member-${member.id}`} 
                                                            onCheckedChange={(checked) => {
                                                                setSelectedMembers(prev => 
                                                                    checked 
                                                                        ? [...prev, member.id]
                                                                        : prev.filter(mId => mId !== member.id)
                                                                )
                                                            }}
                                                        />
                                                        <Label htmlFor={`member-${member.id}`} className="flex items-center gap-2 font-normal">
                                                            <UserIcon className="h-4 w-4 shrink-0" />
                                                            <span>{member.name}</span>
                                                            {member.roleLabel && (
                                                                <span className="text-[11px] text-muted-foreground">({member.roleLabel})</span>
                                                            )}
                                                        </Label>
                                                    </div>
                                                ))}
                                            </div>
                                        </ScrollArea>
                                    </div>
                                </div>
                                <DialogFooter>
                                    <Button type="button" onClick={handleCreateChat} disabled={isCreatingChat || !newGroupName.trim() || selectedMembers.length === 0}>
                                        {isCreatingChat && <Loader2 className="animate-spin mr-2" />}
                                        Create Chat
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                         {canContactPlatformSupport(userProfile) && (
                            <Button variant="ghost" className="w-full justify-start" onClick={findOrCreatePlatformChat}>
                                <LifeBuoy className="mr-2 h-4 w-4" />
                                Contact HQ Admin Team
                            </Button>
                        )}
                    </CardFooter>
                    )}
                </aside>
                 <div id="resizer" className="hidden md:block" onMouseDown={handleMouseDown}></div>
                <section id="chatWindow" className={cn("flex-1 flex flex-col absolute inset-0 md:relative z-40 bg-white md:bg-slate-50 min-h-0 overflow-hidden", (currentChatId || provisionalConversation) ? 'flex' : 'hidden md:flex')}>
                    {currentChatId || provisionalConversation ? (
                        <>
                            <header className="h-20 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between flex-shrink-0 relative z-20 shadow-sm">
                                <div className="flex items-center space-y-1 min-w-0">
                                    <Button onClick={() => { setCurrentChatId(null); setProvisionalConversation(null); }} variant="ghost" className="md:hidden mr-3 p-2 text-slate-500 hover:bg-slate-100 rounded-full transition-colors">
                                        <ArrowLeft />
                                    </Button>
                                    <Avatar className="w-10 h-10 rounded-full mr-3 flex-shrink-0">
                                        <AvatarImage src={selectedConversation?.avatar} alt="Avatar" />
                                        <AvatarFallback>{selectedConversation?.name.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                    <div className="min-w-0">
                                        <h2 id="currentChatName" className="font-bold text-slate-800 truncate text-base">{selectedConversation?.name}</h2>
                                        {otherMemberProfile ? (
                                            <p id="currentChatStatus" className="text-xs flex items-center">
                                                <span className={cn("w-2 h-2 rounded-full mr-1.5", otherMemberProfile.isOnline ? "bg-green-500 animate-pulse" : "bg-gray-400")}></span>
                                                <span className={cn(otherMemberProfile.isOnline ? "text-green-600" : "text-slate-400")}>
                                                    {otherMemberProfile.isOnline ? 'Online' : (otherMemberProfile.lastSeen ? `Last seen ${formatDistanceToNow(otherMemberProfile.lastSeen.toDate(), { addSuffix: true })}` : 'Offline')}
                                                </span>
                                            </p>
                                        ) : (
                                            <p className="text-xs text-slate-400">Offline</p>
                                        )}
                                    </div>
                                </div>
                                 <div id="headerActions" className="flex items-center space-x-2 md:space-x-4 text-slate-500">
                                    <Button variant="ghost" size="icon" className="hidden"><Phone /></Button>
                                    <Button variant="ghost" size="icon" className="hidden"><Video /></Button>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" size="icon"><MoreVertical /></Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent className="w-56" align="end">
                                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem><UserIcon className="mr-2 h-4 w-4" /> View Profile</DropdownMenuItem>
                                            <DropdownMenuItem onClick={() => selectedConversation && toggleArchive(selectedConversation.id)}><Archive className="mr-2 h-4 w-4" /> Archive Chat</DropdownMenuItem>
                                             <DropdownMenuSub>
                                                <DropdownMenuSubTrigger>
                                                    <VolumeX className="mr-2 h-4 w-4" />
                                                    Mute Notifications
                                                </DropdownMenuSubTrigger>
                                                <DropdownMenuSubContent>
                                                    <DropdownMenuItem>Mute for 24 hours</DropdownMenuItem>
                                                    <DropdownMenuItem>Mute for 48 hours</DropdownMenuItem>
                                                    <DropdownMenuItem>Mute for 1 week</DropdownMenuItem>
                                                </DropdownMenuSubContent>
                                            </DropdownMenuSub>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => handleLeaveGroup(currentChatId)}>
                                                <LogOut className="mr-2 h-4 w-4" /> Leave Group
                                            </DropdownMenuItem>
                                            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setConversationToDelete(selectedConversation || null)}>
                                                <Trash2 className="mr-2 h-4 w-4" /> Delete Chat
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </header>

                            <div id="messageDisplay" ref={messagesContainerRef} className="flex-1 overflow-y-auto min-h-0 p-4 md:p-6 custom-scrollbar bg-[#f8fafc] overscroll-contain">
                                <div className="space-y-4">
                                {messages.map((msg, index) => {
                                    const messageDate = msg.timestamp?.toDate ? format(msg.timestamp.toDate(), "PPP") : null;
                                    const showDateSeparator = messageDate && messageDate !== lastDisplayedDate;
                                    if (showDateSeparator) {
                                        lastDisplayedDate = messageDate;
                                    }
                                    return (
                                        <React.Fragment key={index}>
                                            {showDateSeparator && (
                                                <div className="relative my-4">
                                                    <div className="absolute inset-0 flex items-center">
                                                        <span className="w-full border-t border-muted" />
                                                    </div>
                                                    <div className="relative flex justify-center text-xs uppercase">
                                                        <span className="bg-card px-2 text-muted-foreground">
                                                            {messageDate}
                                                        </span>
                                                    </div>
                                                </div>
                                            )}
                                            <div className={cn("flex items-end gap-3", msg.isOwn ? 'justify-end' : 'justify-start')}>
                                                {!msg.isOwn && (
                                                    <Avatar className={cn("h-8 w-8", msg.senderId === "system" && "hidden")}>
                                                        <AvatarImage src={msg.avatar} />
                                                        <AvatarFallback>{msg.sender.charAt(0)}</AvatarFallback>
                                                    </Avatar>
                                                )}
                                                <div className={cn("rounded-2xl p-3 px-4 shadow-md max-w-[80%] text-sm relative", msg.isOwn ? "bg-indigo-600 text-white rounded-br-none" : "bg-white text-slate-700 rounded-bl-none border border-slate-100")}>
                                                    {!msg.isOwn && msg.senderId !== "system" && <p className="text-xs font-bold mb-1">{msg.sender}</p>}
                                                    
                                                    {msg.senderId === 'system' ? (
                                                        <div className="text-center text-xs text-muted-foreground italic w-full">
                                                            {msg.members && msg.members.length > 0 ? (
                                                                <>
                                                                    {msg.members[0].name} created the group.
                                                                </>
                                                            ) : (
                                                                msg.text
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <>
                                                             {msg.image && <Image src={msg.image} alt="sent image" width={300} height={200} className="rounded-lg mb-2"/>}
                                                            {msg.text && <p className="text-sm">{msg.text}</p>}
                                                        </>
                                                    )}
        
                                                    {msg.senderId !== "system" && (
                                                        <p className={cn("text-xs mt-1 text-right", msg.isOwn ? "text-primary-foreground/70" : "text-muted-foreground")}>
                                                            {formatTimestamp(msg.timestamp)}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </React.Fragment>
                                    );
                                })}
                                </div>
                            </div>
                            <footer id="chatFooter" className="bg-white border-t border-slate-200 flex-shrink-0 relative flex flex-col">
                                {imageToSend && (
                                  <div className="p-2 relative w-24 h-24 m-2 border rounded-md">
                                    <Image src={imageToSend} alt="preview" layout="fill" objectFit="cover" className="rounded-md"/>
                                    <Button variant="destructive" size="icon" className="absolute -top-2 -right-2 h-6 w-6 rounded-full" onClick={() => setImageToSend(null)}><X className="h-4 w-4"/></Button>
                                  </div>
                                )}
                                <form onSubmit={handleSendMessage} className="flex-1 flex items-end bg-slate-100 rounded-2xl p-1 shadow-inner relative m-4">
                                     <Popover>
                                         <PopoverTrigger asChild>
                                             <Button variant="ghost" className="p-3 text-indigo-600 hover:bg-white rounded-xl transition-all mb-0.5"><PlusCircle className="text-2xl h-6 w-6"/></Button>
                                         </PopoverTrigger>
                                         <PopoverContent className="w-auto p-2" side="top" align="start">
                                              <div className="grid gap-2">
                                                  <Button variant="ghost" className="w-full justify-start" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-4 w-4"/> Upload Photo</Button>
                                                  <Button variant="ghost" className="w-full justify-start" onClick={() => setIsCameraOpen(true)}><Camera className="mr-2 h-4 w-4"/> Use Camera</Button>
                                             </div>
                                         </PopoverContent>
                                     </Popover>
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <Button variant="ghost" className="p-3 text-indigo-600 hover:bg-white rounded-xl transition-all mb-0.5"><Smile className="text-2xl h-6 w-6"/></Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0 border-0" side="top" align="start">
                                            <EmojiPicker 
                                                onEmojiClick={(emojiObject) => setNewMessage(prev => prev + emojiObject.emoji)}
                                                theme={chatTheme.mode === 'dark' ? EmojiTheme.DARK : EmojiTheme.LIGHT}
                                            />
                                        </PopoverContent>
                                    </Popover>
                                    <Textarea 
                                        ref={textAreaRef}
                                        rows={1} 
                                        onKeyDown={handleEnter} 
                                        placeholder="Write your message..." 
                                        value={newMessage}
                                        onChange={(e) => setNewMessage(e.target.value)}
                                        className="flex-1 bg-transparent border-none focus:ring-0 py-3 px-3 resize-none h-full text-sm md:text-base custom-scrollbar"
                                    />
                                    <Button id="sendBtn" type="submit" disabled={isSubmitting || (!newMessage.trim() && !imageToSend)} className="bg-indigo-600 hover:bg-indigo-700 text-white w-10 h-10 md:w-12 md:h-12 rounded-xl flex items-center justify-center shadow-md m-1 transition-all active:scale-90 disabled:opacity-50">
                                        {isSubmitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="text-sm md:text-base h-5 w-5"/>}
                                    </Button>
                                </form>
                            </footer>
                        </>
                    ) : (
                        <div id="emptyState" className="flex flex-col items-center justify-center h-full text-center px-6 bg-gradient-to-br from-slate-50 via-indigo-50/40 to-teal-50/40 dark:from-slate-950 dark:via-indigo-950/20 dark:to-teal-950/20">
                            <div className="max-w-md w-full rounded-2xl bg-card/95 border-2 border-indigo-200/70 dark:border-indigo-900/60 shadow-lg p-6 space-y-4">
                                <div className={cn("mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br text-white flex items-center justify-center shadow-md", tierBanner.gradient)}>
                                    <MessageSquare className="h-7 w-7" />
                                </div>
                                <div className="space-y-1.5">
                                    <h3 className="text-lg font-black text-foreground">{tierBanner.title}</h3>
                                    <p className="text-xs text-muted-foreground leading-relaxed">{tierBanner.caveat}</p>
                                </div>
                                <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 px-3 py-2 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 flex items-center justify-center gap-1.5">
                                    <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                                    <span>All messages ping the Notification Center, mobile &amp; PC</span>
                                </div>
                                <div className="flex flex-wrap justify-center gap-2 pt-1">
                                    {isBasicInquiryOnly ? (
                                      <>
                                        <Button
                                          asChild
                                          size="sm"
                                          className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold text-xs gap-1.5"
                                        >
                                          <Link href="/marketplace">
                                            <ShoppingCart className="h-3.5 w-3.5" />
                                            Browse Buy, Swap &amp; Sell
                                          </Link>
                                        </Button>
                                        <Button
                                          asChild
                                          size="sm"
                                          variant="outline"
                                          className="font-bold text-xs gap-1.5"
                                        >
                                          <Link href="/lost-and-found">
                                            <HeartHandshake className="h-3.5 w-3.5" />
                                            Browse Lost &amp; Found
                                          </Link>
                                        </Button>
                                      </>
                                    ) : (
                                      <Button
                                        size="sm"
                                        onClick={() => switchPage('search')}
                                        className="bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 text-white font-bold text-xs gap-1.5"
                                      >
                                        <UserPlus className="h-3.5 w-3.5" />
                                        Open Contacts Directory
                                      </Button>
                                    )}
                                    {canContactPlatformSupport(userProfile) ? (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={findOrCreatePlatformChat}
                                        className="font-bold text-xs gap-1.5 border-indigo-300 text-indigo-700 hover:bg-indigo-50"
                                      >
                                        <LifeBuoy className="h-3.5 w-3.5" />
                                        Contact Platform Admin
                                      </Button>
                                    ) : (
                                      <Button
                                        asChild
                                        size="sm"
                                        variant="outline"
                                        className="font-bold text-xs gap-1.5 border-indigo-300 text-indigo-700 hover:bg-indigo-50"
                                      >
                                        <Link href="/contact">
                                          <Mail className="h-3.5 w-3.5" />
                                          Open Contact Page
                                        </Link>
                                      </Button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </section>
            </main>
        </div>
        </div>
        <Dialog open={isCameraOpen} onOpenChange={setIsCameraOpen}>
          <DialogContent>
              <DialogHeader><DialogTitle>Take a Picture</DialogTitle></DialogHeader>
              <video ref={videoRef} className="w-full aspect-video rounded-md bg-muted" autoPlay muted playsInline />
              {hasCameraPermission === false && <Alert variant="destructive"><AlertTitle>Camera Access Required</AlertTitle><AlertDescription>Please allow camera access in your browser.</AlertDescription></Alert>}
              <DialogFooter>
                    <Button onClick={handleCapture} disabled={hasCameraPermission !== true}><Camera className="mr-2" /> Capture</Button>
                    {videoDevices.length > 1 && (
                        <Button variant="outline" onClick={handleSwitchCamera}>
                            <RefreshCw className="mr-2 h-4 w-4" /> Switch Camera
                        </Button>
                    )}
                    <Button variant="outline" onClick={() => setIsCameraOpen(false)}>Cancel</Button>
                </DialogFooter>
          </DialogContent>
        </Dialog>
        <canvas ref={canvasRef} className="hidden" />
        <input type="file" ref={fileInputRef} onChange={handleImageChange} accept="image/*" className="hidden" />

        <Dialog open={!!conversationToDelete} onOpenChange={() => setConversationToDelete(null)}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Delete Chat</DialogTitle>
                    <DialogDescription>
                        Are you sure you want to permanently delete the chat "{conversationToDelete?.name}"? This action cannot be undone.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button variant="outline" onClick={() => setConversationToDelete(null)}>Cancel</Button>
                    <Button variant="destructive" onClick={handleDeleteChat}>Delete</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
        </>
    )
}

export default function ChatPage() {
    const [isDemo, setIsDemo] = React.useState(false);

    React.useEffect(() => {
        if (typeof window !== 'undefined' && window.location.pathname.startsWith('/demo')) {
            setIsDemo(true);
        }
    }, []);

    const content = (
        <React.Suspense fallback={<div className="flex h-[75vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>}>
            <ChatPageContent />
        </React.Suspense>
    );

    if (isDemo) {
        return content;
    }

    return (
        <MainAppLayout>
            {content}
        </MainAppLayout>
    );
}

'use client';

import * as React from 'react';
import {
  Youtube,
  Headphones,
  Sparkles,
  Image as ImageIcon,
  BookOpen,
  Share2,
  Copy,
  Check,
  ExternalLink,
  Smartphone,
  Monitor,
  Play,
} from 'lucide-react';
import { collection, doc, orderBy, query } from 'firebase/firestore';
import {
  useUser,
  useFirestore,
  useCollection,
  useDoc,
  useMemoFirebase,
} from '@/firebase';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';

type MediaFormatType =
  | 'youtube_video'
  | 'youtube_short'
  | 'audio_overview'
  | 'comic'
  | 'infographic'
  | 'report';

type LeaderShareItem = {
  id: string;
  format: MediaFormatType;
  title: string;
  description: string;
  targetRole: string;
  youtubeId?: string | null;
  watchUrl: string;
  embedUrl?: string;
  thumbnailUrl?: string;
  assetUrl?: string;
  updatedAt: number;
};

const FORMAT_BADGE: Record<
  MediaFormatType,
  { label: string; icon: React.ElementType }
> = {
  youtube_video: { label: 'YouTube Video', icon: Monitor },
  youtube_short: { label: 'YouTube Short', icon: Smartphone },
  audio_overview: { label: 'Audio Overview', icon: Headphones },
  comic: { label: 'Comic Strip', icon: Sparkles },
  infographic: { label: 'Infographic', icon: ImageIcon },
  report: { label: 'Briefing Report', icon: BookOpen },
};

const ROLE_SIGNUP_PATH: Record<string, string> = {
  business: '/signup/business',
  leader: '/signup/leader',
  enterprise: '/signup/enterprise',
  regional: '/signup/regional',
  all: '/signup/account-type',
};

export function LeaderMediaShareKit() {
  const { user } = useUser();
  const db = useFirestore();
  const { toast } = useToast();

  const userProfileRef = useMemoFirebase(
    () => (user && db ? doc(db, 'users', user.uid) : null),
    [user, db]
  );
  const { data: userProfile } = useDoc<any>(userProfileRef);

  const isDemo =
    typeof window !== 'undefined' &&
    (sessionStorage.getItem('isDemoMode') === 'true' ||
      window.location.pathname.startsWith('/demo'));

  const visitedCommunityId =
    typeof window !== 'undefined'
      ? sessionStorage.getItem('visitedCommunityId')
      : null;

  const communityId = isDemo
    ? '9ayHMyZf4SRw2gof1AM9'
    : userProfile?.impersonating?.communityId ||
      visitedCommunityId ||
      userProfile?.primaryHomeCommunityId ||
      userProfile?.homeCommunityId ||
      userProfile?.communityId ||
      '';

  const communityRef = useMemoFirebase(
    () => (communityId && db ? doc(db, 'communities', communityId) : null),
    [communityId, db]
  );
  const { data: communityData } = useDoc<any>(communityRef);

  const communityName =
    userProfile?.impersonating?.communityName ||
    communityData?.name ||
    userProfile?.primaryHomeCommunityName ||
    userProfile?.homeCommunityName ||
    userProfile?.communityName ||
    'Our Local Community';

  const mediaQuery = useMemoFirebase(
    () =>
      db
        ? query(collection(db, 'platform_media_hub'), orderBy('updatedAt', 'desc'))
        : null,
    [db]
  );
  const { data: mediaDocs } = useCollection<any>(mediaQuery);

  const audioQuery = useMemoFirebase(
    () =>
      db
        ? query(collection(db, 'audioTours'), orderBy('updatedAt', 'desc'))
        : null,
    [db]
  );
  const { data: audioDocs } = useCollection<any>(audioQuery);

  const items = React.useMemo<LeaderShareItem[]>(() => {
    const out: LeaderShareItem[] = [];

    for (const m of mediaDocs || []) {
      if (!m?.shareWithLeaders) continue;
      out.push({
        id: m.id,
        format: (m.format as MediaFormatType) || 'youtube_video',
        title: m.title || 'Community Hub Video',
        description: m.description || '',
        targetRole: m.targetRole || 'all',
        youtubeId: m.youtubeId || null,
        watchUrl: m.watchUrl || '',
        embedUrl: m.embedUrl || '',
        thumbnailUrl: m.thumbnailUrl || '',
        assetUrl: m.assetUrl || '',
        updatedAt: typeof m.updatedAt === 'number' ? m.updatedAt : 0,
      });
    }

    for (const a of audioDocs || []) {
      if (!a?.shareWithLeaders || !a?.audioUrl) continue;
      const baseOrigin =
        typeof window !== 'undefined'
          ? window.location.origin
          : 'https://www.my-community-hub.co.uk';
      out.push({
        id: `audio_${a.id}`,
        format: 'audio_overview',
        title: a.title || 'Community Hub Audio Overview',
        description: a.text || '',
        targetRole: a.targetRole || 'all',
        watchUrl: `${baseOrigin}/listen/${a.id}${
          communityId ? `?community=${encodeURIComponent(communityId)}` : ''
        }`,
        assetUrl: a.audioUrl,
        updatedAt: typeof a.updatedAt === 'number' ? a.updatedAt : 0,
      });
    }

    return out.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }, [mediaDocs, audioDocs, communityId]);

  const [selectedItem, setSelectedItem] =
    React.useState<LeaderShareItem | null>(null);
  const [postCopy, setPostCopy] = React.useState('');
  const [copied, setCopied] = React.useState(false);

  const openShareDialog = (item: LeaderShareItem) => {
    const baseOrigin = 'https://www.my-community-hub.co.uk';
    const signupPath =
      ROLE_SIGNUP_PATH[item.targetRole] || '/signup/account-type';
    const hubSignupUrl = communityId
      ? `${baseOrigin}${signupPath}?community=${encodeURIComponent(communityId)}`
      : `${baseOrigin}${signupPath}`;

    const text = `📢 Join ${communityName} on My Community Hub!\n\n🎬 ${item.title}${
      item.description ? `\n\n${item.description.slice(0, 220)}` : ''
    }\n\n▶️ Watch / Listen here:\n${item.watchUrl}\n\n✅ Register your 100% FREE ${
      item.targetRole === 'business'
        ? 'Local Business & Virtual High Street account'
        : 'Community Hub account'
    } directly in ${communityName} (0% Data Harvesting):\n${hubSignupUrl}\n\n#MyCommunityHub #ShopLocalUK`;

    setSelectedItem(item);
    setPostCopy(text);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(postCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({
        title: 'Post Copied with Your Town Referral Link!',
        description: `Includes the official video/audio link + your ${communityName} direct sign-up link.`,
      });
    } catch {
      toast({ title: 'Copy Failed', variant: 'destructive' });
    }
  };

  if (items.length === 0) {
    return null;
  }

  return (
    <>
      <Card className="border-2 border-red-500/25 shadow-sm overflow-hidden">
        <CardHeader className="bg-gradient-to-r from-red-600/10 via-amber-500/10 to-emerald-600/10 border-b pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1.5 mb-1">
                <Youtube className="h-4 w-4" />
                Ready-to-Share Video, Audio &amp; Comic Kit
              </div>
              <CardTitle className="text-xl font-black">
                Share Official YouTube Videos &amp; Guides Pre-Linked to{' '}
                {communityName}
              </CardTitle>
              <CardDescription>
                Every share pairs our official YouTube videos, audio overviews, and comics with your own{' '}
                <strong>{communityName}</strong> direct registration link — helping you recruit local shops (70% uncapped revenue share) and residents effortlessly.
              </CardDescription>
            </div>
            <Badge variant="secondary" className="self-start sm:self-auto font-bold">
              {items.length} Official Media Asset(s)
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((item) => {
              const Icon = FORMAT_BADGE[item.format].icon;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border bg-card overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow"
                >
                  <div>
                    <div
                      onClick={() => openShareDialog(item)}
                      className="aspect-video bg-slate-900 relative cursor-pointer overflow-hidden group"
                    >
                      {item.thumbnailUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.thumbnailUrl}
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-emerald-950 text-white gap-1.5">
                          <Icon className="h-8 w-8 opacity-85" />
                          <span className="text-[11px] font-bold opacity-80">
                            {FORMAT_BADGE[item.format].label}
                          </span>
                        </div>
                      )}
                      <Badge className="absolute top-2 left-2 bg-slate-950/85 text-white text-[10px]">
                        {FORMAT_BADGE[item.format].label}
                      </Badge>
                      <div className="absolute inset-0 bg-black/25 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="h-10 w-10 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg">
                          <Play className="h-4 w-4 fill-current ml-0.5" />
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 space-y-1.5">
                      <h3 className="font-bold text-sm leading-snug line-clamp-2">
                        {item.title}
                      </h3>
                      {item.description && (
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-3.5 py-2.5 bg-muted/30 border-t flex items-center justify-between gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openShareDialog(item)}
                      className="w-full h-8 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Preview &amp; Share for {communityName}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* PREVIEW & 1-CLICK SHARE MODAL FOR LEADERS */}
      <Dialog
        open={!!selectedItem}
        onOpenChange={(open) => !open && setSelectedItem(null)}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          {selectedItem && (
            <>
              <DialogHeader>
                <DialogTitle className="font-black text-lg">
                  {selectedItem.title}
                </DialogTitle>
                <DialogDescription>
                  Preview below and share directly to your local town Facebook groups, LinkedIn, or WhatsApp — your{' '}
                  <strong>{communityName}</strong> sign-up link is already included!
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                {selectedItem.embedUrl || selectedItem.youtubeId ? (
                  <div className="aspect-video rounded-xl overflow-hidden bg-black border">
                    <iframe
                      src={
                        selectedItem.embedUrl ||
                        `https://www.youtube.com/embed/${selectedItem.youtubeId}`
                      }
                      title={selectedItem.title}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : selectedItem.format === 'audio_overview' &&
                  selectedItem.assetUrl ? (
                  <audio
                    controls
                    src={selectedItem.assetUrl}
                    className="w-full"
                  />
                ) : selectedItem.thumbnailUrl || selectedItem.assetUrl ? (
                  <div className="rounded-xl overflow-hidden bg-slate-950 p-2 flex justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={selectedItem.assetUrl || selectedItem.thumbnailUrl}
                      alt={selectedItem.title}
                      className="max-h-72 w-auto object-contain rounded"
                    />
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-muted-foreground">
                      Ready-to-Post Copy (Pre-Linked to {communityName})
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleCopy}
                      className="h-7 text-xs font-bold gap-1"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Copy Post
                    </Button>
                  </div>
                  <Textarea
                    value={postCopy}
                    onChange={(e) => setPostCopy(e.target.value)}
                    rows={6}
                    className="text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
                      selectedItem.watchUrl
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      navigator.clipboard.writeText(postCopy).catch(() => {});
                    }}
                  >
                    <Button
                      type="button"
                      size="sm"
                      className="bg-[#1877F2] hover:bg-[#1877F2]/90 text-white font-bold text-xs"
                    >
                      Share to Facebook
                    </Button>
                  </a>

                  <a
                    href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
                      selectedItem.watchUrl
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      navigator.clipboard.writeText(postCopy).catch(() => {});
                    }}
                  >
                    <Button
                      type="button"
                      size="sm"
                      className="bg-[#0A66C2] hover:bg-[#0A66C2]/90 text-white font-bold text-xs"
                    >
                      Share to LinkedIn
                    </Button>
                  </a>

                  <a
                    href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                      postCopy
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button
                      type="button"
                      size="sm"
                      className="bg-[#25D366] hover:bg-[#25D366]/90 text-slate-950 font-black text-xs"
                    >
                      Send via WhatsApp
                    </Button>
                  </a>

                  <a
                    href={selectedItem.watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-xs font-bold gap-1"
                    >
                      Open Link <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </a>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Youtube,
  Headphones,
  Sparkles,
  Image as ImageIcon,
  BookOpen,
  Play,
  ExternalLink,
  Smartphone,
  Monitor,
  Share2,
  Check,
  Copy,
} from 'lucide-react';
import { collection, doc, orderBy, query } from 'firebase/firestore';
import {
  useFirestore,
  useCollection,
  useDoc,
  useMemoFirebase,
} from '@/firebase';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type MediaFormatType =
  | 'youtube_video'
  | 'youtube_short'
  | 'audio_overview'
  | 'comic'
  | 'infographic'
  | 'report';

type ShowcaseMediaItem = {
  id: string;
  format: MediaFormatType;
  title: string;
  description: string;
  youtubeId?: string | null;
  watchUrl: string;
  embedUrl?: string;
  thumbnailUrl?: string;
  assetUrl?: string;
  isFeaturedHero?: boolean;
  updatedAt: number;
};

const FORMAT_LABELS: Record<
  MediaFormatType,
  { label: string; icon: React.ElementType; color: string }
> = {
  youtube_video: {
    label: 'YouTube Video',
    icon: Monitor,
    color: 'bg-red-500/20 text-red-300 border-red-500/40',
  },
  youtube_short: {
    label: 'YouTube Short',
    icon: Smartphone,
    color: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  },
  audio_overview: {
    label: 'Audio Overview',
    icon: Headphones,
    color: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  },
  comic: {
    label: 'Visual Comic',
    icon: Sparkles,
    color: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  infographic: {
    label: 'Infographic',
    icon: ImageIcon,
    color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  report: {
    label: 'Briefing Report',
    icon: BookOpen,
    color: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  },
};

function resolveLocalAwareMediaUrl(raw?: string): string {
  if (!raw) return '';
  if (
    typeof window !== 'undefined' &&
    window.location.hostname === 'localhost' &&
    raw.includes('/api/audio-stream/')
  ) {
    return raw.slice(raw.indexOf('/api/audio-stream/'));
  }
  return raw;
}

export function ShowcaseMediaVault() {
  const db = useFirestore();
  const { toast } = useToast();

  const channelCfgRef = useMemoFirebase(
    () => (db ? doc(db, 'platform_media_config', 'youtube') : null),
    [db]
  );
  const { data: channelCfg } = useDoc<any>(channelCfgRef);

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

  const publishedItems = React.useMemo<ShowcaseMediaItem[]>(() => {
    const items: ShowcaseMediaItem[] = [];

    for (const m of mediaDocs || []) {
      if (!m?.showOnShowcase) continue;
      items.push({
        id: m.id,
        format: (m.format as MediaFormatType) || 'youtube_video',
        title: m.title || 'Community Hub Media',
        description: m.description || '',
        youtubeId: m.youtubeId || null,
        watchUrl: m.watchUrl || '',
        embedUrl: m.embedUrl || '',
        thumbnailUrl: m.thumbnailUrl || '',
        assetUrl: m.assetUrl || '',
        isFeaturedHero: Boolean(m.isFeaturedHero),
        updatedAt: typeof m.updatedAt === 'number' ? m.updatedAt : 0,
      });
    }

    for (const a of audioDocs || []) {
      if (!a?.showOnShowcase || !a?.audioUrl) continue;
      items.push({
        id: `audio_${a.id}`,
        format: 'audio_overview',
        title: a.title || 'Community Hub Audio Overview',
        description: a.text || '',
        watchUrl: `/listen/${a.id}`,
        assetUrl: a.audioUrl,
        updatedAt: typeof a.updatedAt === 'number' ? a.updatedAt : 0,
      });
    }

    return items.sort((a, b) => {
      if (a.isFeaturedHero && !b.isFeaturedHero) return -1;
      if (!a.isFeaturedHero && b.isFeaturedHero) return 1;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }, [mediaDocs, audioDocs]);

  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [filterFmt, setFilterFmt] = React.useState<'all' | MediaFormatType>('all');
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (publishedItems.length === 0) {
      setActiveId(null);
      return;
    }
    if (!activeId || !publishedItems.some((i) => i.id === activeId)) {
      setActiveId(publishedItems[0].id);
    }
  }, [publishedItems, activeId]);

  if (publishedItems.length === 0) {
    return null;
  }

  const activeItem =
    publishedItems.find((i) => i.id === activeId) || publishedItems[0];
  const visibleItems =
    filterFmt === 'all'
      ? publishedItems
      : publishedItems.filter((i) => i.format === filterFmt);

  const handleCopyShare = async (item: ShowcaseMediaItem) => {
    const fullUrl = item.watchUrl.startsWith('/')
      ? `${typeof window !== 'undefined' ? window.location.origin : 'https://www.my-community-hub.co.uk'}${item.watchUrl}`
      : item.watchUrl;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 2000);
      toast({
        title: 'Link Copied!',
        description: 'Ready to share with neighbours, shops, or town councillors.',
      });
    } catch {
      toast({ title: 'Could not copy link', variant: 'destructive' });
    }
  };

  return (
    <section
      id="media-vault"
      className="py-16 md:py-24 bg-slate-950 border-t border-slate-800 relative overflow-hidden"
    >
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 space-y-8 relative z-10">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <Badge className="bg-red-500/20 text-red-300 border-red-500/40 text-xs font-mono uppercase px-3 py-1">
              ▶ Watch, Listen &amp; Explore
            </Badge>
            <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight font-headline">
              Official Video Explainers, Audio Overviews &amp; Visual Guides
            </h2>
            <p className="text-sm text-slate-300 max-w-3xl">
              Watch our YouTube explainers, listen to deep-dive audio overviews, or browse visual comic strips and infographics showing how My Community Hub works behind the login.
            </p>
          </div>

          {channelCfg?.subscribeUrl && (
            <a
              href={channelCfg.subscribeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0"
            >
              <Button className="bg-red-600 hover:bg-red-500 text-white font-black gap-2 shadow-lg">
                <Youtube className="h-4 w-4" />
                Subscribe on YouTube
              </Button>
            </a>
          )}
        </div>

        {/* Active Theatre Stage */}
        {activeItem && (
          <Card className="bg-slate-900/90 border-slate-800 overflow-hidden shadow-2xl">
            <CardContent className="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-7">
                {activeItem.embedUrl || activeItem.youtubeId ? (
                  <div
                    className={cn(
                      'rounded-2xl overflow-hidden bg-black border border-slate-800 mx-auto',
                      activeItem.format === 'youtube_short'
                        ? 'max-w-[300px] aspect-[9/16]'
                        : 'w-full aspect-video'
                    )}
                  >
                    <iframe
                      key={activeItem.id}
                      src={
                        activeItem.embedUrl ||
                        `https://www.youtube.com/embed/${activeItem.youtubeId}`
                      }
                      title={activeItem.title}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  </div>
                ) : activeItem.format === 'audio_overview' &&
                  activeItem.assetUrl ? (
                  <div className="p-6 rounded-2xl bg-gradient-to-br from-purple-950 via-slate-900 to-emerald-950 border border-purple-500/30 space-y-4">
                    <div className="flex items-center gap-3">
                      <Headphones className="h-7 w-7 text-purple-300" />
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-purple-300">
                          Audio Overview
                        </p>
                        <p className="text-lg font-black text-white">
                          {activeItem.title}
                        </p>
                      </div>
                    </div>
                    <audio
                      controls
                      src={resolveLocalAwareMediaUrl(activeItem.assetUrl)}
                      className="w-full"
                    />
                  </div>
                ) : activeItem.format === 'comic' ||
                  activeItem.format === 'infographic' ? (
                  <div className="rounded-2xl bg-slate-950 border border-slate-800 p-3 flex justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveLocalAwareMediaUrl(
                        activeItem.assetUrl ||
                          activeItem.thumbnailUrl ||
                          activeItem.watchUrl
                      )}
                      alt={activeItem.title}
                      className="max-h-[440px] w-auto object-contain rounded-lg"
                    />
                  </div>
                ) : (
                  <div className="p-8 rounded-2xl bg-slate-950 border border-slate-800 text-center space-y-3">
                    <BookOpen className="h-10 w-10 text-sky-400 mx-auto" />
                    <p className="text-lg font-black text-white">
                      {activeItem.title}
                    </p>
                    <a
                      href={resolveLocalAwareMediaUrl(
                        activeItem.assetUrl || activeItem.watchUrl
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button className="bg-sky-500 hover:bg-sky-400 text-slate-950 font-black gap-1.5">
                        Open Briefing Report <ExternalLink className="h-4 w-4" />
                      </Button>
                    </a>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 space-y-4">
                <Badge
                  variant="outline"
                  className={cn(
                    'text-xs font-bold',
                    FORMAT_LABELS[activeItem.format].color
                  )}
                >
                  {FORMAT_LABELS[activeItem.format].label}
                </Badge>
                <h3 className="text-xl sm:text-2xl font-black text-white leading-snug">
                  {activeItem.title}
                </h3>
                {activeItem.description && (
                  <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line line-clamp-6">
                    {activeItem.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  {activeItem.watchUrl.startsWith('/') ? (
                    <Link href={activeItem.watchUrl}>
                      <Button className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs gap-1.5">
                        Open Dedicated Player <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  ) : (
                    <a
                      href={activeItem.watchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button className="bg-red-600 hover:bg-red-500 text-white font-black text-xs gap-1.5">
                        Watch on YouTube <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    className="border-slate-700 bg-slate-950 text-slate-200 hover:text-white text-xs font-bold gap-1.5"
                    onClick={() => handleCopyShare(activeItem)}
                  >
                    {copiedId === activeItem.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5" />
                    )}
                    Copy Share Link
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filter Pills + Grid */}
        {publishedItems.length > 1 && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={filterFmt === 'all' ? 'default' : 'outline'}
                className={cn(
                  'h-8 text-xs font-bold',
                  filterFmt === 'all'
                    ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                    : 'bg-slate-900 border-slate-800 text-slate-300'
                )}
                onClick={() => setFilterFmt('all')}
              >
                All ({publishedItems.length})
              </Button>
              {(Object.keys(FORMAT_LABELS) as MediaFormatType[]).map((fmt) => {
                const cnt = publishedItems.filter((i) => i.format === fmt).length;
                if (cnt === 0) return null;
                return (
                  <Button
                    key={fmt}
                    type="button"
                    size="sm"
                    variant="outline"
                    className={cn(
                      'h-8 text-xs font-bold',
                      filterFmt === fmt
                        ? 'bg-sky-500 text-slate-950 border-sky-400'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                    )}
                    onClick={() => setFilterFmt(fmt)}
                  >
                    {FORMAT_LABELS[fmt].label} ({cnt})
                  </Button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {visibleItems.map((item) => {
                const Icon = FORMAT_LABELS[item.format].icon;
                const selected = item.id === activeItem?.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveId(item.id)}
                    className={cn(
                      'text-left rounded-xl overflow-hidden bg-slate-900/80 border transition-all hover:border-sky-400/60',
                      selected
                        ? 'border-sky-400 ring-2 ring-sky-400/40'
                        : 'border-slate-800'
                    )}
                  >
                    <div className="aspect-video bg-slate-950 relative overflow-hidden">
                      {item.thumbnailUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={resolveLocalAwareMediaUrl(item.thumbnailUrl)}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-900 to-indigo-950 text-sky-300">
                          <Icon className="h-8 w-8" />
                        </div>
                      )}
                      <div className="absolute bottom-2 right-2 h-8 w-8 rounded-full bg-slate-950/85 border border-white/20 flex items-center justify-center text-white">
                        <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                      </div>
                    </div>
                    <div className="p-3 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                        {FORMAT_LABELS[item.format].label}
                      </p>
                      <p className="text-xs font-bold text-white line-clamp-2 leading-snug">
                        {item.title}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

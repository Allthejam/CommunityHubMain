'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Copy,
  Check,
  ExternalLink,
  X,
  ZoomIn,
  Layers,
  Image as ImageIcon,
  Sparkles,
  MapPin,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import type { SeoGalleryAsset } from '@/lib/seo/public-media-seo';
import { cn } from '@/lib/utils';

type CategoryKey =
  | 'All'
  | 'Platform Feature'
  | 'Marketing Gallery'
  | 'Infographic & Comic'
  | 'UK Community Hub';

const CATEGORIES: { key: CategoryKey; label: string; icon: React.ElementType }[] = [
  { key: 'All', label: 'All Visuals', icon: Layers },
  { key: 'Platform Feature', label: 'Core Platform Features', icon: Sparkles },
  { key: 'Marketing Gallery', label: 'Official Marketing Gallery', icon: ImageIcon },
  { key: 'Infographic & Comic', label: 'Infographics, Comics & Media', icon: Sparkles },
  { key: 'UK Community Hub', label: 'UK Community Hubs', icon: MapPin },
];

export function PublicMediaGalleryClient({
  assets,
}: {
  assets: SeoGalleryAsset[];
}) {
  const { toast } = useToast();
  const [selectedCategory, setSelectedCategory] =
    React.useState<CategoryKey>('All');
  const [lightboxAsset, setLightboxAsset] =
    React.useState<SeoGalleryAsset | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const handleCopyUrl = async (asset: SeoGalleryAsset) => {
    try {
      await navigator.clipboard.writeText(asset.absoluteImageUrl);
      setCopiedId(asset.id);
      setTimeout(() => setCopiedId(null), 2200);
      toast({
        title: 'Direct Image URL Copied!',
        description: asset.absoluteImageUrl,
      });
    } catch {
      toast({ title: 'Could not copy link', variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-8">
      {/* Category Filter Pills (NOTE: hidden items use CSS `hidden` rather than unmounting so SSR HTML contains 100% of `<img>` tags on initial Googlebot crawl!) */}
      <div className="flex flex-wrap items-center gap-2">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const count =
            cat.key === 'All'
              ? assets.length
              : assets.filter((a) => a.category === cat.key).length;
          if (cat.key !== 'All' && count === 0) return null;

          const active = selectedCategory === cat.key;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => setSelectedCategory(cat.key)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black transition-all border',
                active
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-950/50'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>
                {cat.label} ({count})
              </span>
            </button>
          );
        })}
      </div>

      {/* SSR-Preserved Image Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {assets.map((asset, index) => {
          const isHidden =
            selectedCategory !== 'All' && asset.category !== selectedCategory;

          return (
            <figure
              key={asset.id}
              itemScope
              itemType="https://schema.org/ImageObject"
              className={cn(
                'group rounded-2xl overflow-hidden bg-slate-900/90 border border-slate-800 hover:border-emerald-500/50 transition-all shadow-lg flex flex-col justify-between',
                isHidden && 'hidden'
              )}
            >
              <div>
                <div
                  onClick={() => setLightboxAsset(asset)}
                  className="relative aspect-[16/10] bg-slate-950 overflow-hidden cursor-pointer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={asset.relativeImageUrl}
                    alt={asset.altText}
                    title={asset.title}
                    itemProp="contentUrl"
                    loading={index < 6 ? 'eager' : 'lazy'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-3 left-3">
                    <Badge className="bg-slate-950/85 text-emerald-300 border-emerald-400/30 text-[10px] font-bold">
                      {asset.category}
                    </Badge>
                  </div>
                  <div className="absolute bottom-3 right-3 h-8 w-8 rounded-full bg-slate-950/80 border border-white/20 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <ZoomIn className="h-4 w-4" />
                  </div>
                </div>

                <figcaption className="p-4 space-y-1.5">
                  <h2
                    itemProp="name"
                    className="text-sm font-black text-white leading-snug line-clamp-2"
                  >
                    {asset.title}
                  </h2>
                  <p
                    itemProp="caption"
                    className="text-xs text-slate-300 leading-relaxed line-clamp-3"
                  >
                    {asset.caption}
                  </p>
                  <meta itemProp="creator" content="My Community Hub" />
                  <meta itemProp="creditText" content="My Community Hub (my-community-hub.co.uk)" />
                </figcaption>
              </div>

              <div className="px-4 py-3 bg-slate-950/60 border-t border-slate-800/80 flex items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleCopyUrl(asset)}
                  className="h-7 px-2.5 text-[11px] font-bold text-slate-300 hover:text-white gap-1"
                >
                  {copiedId === asset.id ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copy Image Link
                </Button>

                {asset.linkHref && (
                  <Link
                    href={asset.linkHref}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 hover:text-emerald-300"
                  >
                    Explore <ArrowRight className="h-3 w-3" />
                  </Link>
                )}
              </div>
            </figure>
          );
        })}
      </div>

      {/* Full-Resolution Lightbox */}
      {lightboxAsset && (
        <div
          onClick={() => setLightboxAsset(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl w-full rounded-2xl bg-slate-900 border border-slate-700 overflow-hidden shadow-2xl space-y-4 p-4 sm:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/30 text-[10px] mb-1.5">
                  {lightboxAsset.category}
                </Badge>
                <h3 className="text-lg font-black text-white">
                  {lightboxAsset.title}
                </h3>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setLightboxAsset(null)}
                className="text-slate-300 hover:text-white"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <div className="rounded-xl bg-slate-950 border border-slate-800 p-2 flex justify-center max-h-[65vh] overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxAsset.relativeImageUrl}
                alt={lightboxAsset.altText}
                className="max-h-[60vh] w-auto object-contain rounded-lg"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                {lightboxAsset.caption}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="border-slate-700 bg-slate-950 text-white text-xs font-bold gap-1.5"
                  onClick={() => handleCopyUrl(lightboxAsset)}
                >
                  <Copy className="h-3.5 w-3.5" /> Copy URL
                </Button>
                <a
                  href={lightboxAsset.relativeImageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button
                    type="button"
                    size="sm"
                    className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs gap-1.5"
                  >
                    Open Original <ExternalLink className="h-3.5 w-3.5" />
                  </Button>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

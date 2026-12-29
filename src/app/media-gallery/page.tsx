import type { Metadata } from 'next';
import Link from 'next/link';
import { Radio, Sparkles, ArrowRight, Store, Headphones } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  CANONICAL_SITE_ORIGIN,
  getAllPublicSeoImages,
} from '@/lib/seo/public-media-seo';
import { PublicMediaGalleryClient } from '@/components/seo/public-media-gallery-client';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const assets = await getAllPublicSeoImages();
  const topOgImages = assets.slice(0, 4).map((a) => ({
    url: a.absoluteImageUrl,
    width: 1200,
    height: 630,
    alt: a.altText,
  }));

  const title =
    'My Community Hub Visual Gallery — UK Digital Town Square, Virtual High Street, Infographics & Town Hubs';
  const description =
    'Explore official visuals, platform previews, infographics, comic guides, Virtual High Street shopfronts, and mapped UK community hubs on My Community Hub (my-community-hub.co.uk).';

  return {
    title,
    description,
    keywords: [
      'My Community Hub',
      'My Community Hub app',
      'Community Hub UK images',
      'UK digital town square',
      'Virtual High Street UK',
      'Community Hub infographics',
      'local community app UK',
      'civic resilience platform UK',
    ],
    alternates: {
      canonical: `${CANONICAL_SITE_ORIGIN}/media-gallery`,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    openGraph: {
      title,
      description,
      url: `${CANONICAL_SITE_ORIGIN}/media-gallery`,
      siteName: 'My Community Hub',
      locale: 'en_GB',
      type: 'website',
      images: topOgImages,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: topOgImages.map((i) => i.url),
    },
  };
}

export default async function PublicMediaGalleryPage() {
  const assets = await getAllPublicSeoImages();
  const pageUrl = `${CANONICAL_SITE_ORIGIN}/media-gallery`;

  const imageGallerySchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${CANONICAL_SITE_ORIGIN}/#organization`,
        name: 'My Community Hub',
        alternateName: ['Community Hub', 'My Community Hub UK'],
        url: CANONICAL_SITE_ORIGIN,
        logo: 'https://i.postimg.cc/ydfsPkvz/Hublogo512x512.png',
        image: `${CANONICAL_SITE_ORIGIN}/images/about/hero.jpg`,
      },
      {
        '@type': 'ImageGallery',
        '@id': `${pageUrl}#gallery`,
        url: pageUrl,
        name: 'My Community Hub Official Visual & Media Gallery',
        description:
          'Official marketing visuals, feature screenshots, infographics, visual comics, and UK town hub photography from My Community Hub.',
        inLanguage: 'en-GB',
        publisher: {
          '@id': `${CANONICAL_SITE_ORIGIN}/#organization`,
        },
        about: {
          '@type': 'SoftwareApplication',
          name: 'My Community Hub',
          applicationCategory: 'SocialNetworkingApplication',
          operatingSystem: 'Web, iOS, Android',
          url: CANONICAL_SITE_ORIGIN,
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'GBP',
          },
        },
        associatedMedia: assets.slice(0, 120).map((asset) => ({
          '@type': 'ImageObject',
          '@id': `${pageUrl}#${asset.id}`,
          name: asset.title,
          caption: asset.caption,
          description: asset.altText,
          contentUrl: asset.absoluteImageUrl,
          url: asset.absoluteImageUrl,
          representativeOfPage: asset.id === 'static-hero',
          creditText: 'My Community Hub',
          copyrightNotice: '© My Community Hub (my-community-hub.co.uk)',
          acquireLicensePage: `${CANONICAL_SITE_ORIGIN}/about`,
          creator: {
            '@type': 'Organization',
            name: 'My Community Hub',
            url: CANONICAL_SITE_ORIGIN,
          },
        })),
      },
    ],
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(imageGallerySchema) }}
      />

      {/* Top Public Navigation */}
      <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur sticky top-0 z-30">
        <div className="container max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-black text-white group-hover:text-emerald-300 transition-colors">
                My Community Hub
              </p>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                Official Visual &amp; Media Gallery
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <Link href="/public-directory" className="hidden md:inline-flex">
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-slate-300 hover:text-white gap-1.5"
              >
                <Store className="h-3.5 w-3.5 text-emerald-400" />
                Public Directory
              </Button>
            </Link>
            <Link href="/showcase" className="hidden sm:inline-flex">
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-slate-300 hover:text-white"
              >
                Platform Showcase
              </Button>
            </Link>
            <Link href="/why-not" className="hidden lg:inline-flex">
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-slate-300 hover:text-white gap-1.5"
              >
                <Headphones className="h-3.5 w-3.5 text-sky-400" />
                Podcast &amp; Q&amp;A
              </Button>
            </Link>
            <Link href="/signup/account-type">
              <Button
                size="sm"
                className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs gap-1.5"
              >
                Join Free <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-10">
        <div className="max-w-3xl space-y-3">
          <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-400/40 text-xs font-mono uppercase px-3 py-1">
            ✦ My Community Hub • Visual Library ({assets.length} Assets)
          </Badge>
          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight font-headline leading-tight">
            Inside My Community Hub: Features, Infographics &amp; UK Town Hubs
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Browse official visuals from <strong>My Community Hub</strong> — covering our 8:00 AM Daily Morning Briefings, Geofenced UK Community Maps, 0%-Commission Virtual High Street Storefronts, Civil &amp; Emergency Resilience (CEAP), and our uncapped 70% Community Leader revenue share.
          </p>
        </div>

        <PublicMediaGalleryClient assets={assets} />

        {/* Bottom Free Registration Callout */}
        <section className="p-6 sm:p-8 rounded-2xl bg-gradient-to-r from-emerald-950 via-slate-900 to-sky-950 border border-emerald-500/30 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-black uppercase tracking-wider text-emerald-300">
              100% Free Registration • 0% Personal Data Harvesting
            </p>
            <h2 className="text-xl sm:text-2xl font-black text-white">
              Ready to join your local hub, list a High Street business, or lead your town?
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              Every account includes full Resident access for free — with optional back-offices for Local Businesses, Community Leaders (70% revenue share), Enterprises, and Regional Authorities.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link href="/signup/account-type">
              <Button className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black gap-1.5">
                <Sparkles className="h-4 w-4" />
                Register Free Today
              </Button>
            </Link>
            <Link href="/showcase">
              <Button
                variant="outline"
                className="border-slate-700 bg-slate-950 text-white hover:bg-slate-800 font-bold"
              >
                Interactive Showcase
              </Button>
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800 py-8 text-xs text-slate-400">
        <div className="container max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>
            © {new Date().getFullYear()} <strong>My Community Hub</strong> (`my-community-hub.co.uk`) — UK Digital Town Square &amp; Local Business Network
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/" className="hover:text-white">
              Sign In
            </Link>
            <Link href="/public-directory" className="hover:text-white">
              Public Directory
            </Link>
            <Link href="/showcase" className="hover:text-white">
              Showcase
            </Link>
            <Link href="/why-not" className="hover:text-white">
              Podcast &amp; Q&amp;A
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

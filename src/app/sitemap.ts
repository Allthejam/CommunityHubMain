import type { MetadataRoute } from 'next';
import { getPublicBusinessesAction } from '@/lib/actions/publicDirectoryActions';
import {
  CANONICAL_SITE_ORIGIN,
  getAllPublicSeoImages,
} from '@/lib/seo/public-media-seo';

export const dynamic = 'force-dynamic';

function toAbsoluteUrl(baseUrl: string, maybeRelative?: string | null): string | null {
  if (!maybeRelative || typeof maybeRelative !== 'string') return null;
  const trimmed = maybeRelative.trim();
  if (!trimmed || trimmed.startsWith('data:')) return null;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${baseUrl}${trimmed}`;
  }
  return null;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = CANONICAL_SITE_ORIGIN;

  // Load all shared Marketing Gallery, Comics/Infographics, Platform Visuals & UK Town Hub images
  const seoImages = await getAllPublicSeoImages().catch(() => []);
  const allSeoImageUrls = Array.from(
    new Set(seoImages.map((img) => img.absoluteImageUrl).filter(Boolean))
  );
  const coreFeatureImageUrls = seoImages
    .filter((img) => img.category === 'Platform Feature')
    .map((img) => img.absoluteImageUrl);
  const showcaseImageUrls = seoImages
    .filter(
      (img) =>
        img.category === 'Platform Feature' ||
        img.category === 'Infographic & Comic'
    )
    .map((img) => img.absoluteImageUrl);

  // Base static public routes (with Google Image Sitemap `images` arrays!)
  const routes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1.0,
      images: coreFeatureImageUrls,
    },
    {
      url: `${baseUrl}/media-gallery`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.95,
      images: allSeoImageUrls.slice(0, 950),
    },
    {
      url: `${baseUrl}/showcase`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.92,
      images: showcaseImageUrls.slice(0, 200),
    },
    {
      url: `${baseUrl}/public-directory`,
      lastModified: new Date(),
      changeFrequency: 'hourly',
      priority: 0.9,
      images: [`${baseUrl}/images/about/highstreet.jpg`],
    },
    {
      url: `${baseUrl}/why-not`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.9,
      images: [`${baseUrl}/images/about/hero.jpg`],
    },
    {
      url: `${baseUrl}/enterprise-partners`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/national-advertisers`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/directory/advertise`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
      images: coreFeatureImageUrls,
    },
    // Registration & Account Types (Public & Searchable)
    {
      url: `${baseUrl}/signup/account-type`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/signup/business`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/signup/leader`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/signup/personal`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.75,
    },
    {
      url: `${baseUrl}/signup/regional`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.75,
    },
    {
      url: `${baseUrl}/signup/enterprise`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.65,
    },
    {
      url: `${baseUrl}/signup/national`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.65,
    },
    // Public Interactive Demo Hub (Oakridge Showcase Sandbox - No Login Required)
    {
      url: `${baseUrl}/demo/home`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/demo/login`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/demo/about`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/demo/directory`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/demo/directory/advertise`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/demo/shopping`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/demo/shopping/highstreet`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/demo/shopping/offers`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/demo/events`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/demo/news`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/demo/whatson`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/demo/jobs`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/demo/travel`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/demo/charities`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/demo/forum`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/demo/guestbook`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/demo/communities`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/demo/regional-networks`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/demo/enterprise-partners`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/demo/national-advertisers`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/demo/defibrillators-and-ev`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/demo/lost-and-found`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/demo/marketplace`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/demo/polls`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/demo/campaigns`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/demo/petitions`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.6,
    },
  ];

  // Dynamic public business listings, mini-websites & local storefronts (with crawlable business images!)
  try {
    const businesses = await getPublicBusinessesAction();
    const businessRoutes: MetadataRoute.Sitemap = [];
    for (const b of businesses) {
      const lastMod = b.createdAt ? new Date(b.createdAt) : new Date();
      const freq = b.isLive ? ('daily' as const) : ('weekly' as const);
      const isNationalAdvert =
        b.listingType === 'featured_ad' || b.listingType === 'valued_partner';

      const bizImages = Array.from(
        new Set(
          [
            toAbsoluteUrl(baseUrl, b.bannerImage),
            toAbsoluteUrl(baseUrl, b.logoImage),
          ].filter((u): u is string => Boolean(u))
        )
      );

      if (!isNationalAdvert) {
        businessRoutes.push({
          url: `${baseUrl}/businesses/${b.id}`,
          lastModified: lastMod,
          changeFrequency: freq,
          priority: b.isLive ? 0.9 : 0.7,
          ...(bizImages.length > 0 ? { images: bizImages } : {}),
        });
      }
      businessRoutes.push({
        url: `${baseUrl}/public-directory/${b.id}`,
        lastModified: lastMod,
        changeFrequency: freq,
        priority: b.isLive ? 0.8 : 0.6,
        ...(bizImages.length > 0 ? { images: bizImages } : {}),
      });
      if (!isNationalAdvert && (b as any).storefrontSubscription) {
        businessRoutes.push({
          url: `${baseUrl}/shopping/store/${b.id}`,
          lastModified: lastMod,
          changeFrequency: 'daily' as const,
          priority: 0.85,
          ...(bizImages.length > 0 ? { images: bizImages } : {}),
        });
      }
    }

    return [...routes, ...businessRoutes];
  } catch (error) {
    console.error('Error generating dynamic business sitemap:', error);
    return routes;
  }
}

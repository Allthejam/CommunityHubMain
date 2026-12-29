const PROJECT_ID =
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'studio-293583498-5253a';

export const CANONICAL_SITE_ORIGIN = 'https://my-community-hub.co.uk';

export type SeoGalleryAsset = {
  id: string;
  title: string;
  caption: string;
  category: 'Platform Feature' | 'Marketing Gallery' | 'Infographic & Comic' | 'UK Community Hub';
  /** Relative path starting with `/` (works on both localhost and production) */
  relativeImageUrl: string;
  /** Canonical absolute HTTPS URL for sitemap.xml, OpenGraph, and Schema.org ImageObject */
  absoluteImageUrl: string;
  altText: string;
  linkHref?: string;
  updatedAtIso: string;
};

/**
 * Turns any human title into a clean, keyword-rich filename slug prefixed with `my-community-hub-`
 * so Google Images strongly associates every asset with "My Community Hub".
 */
export function buildSeoImageSlug(rawTitle?: string | null, fallback = 'platform-feature'): string {
  const base = (rawTitle || fallback)
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);

  const clean = base || fallback;
  if (clean.startsWith('my-community-hub')) {
    return `${clean}.jpg`;
  }
  if (clean.startsWith('community-hub')) {
    return `my-${clean}.jpg`;
  }
  return `my-community-hub-${clean}.jpg`;
}

/**
 * Converts a Firestore `data:image/...` or internal URL into a clean, crawlable `/media/.../*.jpg` URL.
 * External `https://` URLs that are already public files remain intact (or use `/media/...` when stored inline).
 */
export function toBusinessSeoImageUrl(params: {
  businessId: string;
  businessName: string;
  communityName?: string | null;
  rawImage?: string | null;
  kind: 'business-banner' | 'business-logo';
  absolute?: boolean;
}): string | null {
  const { businessId, businessName, communityName, rawImage, kind, absolute = false } = params;
  if (!rawImage || typeof rawImage !== 'string' || !rawImage.trim()) return null;

  const trimmed = rawImage.trim();
  const prefix = absolute ? CANONICAL_SITE_ORIGIN : '';

  if (trimmed.startsWith('data:image/')) {
    const slug = buildSeoImageSlug(
      `${businessName} ${communityName || ''} ${kind === 'business-logo' ? 'logo' : 'high-street'}`
    );
    return `${prefix}/media/${kind}/${encodeURIComponent(businessId)}/${slug}`;
  }

  if (trimmed.startsWith('/')) {
    return `${prefix}${trimmed}`;
  }

  return trimmed;
}

export function toPartnerSeoImageUrl(params: {
  advertId: string;
  headline: string;
  rawImage?: string | null;
  absolute?: boolean;
}): string | null {
  const { advertId, headline, rawImage, absolute = false } = params;
  if (!rawImage || typeof rawImage !== 'string' || !rawImage.trim()) return null;
  const trimmed = rawImage.trim();
  const prefix = absolute ? CANONICAL_SITE_ORIGIN : '';

  if (trimmed.startsWith('data:image/')) {
    const slug = buildSeoImageSlug(`${headline} partner`);
    return `${prefix}/media/partner/${encodeURIComponent(advertId)}/${slug}`;
  }
  if (trimmed.startsWith('/')) {
    return `${prefix}${trimmed}`;
  }
  return trimmed;
}

function cleanAssetTitleFromDoc(description?: string, storagePath?: string): string {
  if (
    description &&
    description.trim() &&
    description.trim() !== 'Auto-indexed from Storage'
  ) {
    return description.trim();
  }
  if (storagePath) {
    const file = storagePath.split('/').pop() || '';
    const cleaned = file
      .replace(/^\d+[-_]/, '')
      .replace(/\.[^/.]+$/, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    if (cleaned) {
      return cleaned.replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }
  return 'UK Digital Town Square & Virtual High Street';
}

const STATIC_PLATFORM_VISUALS: Omit<SeoGalleryAsset, 'updatedAtIso'>[] = [
  {
    id: 'static-hero',
    title: 'My Community Hub — UK Digital Town Square & Connected Local Economy',
    caption:
      'One trusted hyperlocal platform uniting UK residents, independent High Street shops, Community Leaders, and Civil Resilience.',
    category: 'Platform Feature',
    relativeImageUrl: '/images/about/hero.jpg',
    absoluteImageUrl: `${CANONICAL_SITE_ORIGIN}/images/about/hero.jpg`,
    altText:
      'My Community Hub app — UK digital town square connecting local residents, High Street shops, and community councils',
    linkHref: '/showcase',
  },
  {
    id: 'static-highstreet',
    title: 'Virtual High Street & 0% Commission Local Shopping',
    caption:
      'Independent butchers, bakeries, cafés, trades, and boutiques selling locally with Community Courier doorstep delivery and 0% platform order commission.',
    category: 'Platform Feature',
    relativeImageUrl: '/images/about/highstreet.jpg',
    absoluteImageUrl: `${CANONICAL_SITE_ORIGIN}/images/about/highstreet.jpg`,
    altText:
      'My Community Hub Virtual High Street — independent UK local shops and businesses directory',
    linkHref: '/public-directory',
  },
  {
    id: 'static-geofencing',
    title: 'Interactive Geofenced UK Community Boundaries & Live GPS Locate Me',
    caption:
      'Precision GeoJSON town and parish boundaries powering 8:00 AM Daily Briefings, 30-mile roadwork alerts, and automatic visitor welcome prompts.',
    category: 'Platform Feature',
    relativeImageUrl: '/images/about/geofencing.jpg',
    absoluteImageUrl: `${CANONICAL_SITE_ORIGIN}/images/about/geofencing.jpg`,
    altText:
      'My Community Hub interactive UK town boundary geofencing map and live GPS Locate Me feature',
    linkHref: '/showcase',
  },
  {
    id: 'static-emergency',
    title: 'Statutory Civil & Emergency Resilience Engine (CEAP)',
    caption:
      'Real-time flood, storm, wildfire, grid outage, and water shortage response protocols with mapped refuge centres and volunteer 4x4/radio rosters.',
    category: 'Platform Feature',
    relativeImageUrl: '/images/about/emergency.jpg',
    absoluteImageUrl: `${CANONICAL_SITE_ORIGIN}/images/about/emergency.jpg`,
    altText:
      'My Community Hub Civil and Emergency Resilience Engine dashboard for UK towns and parishes',
    linkHref: '/showcase',
  },
  {
    id: 'static-regional',
    title: 'Regional Council & National Park Multi-Town Broadcast Network',
    caption:
      'Verified regional broadcasts and visitor trail coordination across Councils, National Parks, and neighbouring communities.',
    category: 'Platform Feature',
    relativeImageUrl: '/images/about/regional.jpg',
    absoluteImageUrl: `${CANONICAL_SITE_ORIGIN}/images/about/regional.jpg`,
    altText:
      'My Community Hub Regional Network Authority dashboard for UK Councils and National Parks',
    linkHref: '/signup/regional',
  },
  {
    id: 'static-security',
    title: '100% Free Registration & 0% Personal Data Harvesting',
    caption:
      'GDPR-first British civic infrastructure with zero surveillance algorithms, zero tracking ad feeds, and an uncapped 70% local community revenue share.',
    category: 'Platform Feature',
    relativeImageUrl: '/images/about/security.jpg',
    absoluteImageUrl: `${CANONICAL_SITE_ORIGIN}/images/about/security.jpg`,
    altText:
      'My Community Hub privacy-first UK community app with 0% data harvesting and 100% free registration',
    linkHref: '/signup/account-type',
  },
];

async function fetchFirestoreCollectionRest(
  collectionName: string,
  pageSize = 200
): Promise<any[]> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/${collectionName}?pageSize=${pageSize}`;
    const res = await fetch(url, { next: { revalidate: 120 } });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.documents) ? json.documents : [];
  } catch {
    return [];
  }
}

/**
 * Collects all public, search-engine-indexable visual assets across:
 *   1. Built-in Platform Feature visuals (`/images/about/*.jpg`)
 *   2. Shared Admin & Main App Marketing Image Gallery (`platform_marketing_gallery`)
 *   3. Published Comics & Visual Infographics from YouTube & Media Hub (`platform_media_hub`)
 *   4. Active UK Community Hub cover photos (`community_profiles` + `communities`)
 */
export async function getAllPublicSeoImages(): Promise<SeoGalleryAsset[]> {
  const nowIso = new Date().toISOString();
  const assets: SeoGalleryAsset[] = STATIC_PLATFORM_VISUALS.map((item) => ({
    ...item,
    updatedAtIso: nowIso,
  }));

  const [galleryDocs, mediaVaultDocs, communitiesDocs, profileDocs] =
    await Promise.all([
      fetchFirestoreCollectionRest('platform_marketing_gallery', 300),
      fetchFirestoreCollectionRest('platform_media_hub', 150),
      fetchFirestoreCollectionRest('communities', 150),
      fetchFirestoreCollectionRest('community_profiles', 150),
    ]);

  // 1. Shared Platform Marketing Gallery (`platform_marketing_gallery`)
  for (const d of galleryDocs) {
    const docId = String(d?.name || '').split('/').pop() || '';
    const f = d?.fields || {};
    if (!docId) continue;

    // Respect optional opt-out flag if Admin explicitly turned off Google indexing for an item
    if (f?.isSearchIndexed?.booleanValue === false) continue;

    const rawUrl = f?.url?.stringValue || '';
    if (!rawUrl) continue;

    const title = cleanAssetTitleFromDoc(
      f?.description?.stringValue,
      f?.path?.stringValue
    );
    const slug = buildSeoImageSlug(title);
    const relUrl = `/media/gallery/${encodeURIComponent(docId)}/${slug}`;

    assets.push({
      id: `gallery-${docId}`,
      title: `${title} | My Community Hub`,
      caption: `${title} — Official visual from My Community Hub (my-community-hub.co.uk), the UK digital town square for local residents, High Street businesses, and Community Leaders.`,
      category: 'Marketing Gallery',
      relativeImageUrl: relUrl,
      absoluteImageUrl: `${CANONICAL_SITE_ORIGIN}${relUrl}`,
      altText: `My Community Hub — ${title}`,
      linkHref: '/signup/account-type',
      updatedAtIso: d?.updateTime || nowIso,
    });
  }

  // 2. Infographics, Visual Comics & YouTube Thumbnails (`platform_media_hub`)
  for (const d of mediaVaultDocs) {
    const docId = String(d?.name || '').split('/').pop() || '';
    const f = d?.fields || {};
    if (!docId) continue;
    if (f?.showOnShowcase?.booleanValue === false) continue;

    const fmt = f?.format?.stringValue || '';
    const title = f?.title?.stringValue || 'Community Hub Visual Guide';
    const desc =
      f?.description?.stringValue ||
      `${title} — Official My Community Hub visual guide and explainer.`;

    if (fmt === 'comic' || fmt === 'infographic') {
      const slug = buildSeoImageSlug(`${title} ${fmt}`);
      const relUrl = `/media/vault/${encodeURIComponent(docId)}/${slug}`;
      assets.push({
        id: `vault-${docId}`,
        title: `${title} | My Community Hub`,
        caption: desc,
        category: 'Infographic & Comic',
        relativeImageUrl: relUrl,
        absoluteImageUrl: `${CANONICAL_SITE_ORIGIN}${relUrl}`,
        altText: `My Community Hub ${fmt === 'comic' ? 'Comic' : 'Infographic'} — ${title}`,
        linkHref: '/showcase#media-vault',
        updatedAtIso: d?.updateTime || nowIso,
      });
    } else if (
      (fmt === 'youtube_video' || fmt === 'youtube_short') &&
      f?.thumbnailUrl?.stringValue?.startsWith('http')
    ) {
      const thumb = f.thumbnailUrl.stringValue;
      assets.push({
        id: `ytthumb-${docId}`,
        title: `${title} (Video) | My Community Hub`,
        caption: desc,
        category: 'Infographic & Comic',
        relativeImageUrl: thumb,
        absoluteImageUrl: thumb,
        altText: `My Community Hub Video — ${title}`,
        linkHref: f?.watchUrl?.stringValue || '/showcase#media-vault',
        updatedAtIso: d?.updateTime || nowIso,
      });
    }
  }

  // 3. Mapped UK Community Hub Cover Images (`communities` + `community_profiles`)
  const commMap = new Map<string, { name: string; region: string; isDemo: boolean; directImg: string }>();
  for (const d of communitiesDocs) {
    const id = String(d?.name || '').split('/').pop() || '';
    const f = d?.fields || {};
    const name = f?.name?.stringValue || '';
    const isDemo =
      id === '9ayHMyZf4SRw2gof1AM9' ||
      f?.isDemo?.booleanValue === true ||
      name.toLowerCase().includes('demo');
    if (!id || !name || isDemo) continue;
    commMap.set(id, {
      name,
      region: f?.region?.stringValue || f?.state?.stringValue || 'United Kingdom',
      isDemo,
      directImg:
        f?.bannerImage?.stringValue ||
        f?.imageUrl?.stringValue ||
        f?.heroImage?.stringValue ||
        '',
    });
  }

  const profileImgMap = new Map<string, string>();
  for (const p of profileDocs) {
    const id = String(p?.name || '').split('/').pop() || '';
    const f = p?.fields || {};
    const img =
      f?.bannerImage?.stringValue ||
      f?.heroImage?.stringValue ||
      f?.imageUrl?.stringValue ||
      f?.aboutImage?.stringValue ||
      '';
    if (id && img) {
      profileImgMap.set(id, img);
    }
  }

  for (const [commId, info] of commMap.entries()) {
    const rawImg = profileImgMap.get(commId) || info.directImg;
    if (!rawImg) continue;
    const slug = buildSeoImageSlug(`${info.name} ${info.region} community hub`);
    const relUrl = `/media/community/${encodeURIComponent(commId)}/${slug}`;

    assets.push({
      id: `comm-${commId}`,
      title: `${info.name} Community Hub (${info.region})`,
      caption: `Official My Community Hub local town network for ${info.name}, ${info.region} — local news, Virtual High Street shops, events, and civic resilience.`,
      category: 'UK Community Hub',
      relativeImageUrl: relUrl,
      absoluteImageUrl: `${CANONICAL_SITE_ORIGIN}${relUrl}`,
      altText: `My Community Hub — ${info.name}, ${info.region} local digital town square`,
      linkHref: `/signup/account-type?community=${encodeURIComponent(commId)}`,
      updatedAtIso: nowIso,
    });
  }

  return assets;
}

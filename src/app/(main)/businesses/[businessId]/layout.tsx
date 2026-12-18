import type { Metadata } from 'next';
import { initializeAdminApp } from '@/firebase/admin-app';

const BASE_URL = 'https://my-community-hub.co.uk';

async function getBusinessSeoData(businessId: string) {
  try {
    const { firestore } = initializeAdminApp();
    const docSnap = await firestore.collection('businesses').doc(businessId).get();
    if (!docSnap.exists) return null;
    const data = docSnap.data() || {};

    let communityName = data.primaryCommunityName || data.communityName || '';
    if (!communityName && data.primaryCommunityId) {
      const commSnap = await firestore.collection('communities').doc(data.primaryCommunityId).get();
      if (commSnap.exists) {
        communityName = commSnap.data()?.name || '';
      }
    }

    const name = data.businessName || data.name || 'Local Business';
    const category = data.businessCategory
      ? String(data.businessCategory)
          .split('-')
          .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' & ')
      : 'Local Business';

    const storeSettings = data.storeSettings || {};
    const hasDelivery = Boolean(storeSettings.enableLocalDelivery || storeSettings.enableNationalShipping || storeSettings.enableCourierDelivery);
    const hasStorefront = Boolean(data.storefrontSubscription);
    const fulfilmentNote = hasStorefront
      ? hasDelivery
        ? `Shop online with local collection or delivery in ${communityName || 'your area'}.`
        : `Browse products online for Click & Collect or in-store shopping in ${communityName || 'your local high street'}.`
      : `Visit in-store and support the local high street in ${communityName || 'your community'}.`;

    return {
      id: docSnap.id,
      name,
      category,
      communityName: communityName || 'Local Community',
      shortDescription: data.shortDescription || '',
      fulfilmentNote,
      logoImage: data.logoImage || '',
      bannerImage: data.bannerImage || '',
      contactEmail: data.contactEmail || '',
      contactNumber: data.contactNumber || '',
      website: data.website || '',
      address: Array.isArray(data.addresses) && data.addresses[0] ? data.addresses[0] : null,
      hasStorefront,
    };
  } catch (err) {
    console.warn('Failed to load business SEO data:', err);
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ businessId: string }>;
}): Promise<Metadata> {
  const { businessId } = await params;
  const biz = await getBusinessSeoData(businessId);
  if (!biz) {
    return {
      title: 'Local Business | Community Hub',
      description: 'Discover independent local businesses and support your local high street on Community Hub.',
    };
  }

  const title = `${biz.name} — ${biz.category} in ${biz.communityName} | Community Hub`;
  const description = [
    biz.shortDescription,
    `${biz.name} is part of the ${biz.communityName} High Street on Community Hub.`,
    biz.fulfilmentNote,
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 160);

  const imageUrl = biz.bannerImage || biz.logoImage || `${BASE_URL}/images/about/highstreet.jpg`;
  const canonicalUrl = `${BASE_URL}/businesses/${biz.id}`;

  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: 'Community Hub',
      type: 'website',
      images: imageUrl ? [{ url: imageUrl, alt: `${biz.name} in ${biz.communityName}` }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: imageUrl ? [imageUrl] : undefined,
    },
  };
}

export default async function BusinessProfileLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const biz = await getBusinessSeoData(businessId);

  const jsonLd = biz
    ? {
        '@context': 'https://schema.org',
        '@type': 'LocalBusiness',
        name: biz.name,
        description: biz.shortDescription || `${biz.name} — ${biz.category} in ${biz.communityName}`,
        url: `${BASE_URL}/businesses/${biz.id}`,
        image: biz.bannerImage || biz.logoImage || undefined,
        telephone: biz.contactNumber || undefined,
        email: biz.contactEmail || undefined,
        areaServed: {
          '@type': 'City',
          name: biz.communityName,
        },
        address: biz.address
          ? {
              '@type': 'PostalAddress',
              streetAddress: biz.address.addressLine1 || undefined,
              addressLocality: biz.address.city || biz.communityName,
              postalCode: biz.address.postcode || undefined,
              addressCountry: 'GB',
            }
          : {
              '@type': 'PostalAddress',
              addressLocality: biz.communityName,
              addressCountry: 'GB',
            },
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      {children}
    </>
  );
}

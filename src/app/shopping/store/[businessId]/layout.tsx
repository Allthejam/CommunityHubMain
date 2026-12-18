import type { Metadata } from 'next';
import { initializeAdminApp } from '@/firebase/admin-app';

const BASE_URL = 'https://my-community-hub.co.uk';

async function getStoreSeoData(businessId: string) {
  try {
    const { firestore } = initializeAdminApp();
    const docSnap = await firestore.collection('businesses').doc(businessId).get();
    if (!docSnap.exists) return null;
    const data = docSnap.data() || {};

    let communityName = data.primaryCommunityName || data.communityName || '';
    if (!communityName && data.primaryCommunityId) {
      const commSnap = await firestore.collection('communities').doc(data.primaryCommunityId).get();
      if (commSnap.exists) communityName = commSnap.data()?.name || '';
    }

    const productsSnap = await firestore
      .collection('businesses')
      .doc(businessId)
      .collection('products')
      .limit(20)
      .get();
    const products = productsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as any) }))
      .filter((p) => p.status !== 'draft' && p.isActive !== false);

    return {
      id: docSnap.id,
      name: data.businessName || data.name || 'Local Store',
      communityName: communityName || 'Local Community',
      shortDescription: data.shortDescription || '',
      image: data.bannerImage || data.logoImage || '',
      products,
    };
  } catch (err) {
    console.warn('Failed to load storefront SEO data:', err);
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ businessId: string }>;
}): Promise<Metadata> {
  const { businessId } = await params;
  const store = await getStoreSeoData(businessId);
  if (!store) {
    return {
      title: 'Local High Street Storefront | Community Hub',
      description: 'Browse local independent shops and support your community high street on Community Hub.',
    };
  }

  const title = `Shop ${store.name} in ${store.communityName} | Virtual High Street`;
  const description = `Browse ${store.products.length > 0 ? `${store.products.length}+ local products` : 'products'} from ${store.name} in ${store.communityName}. Support your local high street on Community Hub.`;
  const canonicalUrl = `${BASE_URL}/shopping/store/${store.id}`;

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
      images: store.image ? [{ url: store.image, alt: `${store.name} in ${store.communityName}` }] : undefined,
    },
  };
}

export default async function StorefrontLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const store = await getStoreSeoData(businessId);

  const jsonLd = store
    ? {
        '@context': 'https://schema.org',
        '@type': 'Store',
        name: store.name,
        url: `${BASE_URL}/shopping/store/${store.id}`,
        image: store.image || undefined,
        areaServed: { '@type': 'City', name: store.communityName },
        hasOfferCatalog:
          store.products.length > 0
            ? {
                '@type': 'OfferCatalog',
                name: `${store.name} Products`,
                itemListElement: store.products.slice(0, 12).map((p: any) => ({
                  '@type': 'Offer',
                  itemOffered: {
                    '@type': 'Product',
                    name: p.name || 'Local Product',
                    image: p.images?.[0]?.url || undefined,
                    offers:
                      typeof p.price === 'number'
                        ? {
                            '@type': 'Offer',
                            priceCurrency: 'GBP',
                            price: p.price.toFixed(2),
                            availability: 'https://schema.org/InStock',
                          }
                        : undefined,
                  },
                })),
              }
            : undefined,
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

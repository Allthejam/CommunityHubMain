
import type { Metadata } from 'next'
import './globals.css'
import { Toaster } from '@/components/ui/toaster'
import { FirebaseClientProvider } from '@/firebase'
import { CartProvider } from '@/contexts/cart-context'
import { GoogleAnalytics } from '@/components/google-analytics'
import { CookieConsentDialog } from '@/components/cookie-consent-dialog'
import { ServiceWorkerRegistrar } from '@/components/service-worker-registrar'
import { OfflineIndicatorBanner } from '@/components/offline-indicator-banner'
import { AppUpdateBanner } from '@/components/app-update-banner'
import { ChunkErrorHandler } from '@/components/chunk-error-handler'
import { ScheduledAnnouncementWatcher } from '@/components/scheduled-announcement-watcher'
import Script from 'next/script'

export const metadata: Metadata = {
  metadataBase: new URL('https://my-community-hub.co.uk'),
  title: {
    default: 'My Community Hub | UK Digital Town Square, Virtual High Street & Local Directory',
    template: '%s | My Community Hub',
  },
  description:
    'My Community Hub connects UK towns and villages in one trusted digital town square — 8:00 AM Daily Briefings, Virtual High Street shops, local events, and Civil Resilience with 100% free registration and 0% data harvesting.',
  keywords: [
    'My Community Hub',
    'My Community Hub app',
    'Community Hub UK',
    'local business directory',
    'community hub',
    'find local businesses',
    'independent shops',
    'local trades',
    'uk community directory',
    'digital town square UK',
  ],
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
  alternates: {
    canonical: 'https://my-community-hub.co.uk',
  },
  icons: {
    icon: [
      { url: 'https://i.postimg.cc/63VmdRcZ/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: 'https://i.postimg.cc/HnhWpVyt/HubLogo192x192.png', sizes: '192x192', type: 'image/png' }
    ],
    apple: [
        { url: 'https://i.postimg.cc/NF9qkbK1/HubLogoIOS180x180.png', sizes: '180x180' }
    ],
    other: [
      {
        rel: 'icon',
        url: 'https://i.postimg.cc/63VmdRcZ/favicon-32x32.png',
        sizes: '32x32'
      },
       {
        rel: 'icon',
        url: 'https://i.postimg.cc/HnhWpVyt/HubLogo192x192.png',
        sizes: '192x192'
      },
      {
        rel: 'icon',
        url: 'https://i.postimg.cc/ydfsPkvz/Hublogo512x512.png',
        sizes: '512x512'
      }
    ],
  },
  openGraph: {
    title: 'My Community Hub | UK Digital Town Square & Local Business Directory',
    description:
      'Connect with your town on My Community Hub — verified 8:00 AM Daily Briefings, Virtual High Street shops, local events, and Civil Resilience. 100% free registration, 0% data harvesting.',
    url: 'https://my-community-hub.co.uk',
    siteName: 'My Community Hub',
    images: [
      {
        url: 'https://my-community-hub.co.uk/images/about/hero.jpg',
        width: 1200,
        height: 675,
        alt: 'My Community Hub — UK Digital Town Square connecting local residents, High Street shops, and community councils',
      },
      {
        url: 'https://my-community-hub.co.uk/images/about/highstreet.jpg',
        width: 1000,
        height: 600,
        alt: 'My Community Hub Virtual High Street — independent local businesses & 0% commission shopping',
      },
      {
        url: 'https://my-community-hub.co.uk/images/about/geofencing.jpg',
        width: 1000,
        height: 600,
        alt: 'My Community Hub Interactive UK Town Geofencing Map & Live GPS Locate Me',
      },
      {
        url: 'https://i.postimg.cc/ydfsPkvz/Hublogo512x512.png',
        width: 512,
        height: 512,
        alt: 'My Community Hub Official Emblem',
      },
    ],
    locale: 'en_GB',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'My Community Hub | UK Digital Town Square & Local Business Directory',
    description:
      'Connect with your town on My Community Hub — 100% free registration, 0% data harvesting, and an uncapped 70% local community revenue share.',
    images: ['https://my-community-hub.co.uk/images/about/hero.jpg'],
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=PT+Sans:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-body antialiased">
        <FirebaseClientProvider>
          <ServiceWorkerRegistrar />
          <OfflineIndicatorBanner />
          <AppUpdateBanner />
          <ChunkErrorHandler />
          <ScheduledAnnouncementWatcher />
          <GoogleAnalytics />
          <CartProvider>
            {children}
            <CookieConsentDialog />
          </CartProvider>
          <Toaster />
        </FirebaseClientProvider>
        {/* Pinterest Tag */}
        <Script id="pinterest-tag" strategy="afterInteractive">
          {`
            !function(e){if(!window.pintrk){window.pintrk=function(){window.pintrk.queue.push(Array.prototype.slice.call(arguments))};var n=window.pintrk;n.queue=[],n.version="3.0";var t=document.createElement("script");t.async=!0,t.src=e;var r=document.getElementsByTagName("script")[0];r.parentNode.insertBefore(t,r)}}("https://s.pinimg.com/ct/core.js");
            pintrk('load', '2612925086164', {em: '<user_email_address>'});
            pintrk('page');
          `}
        </Script>
        <noscript
          dangerouslySetInnerHTML={{
            __html: `<img height="1" width="1" style="display:none;" alt=""
              src="https://ct.pinterest.com/v3/?event=init&tid=2612925086164&pd[em]=<hashed_email_address>&noscript=1" />`,
          }}
        />
        {/* end Pinterest Tag */}
      </body>
    </html>
  )
}

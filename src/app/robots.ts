import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/login',
          '/signup',
          '/signup/',
          '/showcase',
          '/showcase/',
          '/demo',
          '/demo/',
          '/businesses/',
          '/shopping/store/',
          '/enterprise-partners',
          '/national-advertisers',
          '/public-directory',
          '/public-directory/',
          '/directory/advertise',
          '/pricing',
          '/about',
          '/contact',
          '/terms',
          '/privacy',
        ],
        disallow: [
          '/admin/',
          '/leader/',
          '/business/',
          '/enterprise/',
          '/chat/',
          '/api/',
          '/settings/',
          '/feed',
          '/feed/',
        ],
      },
    ],
    sitemap: 'https://my-community-hub.co.uk/sitemap.xml',
  };
}


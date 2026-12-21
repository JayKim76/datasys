import type { MetadataRoute } from 'next';

const SITE_URL = 'https://www.datasys.co.kr';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // /admin is served per locale (/ko/admin, /en/admin), so block both forms.
        disallow: ['/admin', '/*/admin', '/api/'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}

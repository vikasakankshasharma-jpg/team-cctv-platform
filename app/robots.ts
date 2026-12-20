import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin/',
        '/sys-admin/',
        '/installer/',
        '/salesperson/',
        '/sales/',
        '/partner/',
        '/delivery/',
        '/operations/',
        '/customer/',
        '/reports/',
        '/d/',
        '/api/',
        '/quote/',
      ],
    },
    sitemap: 'https://cctvquotation.com/sitemap.xml',
  };
}

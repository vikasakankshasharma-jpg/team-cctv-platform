import { MetadataRoute } from 'next';
import { cityDatabase } from '@/lib/city-data';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://cctvquotation.com";
  const now = new Date();
  const priorityCities = new Set(['jaipur', 'jodhpur', 'kota', 'ajmer', 'delhi', 'gurugram', 'noida']);
  const cityEntries: MetadataRoute.Sitemap = Object.keys(cityDatabase).flatMap((slug) => {
    const p = priorityCities.has(slug) ? 0.85 : 0.7;
    return [
      { url: `${baseUrl}/${slug}`, lastModified: now, changeFrequency: 'weekly', priority: p },
      { url: `${baseUrl}/cctv-quotation-in-${slug}`, lastModified: now, changeFrequency: 'weekly', priority: p },
    ];
  });

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${baseUrl}/wizard`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/build`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/pro-builder`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/book-survey`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/refer-and-earn`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/for-installers`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    ...cityEntries,
    {
      url: `${baseUrl}/cp-plus-cctv-installation-in-jaipur`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/hikvision-cctv-installation-in-jaipur`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/cp-plus-cctv-quotation-in-jaipur`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/hikvision-cctv-quotation-in-jaipur`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/privacy-policy`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/terms-of-service`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/refund-policy`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/login`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.5,
    },
    // We intentionally exclude /admin, /installer, /salesperson, and /quote/[id] 
    // as they are private or dynamic routes not meant for public indexing.
  ];
}

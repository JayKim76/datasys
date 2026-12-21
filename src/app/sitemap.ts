import type { MetadataRoute } from 'next';
import { i18n } from '@/i18n-config';
import techData from '@/data/tech.json';

const SITE_URL = 'https://www.datasys.co.kr';

const STATIC_PATHS: { path: string; changeFrequency: 'weekly' | 'daily'; priority: number }[] = [
  { path: '', changeFrequency: 'weekly', priority: 1.0 },
  { path: '/solutions', changeFrequency: 'weekly', priority: 0.8 },
  { path: '/news', changeFrequency: 'daily', priority: 0.8 },
  { path: '/tech', changeFrequency: 'daily', priority: 0.8 },
];

interface TechEntry {
  slug: string;
  date?: string;
}

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];
  const now = new Date();
  const techByLocale = techData as Record<string, TechEntry[]>;

  for (const locale of i18n.locales) {
    for (const item of STATIC_PATHS) {
      entries.push({
        url: `${SITE_URL}/${locale}${item.path}`,
        lastModified: now,
        changeFrequency: item.changeFrequency,
        priority: item.priority,
      });
    }

    const resources = Array.isArray(techByLocale[locale]) ? techByLocale[locale] : [];
    for (const resource of resources) {
      if (!resource.slug) continue;
      const lastModified = resource.date ? new Date(resource.date) : now;
      entries.push({
        url: `${SITE_URL}/${locale}/tech/${resource.slug}`,
        lastModified: Number.isNaN(lastModified.getTime()) ? now : lastModified,
        changeFrequency: 'monthly',
        priority: 0.6,
      });
    }
  }

  return entries;
}

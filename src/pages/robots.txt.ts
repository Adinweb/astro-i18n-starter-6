import type { APIRoute } from 'astro';
import { absoluteUrl, siteConfig } from '@/libs/config/app';
import { buildRobotsTxt, isStagingNoindex } from '@/libs/content/seo';

export const GET: APIRoute = async () => {
  const stagingNoindex = isStagingNoindex(siteConfig.robotsPolicy);
  const text = buildRobotsTxt({
    sitemapUrl: absoluteUrl('/sitemap.xml'),
    stagingNoindex,
  });

  return new Response(text, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': stagingNoindex ? 'no-store' : 'public, max-age=3600',
    },
  });
};


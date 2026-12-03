import type { APIRoute } from 'astro';
import { getIconSpriteSvg } from '@/libs/ui/icon-sprite';

export const GET: APIRoute = async () => {
  const { svg } = getIconSpriteSvg();
  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=2592000, immutable',
    },
  });
};

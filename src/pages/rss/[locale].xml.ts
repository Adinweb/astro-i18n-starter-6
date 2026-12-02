import type { APIRoute, GetStaticPaths } from 'astro';
import { DEFAULT_LOCALE, type Locale } from '@/i18n/locales';
import { buildLocaleAtomFeed } from '@/libs/content/feed';
import { getLiveLocales, isBlogFeedEnabled } from '@/libs/content/service';

export const getStaticPaths: GetStaticPaths = async () => {
  if (!isBlogFeedEnabled()) return [];
  const liveLocales = await getLiveLocales();
  return liveLocales
    .filter((locale) => (locale as string) !== (DEFAULT_LOCALE as string))
    .map((locale) => ({
      params: { locale },
      props: { locale },
    }));
};

export const GET: APIRoute = ({ props }) => buildLocaleAtomFeed(props.locale as Locale);

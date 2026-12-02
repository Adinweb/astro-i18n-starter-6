import type { APIRoute, GetStaticPaths } from 'astro';
import { DEFAULT_LOCALE, type Locale } from '@/i18n/locales';
import { buildCollectionAtomFeed } from '@/libs/content/feed';
import { getFeedContentTypes, getLiveLocales } from '@/libs/content/service';
import type { ContentTypeKey } from '@/libs/content/types';

export const getStaticPaths: GetStaticPaths = async () => {
  const feedTypes = getFeedContentTypes().filter((type) => type.key !== 'blog');
  if (feedTypes.length === 0) return [];
  const nonDefaultLive = (await getLiveLocales()).filter(
    (locale) => (locale as string) !== (DEFAULT_LOCALE as string)
  );
  return feedTypes.flatMap((type) =>
    nonDefaultLive.map((locale) => ({
      params: { type: type.base, locale },
      props: { contentType: type.key, locale },
    }))
  );
};

export const GET: APIRoute = ({ props }) =>
  buildCollectionAtomFeed(props.contentType as ContentTypeKey, props.locale as Locale);

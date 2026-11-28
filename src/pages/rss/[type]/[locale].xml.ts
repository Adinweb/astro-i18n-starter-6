import type { APIRoute, GetStaticPaths } from 'astro';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/i18n/locales';
import { buildCollectionAtomFeed } from '@/libs/content/feed';
import { getFeedContentTypes } from '@/libs/content/service';
import type { ContentTypeKey } from '@/libs/content/types';

export const getStaticPaths: GetStaticPaths = () =>
  getFeedContentTypes()
    .filter((type) => type.key !== 'blog')
    .flatMap((type) =>
      LOCALES.filter((locale) => locale !== DEFAULT_LOCALE).map((locale) => ({
        params: { type: type.base, locale },
        props: { contentType: type.key, locale },
      }))
    );

export const GET: APIRoute = ({ props }) =>
  buildCollectionAtomFeed(props.contentType as ContentTypeKey, props.locale as Locale);

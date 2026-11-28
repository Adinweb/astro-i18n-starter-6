import type { APIRoute, GetStaticPaths } from 'astro';
import { DEFAULT_LOCALE } from '@/i18n/locales';
import { buildCollectionAtomFeed } from '@/libs/content/feed';
import { getFeedContentTypes } from '@/libs/content/service';
import type { ContentTypeKey } from '@/libs/content/types';

export const getStaticPaths: GetStaticPaths = () =>
  getFeedContentTypes()
    .filter((type) => type.key !== 'blog')
    .map((type) => ({
      params: { type: type.base },
      props: { contentType: type.key },
    }));

export const GET: APIRoute = ({ props }) =>
  buildCollectionAtomFeed(props.contentType as ContentTypeKey, DEFAULT_LOCALE);

// @ts-check
/**
 * Pure content-type constants and default field value builders shared across
 * runtime schemas (`src/content.config.ts`, `src/libs/content/*`) and Node CLIs
 * (`scripts/*`, `studio-api.mjs`).
 */

/**
 * Built-in route segments reserved by the router, static endpoints, and build assets.
 */
export const CORE_RESERVED_ROUTE_BASES = /** @type {const} */ ([
  'page',
  'pagefind',
  '_astro',
  'api',
  'rss',
  'og',
  'sitemap',
  'robots',
  'icons',
  'site.webmanifest',
  'llms.txt',
]);

/**
 * Base frontmatter keys owned by `baseCollectionSchema`.
 */
export const BASE_FRONTMATTER_KEYS = /** @type {const} */ ([
  'title',
  'slug',
  'description',
  'image',
  'hero',
  'heroBackground',
  'heroBackdrop',
  'heroSurface',
  'heroOverlay',
  'author',
  'publishedAt',
  'updatedAt',
  'categories',
  'tags',
  'draft',
  'noindex',
  'template',
]);

/**
 * Additional frontmatter keys built into the core `projects` schema.
 */
export const PROJECT_ONLY_FRONTMATTER_KEYS = /** @type {const} */ ([
  'client',
  'year',
  'link',
  'stack',
]);

/**
 * Returns a valid default frontmatter value for a configured custom collection field.
 *
 * @param {{ name?: string; type?: string; default?: unknown; required?: boolean; min?: number; options?: unknown[] }} field
 * @returns {unknown}
 */
export function defaultFrontmatterValue(field) {
  if (field.default !== undefined) return field.default;
  if (!field.required) return undefined;
  switch (field.type) {
    case 'boolean':
      return false;
    case 'number':
      return field.min ?? 0;
    case 'enum':
      return Array.isArray(field.options) && field.options.length > 0 ? field.options[0] : 'default';
    case 'string[]':
    case 'taxonomy[]':
      return [];
    case 'date':
      return new Date().toISOString().slice(0, 10);
    case 'url':
      return 'https://example.com';
    case 'image':
      return undefined;
    default:
      return `[TODO: ${field.name}]`;
  }
}

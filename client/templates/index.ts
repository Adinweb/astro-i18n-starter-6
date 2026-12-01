import type { AstroComponentFactory } from 'astro/runtime/server/index.js';

/**
 * Client-owned Astro page templates (`client/templates/`).
 *
 * - `"default"`: replaces the built-in page template for all standard pages when
 *   `template` is omitted in page frontmatter.
 * - `"home"`: overrides the built-in starter homepage template.
 * - `"<name>"`: matched by `template: "<name>"` in page frontmatter.
 */
export const CLIENT_PAGE_TEMPLATES: Record<string, AstroComponentFactory> = {};

/**
 * Client-owned Astro templates for content collections (`blog`, `projects`, or
 * any custom collection in `content.types`).
 *
 * Resolution order:
 * - Entry views: `entry.data.template` -> `"<collection>:entry"` -> `"<collection>"`
 * - Index views: `"<collection>:index"`
 */
export const CLIENT_COLLECTION_TEMPLATES: Record<string, AstroComponentFactory> = {};

/**
 * Client-owned site chrome overrides rendered by `BaseLayout.astro`.
 *
 * - `header`: replaces the default inner header bar inside `<header data-site-header>`.
 * - `mobileDrawer`: replaces the default `<aside data-mobile-panel>` drawer panel inside `#mobile-nav-menu`.
 * - `footer`: replaces the default `<footer>` landmark.
 */
export interface ClientLayoutTemplates {
  header?: AstroComponentFactory;
  mobileDrawer?: AstroComponentFactory;
  footer?: AstroComponentFactory;
}

export const CLIENT_LAYOUT_TEMPLATES: ClientLayoutTemplates = {};

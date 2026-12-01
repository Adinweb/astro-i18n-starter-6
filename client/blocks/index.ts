import type { AstroComponentFactory } from 'astro/runtime/server/index.js';

/**
 * Client-owned custom or overridden section blocks (`client/blocks/`).
 *
 * Register Astro components here to make them usable inside `<SectionComposer />`,
 * page frontmatter `sections: [{ block, props }]`, `ui.homeSections`, and `site:apply`.
 * Using a built-in block name (such as `"LandingHeroSplit"` or `"CtaBanner"`) overrides
 * that block cleanly without modifying `src/components/blocks/`.
 */
export const CLIENT_BLOCKS: Record<string, AstroComponentFactory> = {};

/**
 * Client block names that act as primary hero sections and automatically
 * manage single-`<h1>` assignment (`headingTag: 'h1' | 'h2'`).
 */
export const CLIENT_HERO_BLOCKS: readonly string[] = [];

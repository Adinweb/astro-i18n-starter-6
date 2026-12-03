/**
 * Client-owned icon extensions.
 *
 * Register custom icon names in `CLIENT_ICONS` (automatically included in the
 * `/icons.svg` SVG sprite when they match `@tabler/icons-astro` icon slugs).
 * Optionally export `CLIENT_ICON_TABLER_MAP` to alias custom names to Tabler
 * icon slugs, or map custom non-Tabler components inside `client/ClientIcons.astro`.
 */
export const CLIENT_ICONS = [] as const;

export type ClientIconName = (typeof CLIENT_ICONS)[number];

/** Custom client icons that should mirror (`rtl:rotate-180`) in RTL layouts. */
export const CLIENT_DIRECTIONAL_ICONS = [] as const;

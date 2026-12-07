/// <reference types="astro/client" />

declare module 'virtual:brand-fonts' {}

declare module 'virtual:brand-font-loaders' {
  export const typographyFontLoaders: Record<string, () => Promise<unknown>>;
}

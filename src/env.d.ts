/// <reference types="astro/client" />

declare module 'virtual:brand-fonts' {}

declare module 'virtual:brand-font-loaders' {
  export const latinFontLoaders: Record<string, () => Promise<unknown>>;
  export const rtlFontLoaders: Record<string, () => Promise<unknown>>;
}

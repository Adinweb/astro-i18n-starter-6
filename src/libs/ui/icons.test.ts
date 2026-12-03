import { describe, it, expect } from 'vitest';
import {
  CORE_ICON_TABLER_MAP,
  FALLBACK_ICON,
  SITE_ICONS,
  isDirectionalIcon,
  isFilledTablerIcon,
  isIconName,
  resolveCoreTablerIconName,
  resolveIconName,
  type IconName,
} from './icons';
import {
  buildIconSprite,
  getIconSpriteHref,
  getIconSpriteSvg,
  hasTablerIconInSprite,
} from './icon-sprite';
import { PAGE_ITEMS, getContentTypeIcon } from '@/libs/config/navigation';

describe('src/libs/ui/icons.ts', () => {
  describe('SITE_ICONS', () => {
    it('is a unique, kebab-case list with a fallback entry', () => {
      expect(new Set(SITE_ICONS).size).toBe(SITE_ICONS.length);
      for (const name of SITE_ICONS) expect(name).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(SITE_ICONS).toContain(FALLBACK_ICON);
    });
  });

  describe('isIconName() / resolveIconName()', () => {
    it('accepts registered names and rejects anything else', () => {
      expect(isIconName('home')).toBe(true);
      expect(isIconName('sparkles')).toBe(true);
      expect(isIconName('rocket-ship')).toBe(false);
      expect(isIconName(undefined)).toBe(false);
    });

    it('falls back instead of returning undefined', () => {
      expect(resolveIconName('rocket-ship')).toBe(FALLBACK_ICON);
      expect(resolveIconName(undefined)).toBe(FALLBACK_ICON);
      expect(resolveIconName('mail')).toBe('mail');
    });

    it('resolves semantic core icon names to Tabler sprite slugs', () => {
      expect(resolveCoreTablerIconName('globe')).toBe('world');
      expect(resolveCoreTablerIconName('close')).toBe('x');
      expect(resolveCoreTablerIconName('menu')).toBe('menu-2');
      expect(resolveCoreTablerIconName('unknown-icon')).toBe('file');
      expect(isFilledTablerIcon('star-filled')).toBe(true);
      expect(isFilledTablerIcon('star')).toBe(false);
    });
  });

  describe('SVG sprite generation & light/dark theme compatibility', () => {
    it('emits a symbol for every core icon using theme-safe currentColor attributes', () => {
      const sprite = buildIconSprite();
      expect(sprite.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
      expect(sprite.version).toMatch(/^[a-f0-9]{8}$/);

      for (const tablerSlug of Object.values(CORE_ICON_TABLER_MAP)) {
        expect(
          sprite.symbolIds.has(tablerSlug),
          `missing sprite symbol for ${tablerSlug}`
        ).toBe(true);
        expect(sprite.svg).toContain(`id="tabler-${tablerSlug}"`);
      }

      // Theme toggle icons & filled icons are properly configured
      expect(sprite.svg).toContain(
        '<symbol id="tabler-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
      );
      expect(sprite.svg).toContain(
        '<symbol id="tabler-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
      );
      expect(sprite.svg).toContain(
        '<symbol id="tabler-star-filled" viewBox="0 0 24 24" fill="currentColor" stroke="none">'
      );

      // No hardcoded hex or black/white fills/strokes inside symbols so light & dark CSS themes apply cleanly
      expect(sprite.svg).not.toMatch(/\b(?:stroke|fill)=["'](?:#|black|white)/i);

      expect(hasTablerIconInSprite('sun')).toBe(true);
      expect(hasTablerIconInSprite('moon')).toBe(true);
      expect(getIconSpriteHref('sun')).toBe(`/icons.svg?v=${getIconSpriteSvg().version}#tabler-sun`);
    });
  });

  describe('isDirectionalIcon()', () => {
    it('recognises the icons that mirror in RTL', () => {
      expect(isDirectionalIcon('arrow-right')).toBe(true);
      expect(isDirectionalIcon('chevron-left')).toBe(true);
      expect(isDirectionalIcon('chevron-right')).toBe(true);
    });

    it('treats the rest and a missing icon as non-directional', () => {
      expect(isDirectionalIcon('mail')).toBe(false);
      expect(isDirectionalIcon('chevron-down')).toBe(false);
      expect(isDirectionalIcon(undefined)).toBe(false);
    });
  });

  describe('navigation coverage', () => {
    // The drawer renders one icon per row, so a name that navigation emits but
    // the registry does not know would silently become the fallback glyph.
    it('registers every page-group icon', () => {
      for (const item of PAGE_ITEMS) {
        expect(isIconName(item.icon), `missing icon: ${item.icon}`).toBe(true);
      }
    });

    it('registers the content-type icons, including the fallback path', () => {
      expect(isIconName(getContentTypeIcon('blog'))).toBe(true);
      expect(isIconName(getContentTypeIcon('projects'))).toBe(true);
      expect(isIconName(getContentTypeIcon('services'))).toBe(true);
    });
  });

  describe('type surface', () => {
    it('keeps the union usable for literal assignments', () => {
      const name: IconName = 'layers';
      expect(SITE_ICONS).toContain(name);
    });
  });
});

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERO_SECTION_NAMES, SECTION_BLOCK_NAMES } from './sections';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../..');

const HERO_SECTIONS = [
  'LandingHeroSplit',
  'HeroCenteredEditorial',
  'HeroDashboardShowcase',
  'HeroCommandCli',
  'HeroInteractivePrompt',
  'HeroProofMarquee',
  'HeroFloatingOrbSplit',
  'HomeHero',
] as const;

const COMPOSABLE_SECTIONS = [
  'LandingHeroSplit',
  'HeroCenteredEditorial',
  'HeroDashboardShowcase',
  'HeroCommandCli',
  'HeroInteractivePrompt',
  'HeroProofMarquee',
  'HeroFloatingOrbSplit',
  'HomeHero',
  'BentoCapabilities',
  'BentoGrid',
  'ProofStatsRow',
  'FaqAccordion',
  'CtaBanner',
  'PricingSection',
  'TestimonialGrid',
  'TestimonialMarquee',
  'TeamSection',
  'PartnerLogos',
  'NewsletterBanner',
  'PromoBanner',
  'AboutSplitSection',
  'ProcessSteps',
  'FeatureTabsSection',
  'SwipeableTabs',
  'ComparisonTable',
  'FeatureCardGrid',
  'ImageGallerySection',
  'LatestPostsSection',
  'LatestPostsCarousel',
  'ContactSplitSection',
  'CarouselSection',
  'ProductShowcaseGrid',
  'AuthFormCard',
  'ParallaxSection',
] as const;

const LOCALIZED_UI_PRIMITIVES = [
  'UiBadge',
  'UiAlert',
  'AvatarGroup',
  'Breadcrumbs',
  'HeroPreviewNav',
  'HeroParallaxLayer',
  'HeroShowcaseCard',
  'UiPagination',
  'UiModal',
  'UiTooltip',
  'UiProgress',
  'UiSwitch',
  'UiCheckbox',
  'UiInput',
  'UiDropdown',
  'SocialLinks',
  'Accordion',
  'AnnouncementPill',
  'ChipGroup',
  'CodeBlock',
  'Divider',
  'RatingStars',
  'Skeleton',
  'StatTile',
  'TopBanner',
] as const;

const PURE_UI_PRIMITIVES = [
  'BackdropLayer',
  'Button',
  'Card',
  'FormFallbackCard',
  'FormFeedbackBox',
  'HeroHeadline',
  'Icon',
  'IconBox',
  'IconButton',
  'Kbd',
  'PartnerStrip',
  'ResponsiveImage',
  'SectionHeader',
] as const;

const UI_PRIMITIVES = [...LOCALIZED_UI_PRIMITIVES, ...PURE_UI_PRIMITIVES] as const;

const ALL_REUSABLE_ENTRIES = [
  ...COMPOSABLE_SECTIONS.map((name) => ({
    name,
    relPath: `src/components/blocks/${name}.astro`,
    requiresLocale: true,
  })),
  ...LOCALIZED_UI_PRIMITIVES.map((name) => ({
    name,
    relPath: `src/components/ui/${name}.astro`,
    requiresLocale: true,
  })),
  ...PURE_UI_PRIMITIVES.map((name) => ({
    name,
    relPath: `src/components/ui/${name}.astro`,
    requiresLocale: false,
  })),
] as const;

const FORBIDDEN_PHYSICAL_CLASS =
  /^(?:-?m[lr]-|p[lr]-|-?(?:left|right)-|text-(?:left|right)$|border-[lr](?:$|-)|rounded-(?:[tb])?[lr](?:$|-))/;

describe('PrebuiltUI-Adapted Reusable Corporate & Landing Blocks', () => {
  it('all reusable blocks/primitives exist and use RTL logical properties without raw <svg> blobs or hex colors', () => {
    for (const { name, relPath, requiresLocale } of ALL_REUSABLE_ENTRIES) {
      const filePath = path.join(rootDir, relPath);
      expect(fs.existsSync(filePath), `Missing component: ${relPath}`).toBe(true);

      const source = fs.readFileSync(filePath, 'utf-8');
      if (name === 'Icon') {
        expect(source).toMatch(/<use\s+href=/);
        expect(source).not.toMatch(/<(?:path|circle|rect|polygon|polyline|line|ellipse)\b/i);
      } else {
        expect(source).not.toMatch(/<svg[\s>]/i);
      }
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source).not.toMatch(/data-trig-direction\s*=\s*["'](?:left|right)["']/);

      const markup = source.split(/^---$/m).slice(2).join('---');
      const quotedStrings = [...markup.matchAll(/["']([^"'\n]+)["']/g)].map((m) => m[1]);
      for (const str of quotedStrings) {
        for (const token of str.split(/\s+/).filter(Boolean)) {
          const utility = token.replace(/^(?:[a-z0-9-[\]=]+:)+/, '');
          expect(
            FORBIDDEN_PHYSICAL_CLASS.test(utility),
            `Physical class "${token}" found in ${name}.astro`
          ).toBe(false);
        }
      }

      if (requiresLocale) {
        expect(source).toContain('resolveComponentLocale');
      }
    }
  });

  it('hero blocks use zero-delay CSS motion and non-hero sections declare data-trig reveals', () => {
    for (const block of COMPOSABLE_SECTIONS) {
      const source = fs.readFileSync(
        path.join(rootDir, `src/components/blocks/${block}.astro`),
        'utf-8'
      );
      if ((HERO_SECTIONS as readonly string[]).includes(block)) {
        expect(source, `${block} must not block above-the-fold LCP with data-trig`).not.toContain(
          'data-trig'
        );
        expect(source, `${block} should use pure CSS hero-enter motion`).toContain('hero-enter');
      } else {
        expect(source).toContain('data-trig');
      }
    }
  });

  it('all non-hero section blocks wrap via PageSection and never emit competing <h1> tags', () => {
    for (const block of COMPOSABLE_SECTIONS) {
      if ((HERO_SECTIONS as readonly string[]).includes(block)) continue;
      const source = fs.readFileSync(
        path.join(rootDir, `src/components/blocks/${block}.astro`),
        'utf-8'
      );
      expect(source).toContain('PageSection');
      expect(source).not.toMatch(/<h1[\s>]/i);
    }
  });

  it('all 38 UI primitives cover every file in src/components/ui/ and never emit hardcoded <h1> tags', () => {
    const uiFilesOnDisk = fs
      .readdirSync(path.join(rootDir, 'src/components/ui'))
      .filter((f) => f.endsWith('.astro'))
      .map((f) => f.replace(/\.astro$/, ''))
      .sort();
    expect([...UI_PRIMITIVES].sort()).toEqual(uiFilesOnDisk);

    for (const primitive of UI_PRIMITIVES) {
      const source = fs.readFileSync(
        path.join(rootDir, `src/components/ui/${primitive}.astro`),
        'utf-8'
      );
      expect(source).not.toMatch(/<h1[\s>]/i);
    }
  });

  it('hero sections support <h1> and configurable headingTag for nested showcase previews', () => {
    for (const heroName of HERO_SECTIONS) {
      const hero = fs.readFileSync(
        path.join(rootDir, `src/components/blocks/${heroName}.astro`),
        'utf-8'
      );
      expect(hero).toMatch(/<h1[\s>]|<HeroHeadline[\s>]/);
      expect(hero).toContain("headingTag = 'h1'");
    }
  });

  it('SectionComposer supports all 34 section blocks and obeys RTL/SVG/hex rules', () => {
    expect([...HERO_SECTION_NAMES]).toEqual([...HERO_SECTIONS]);
    expect([...SECTION_BLOCK_NAMES].sort()).toEqual([...COMPOSABLE_SECTIONS].sort());

    const composerSource = fs.readFileSync(
      path.join(rootDir, 'src/components/core/SectionComposer.astro'),
      'utf-8'
    );
    expect(composerSource).not.toMatch(/<svg[\s>]/i);
    expect(composerSource).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    for (const block of COMPOSABLE_SECTIONS) {
      expect(composerSource, `SectionComposer missing ${block}`).toContain(block);
    }
  });

  it('chrome components obey RTL logical properties, zero raw <svg>, zero hex, and single-<h1> hygiene', () => {
    for (const chromeName of ['DefaultHeader', 'DefaultMobileDrawer', 'DefaultFooter']) {
      const source = fs.readFileSync(
        path.join(rootDir, `src/components/chrome/${chromeName}.astro`),
        'utf-8'
      );
      expect(source).not.toMatch(/<svg[\s>]/i);
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source).not.toMatch(/<h1[\s>]/i);
      const markup = source.split(/^---$/m).slice(2).join('---');
      const quotedStrings = [...markup.matchAll(/["']([^"'\n]+)["']/g)].map((m) => m[1]);
      for (const str of quotedStrings) {
        for (const token of str.split(/\s+/).filter(Boolean)) {
          const utility = token.replace(/^(?:[a-z0-9-[\]=]+:)+/, '');
          expect(
            FORBIDDEN_PHYSICAL_CLASS.test(utility),
            `Physical class "${token}" found in ${chromeName}.astro`
          ).toBe(false);
        }
      }
    }
  });
});

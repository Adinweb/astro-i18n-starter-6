import { z } from 'astro/zod';
import * as clientBlocksModule from '@client/blocks/index';

/**
 * Single source of truth for built-in composable section block names supported by
 * `<SectionComposer />`, `pages` frontmatter (`sections`), and `ui.homeSections`.
 */
export const HERO_SECTION_NAMES = [
  'LandingHeroSplit',
  'HeroCenteredEditorial',
  'HeroDashboardShowcase',
  'HeroCommandCli',
  'HeroInteractivePrompt',
  'HeroProofMarquee',
  'HeroFloatingOrbSplit',
] as const;

const STRUCTURAL_SECTION_NAMES = [
  'BentoCapabilities',
  'ProofStatsRow',
  'FaqAccordion',
  'CtaBanner',
  'PricingSection',
  'TestimonialGrid',
  'TeamSection',
  'PartnerLogos',
  'NewsletterBanner',
  'PromoBanner',
  'AboutSplitSection',
  'ProcessSteps',
  'FeatureTabsSection',
  'ComparisonTable',
  'FeatureCardGrid',
  'ImageGallerySection',
  'LatestPostsSection',
  'ContactSplitSection',
  'CarouselSection',
  'ProductShowcaseGrid',
  'AuthFormCard',
  'ParallaxSection',
] as const;

export const SECTION_BLOCK_NAMES = [
  ...HERO_SECTION_NAMES,
  ...STRUCTURAL_SECTION_NAMES,
] as const;

export type SectionBlockName = (typeof SECTION_BLOCK_NAMES)[number];

const BUILTIN_SECTION_BLOCK_SET = new Set<string>(SECTION_BLOCK_NAMES);
const REGISTERED_CLIENT_BLOCKS =
  (clientBlocksModule as { CLIENT_BLOCKS?: Record<string, unknown> }).CLIENT_BLOCKS ?? {};

export const pageSectionItemSchema = z.object({
  block: z
    .string()
    .min(1)
    .refine(
      (value) =>
        BUILTIN_SECTION_BLOCK_SET.has(value) ||
        Object.prototype.hasOwnProperty.call(REGISTERED_CLIENT_BLOCKS, value),
      {
        message: 'Unknown section block name (not a built-in block or registered in client/blocks/index.ts).',
      }
    ),
  props: z.record(z.string(), z.unknown()).optional().default({}),
});

export type PageSectionConfig = z.infer<typeof pageSectionItemSchema>;

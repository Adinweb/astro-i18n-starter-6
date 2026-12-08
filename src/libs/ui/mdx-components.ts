import {
  createComponent,
  renderComponent,
  renderTemplate,
} from 'astro/runtime/server/index.js';
import { isLocale, type Locale } from '@/i18n/locales';
import { localizeHref } from '@/i18n/paths';
import { resolveAssetImage } from '@/libs/content/assets';
import { HERO_SECTION_NAMES, SECTION_BLOCK_NAMES } from '@/libs/ui/sections';
import { SECTION_IMAGE_PROP_KEYS } from '../../../scripts/lib/image-reference.mjs';
import * as clientBlocksModule from '@client/blocks/index';

// Built-in section & hero blocks (34)
import LandingHeroSplit from '@/components/blocks/LandingHeroSplit.astro';
import HeroCenteredEditorial from '@/components/blocks/HeroCenteredEditorial.astro';
import HeroDashboardShowcase from '@/components/blocks/HeroDashboardShowcase.astro';
import HeroCommandCli from '@/components/blocks/HeroCommandCli.astro';
import HeroInteractivePrompt from '@/components/blocks/HeroInteractivePrompt.astro';
import HeroProofMarquee from '@/components/blocks/HeroProofMarquee.astro';
import HeroFloatingOrbSplit from '@/components/blocks/HeroFloatingOrbSplit.astro';
import HomeHero from '@/components/blocks/HomeHero.astro';
import BentoCapabilities from '@/components/blocks/BentoCapabilities.astro';
import BentoGrid from '@/components/blocks/BentoGrid.astro';
import ProofStatsRow from '@/components/blocks/ProofStatsRow.astro';
import FaqAccordion from '@/components/blocks/FaqAccordion.astro';
import CtaBanner from '@/components/blocks/CtaBanner.astro';
import PricingSection from '@/components/blocks/PricingSection.astro';
import TestimonialGrid from '@/components/blocks/TestimonialGrid.astro';
import TestimonialMarquee from '@/components/blocks/TestimonialMarquee.astro';
import TeamSection from '@/components/blocks/TeamSection.astro';
import PartnerLogos from '@/components/blocks/PartnerLogos.astro';
import NewsletterBanner from '@/components/blocks/NewsletterBanner.astro';
import PromoBanner from '@/components/blocks/PromoBanner.astro';
import AboutSplitSection from '@/components/blocks/AboutSplitSection.astro';
import ProcessSteps from '@/components/blocks/ProcessSteps.astro';
import FeatureTabsSection from '@/components/blocks/FeatureTabsSection.astro';
import SwipeableTabs from '@/components/blocks/SwipeableTabs.astro';
import ComparisonTable from '@/components/blocks/ComparisonTable.astro';
import FeatureCardGrid from '@/components/blocks/FeatureCardGrid.astro';
import ImageGallerySection from '@/components/blocks/ImageGallerySection.astro';
import LatestPostsSection from '@/components/blocks/LatestPostsSection.astro';
import LatestPostsCarousel from '@/components/blocks/LatestPostsCarousel.astro';
import ContactSplitSection from '@/components/blocks/ContactSplitSection.astro';
import CarouselSection from '@/components/blocks/CarouselSection.astro';
import ProductShowcaseGrid from '@/components/blocks/ProductShowcaseGrid.astro';
import AuthFormCard from '@/components/blocks/AuthFormCard.astro';
import ParallaxSection from '@/components/blocks/ParallaxSection.astro';

// Core MDX layout & interactive helpers
import BlogPostHeroContent from '@/components/core/BlogPostHeroContent.astro';
import CollectionBrowser from '@/components/core/CollectionBrowser.astro';
import ComponentDoc from '@/components/core/ComponentDoc.astro';
import ContactForm from '@/components/core/ContactForm.astro';
import HeroCopy from '@/components/core/HeroCopy.astro';
import PageHeader from '@/components/core/PageHeader.astro';
import PageHero from '@/components/core/PageHero.astro';
import PageSection from '@/components/core/PageSection.astro';
import PostCard from '@/components/core/PostCard.astro';

// UI primitives usable in MDX
import Accordion from '@/components/ui/Accordion.astro';
import AnnouncementPill from '@/components/ui/AnnouncementPill.astro';
import AvatarGroup from '@/components/ui/AvatarGroup.astro';
import BackdropLayer from '@/components/ui/BackdropLayer.astro';
import Breadcrumbs from '@/components/ui/Breadcrumbs.astro';
import Button from '@/components/ui/Button.astro';
import Card from '@/components/ui/Card.astro';
import ChipGroup from '@/components/ui/ChipGroup.astro';
import CodeBlock from '@/components/ui/CodeBlock.astro';
import Divider from '@/components/ui/Divider.astro';
import HeroHeadline from '@/components/ui/HeroHeadline.astro';
import Icon from '@/components/ui/Icon.astro';
import IconBox from '@/components/ui/IconBox.astro';
import IconButton from '@/components/ui/IconButton.astro';
import Kbd from '@/components/ui/Kbd.astro';
import PartnerStrip from '@/components/ui/PartnerStrip.astro';
import RatingStars from '@/components/ui/RatingStars.astro';
import ResponsiveImage from '@/components/ui/ResponsiveImage.astro';
import SectionHeader from '@/components/ui/SectionHeader.astro';
import Skeleton from '@/components/ui/Skeleton.astro';
import SocialLinks from '@/components/ui/SocialLinks.astro';
import StatTile from '@/components/ui/StatTile.astro';
import TopBanner from '@/components/ui/TopBanner.astro';
import UiAlert from '@/components/ui/UiAlert.astro';
import UiBadge from '@/components/ui/UiBadge.astro';
import UiCheckbox from '@/components/ui/UiCheckbox.astro';
import UiDropdown from '@/components/ui/UiDropdown.astro';
import UiInput from '@/components/ui/UiInput.astro';
import UiModal from '@/components/ui/UiModal.astro';
import UiPagination from '@/components/ui/UiPagination.astro';
import UiProgress from '@/components/ui/UiProgress.astro';
import UiSwitch from '@/components/ui/UiSwitch.astro';
import UiTooltip from '@/components/ui/UiTooltip.astro';

const BUILTIN_BLOCK_COMPONENTS: Record<string, any> = {
  LandingHeroSplit,
  HeroCenteredEditorial,
  HeroDashboardShowcase,
  HeroCommandCli,
  HeroInteractivePrompt,
  HeroProofMarquee,
  HeroFloatingOrbSplit,
  HomeHero,
  BentoCapabilities,
  BentoGrid,
  ProofStatsRow,
  FaqAccordion,
  CtaBanner,
  PricingSection,
  TestimonialGrid,
  TestimonialMarquee,
  TeamSection,
  PartnerLogos,
  NewsletterBanner,
  PromoBanner,
  AboutSplitSection,
  ProcessSteps,
  FeatureTabsSection,
  SwipeableTabs,
  ComparisonTable,
  FeatureCardGrid,
  ImageGallerySection,
  LatestPostsSection,
  LatestPostsCarousel,
  ContactSplitSection,
  CarouselSection,
  ProductShowcaseGrid,
  AuthFormCard,
  ParallaxSection,
};

const rawClientBlocks =
  (clientBlocksModule as { CLIENT_BLOCKS?: Record<string, any> }).CLIENT_BLOCKS ?? {};
const CLIENT_BLOCKS = Object.fromEntries(
  Object.entries(rawClientBlocks).filter(([, value]) => typeof value === 'function')
);
const CLIENT_HERO_BLOCKS = Array.isArray(
  (clientBlocksModule as { CLIENT_HERO_BLOCKS?: readonly string[] }).CLIENT_HERO_BLOCKS
)
  ? ((clientBlocksModule as { CLIENT_HERO_BLOCKS?: readonly string[] }).CLIENT_HERO_BLOCKS ?? [])
  : [];

const ALL_SECTION_COMPONENTS: Record<string, any> = {
  ...BUILTIN_BLOCK_COMPONENTS,
  ...CLIENT_BLOCKS,
};

export const HERO_COMPONENT_SET = new Set<string>([
  ...HERO_SECTION_NAMES,
  ...CLIENT_HERO_BLOCKS,
]);

const LOCALE_AWARE_CORE_AND_UI: Record<string, any> = {
  BlogPostHeroContent,
  CollectionBrowser,
  ComponentDoc,
  ContactForm,
  PageHeader,
  PostCard,
  Accordion,
  AnnouncementPill,
  AvatarGroup,
  Breadcrumbs,
  ChipGroup,
  CodeBlock,
  Divider,
  RatingStars,
  Skeleton,
  SocialLinks,
  StatTile,
  TopBanner,
  UiAlert,
  UiBadge,
  UiCheckbox,
  UiDropdown,
  UiInput,
  UiModal,
  UiPagination,
  UiProgress,
  UiSwitch,
  UiTooltip,
};

const PASS_THROUGH_CORE_AND_UI: Record<string, any> = {
  HeroCopy,
  PageHero,
  BackdropLayer,
  Button,
  Card,
  HeroHeadline,
  Icon,
  IconBox,
  IconButton,
  Kbd,
  PartnerStrip,
  ResponsiveImage,
  SectionHeader,
};

export const KNOWN_SECTION_BLOCK_SET = new Set<string>([
  ...SECTION_BLOCK_NAMES,
  ...Object.keys(CLIENT_BLOCKS),
]);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

const SECTION_LINK_PROP_KEYS = new Set(['href', 'primaryHref', 'secondaryHref', 'ctaHref']);
const SECTION_SKIP_LINK_LOCALIZE_KEYS = new Set(['usage', 'code', 'propsList', 'props']);

function localizeMdxHref(raw: string, locale: Locale): string {
  const trimmed = raw.trim();
  if (!trimmed) return raw;
  if (
    trimmed.startsWith('#') ||
    trimmed.startsWith('//') ||
    /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ||
    !trimmed.startsWith('/')
  ) {
    return raw;
  }
  const [pathOnly] = trimmed.split(/[?#]/, 1);
  if (
    pathOnly.startsWith('/api/') ||
    pathOnly.startsWith('/_astro/') ||
    pathOnly.startsWith('/pagefind/') ||
    /\.[a-z0-9]+$/i.test(pathOnly)
  ) {
    return raw;
  }
  return localizeHref(trimmed, locale);
}

/**
 * Recursively resolves string image paths (`"src/assets/..."`, `"./..."`, `"/..."`)
 * for known image prop keys using Astro's `resolveAssetImage(raw, entryDir)`, and
 * optionally localizes internal link props (`href`, `primaryHref`, `secondaryHref`, `ctaHref`)
 * for the active component locale.
 */
export async function resolveSectionPropsImages(
  value: unknown,
  propKey: string | undefined,
  entryDir?: string,
  targetLocale?: Locale,
  localizeLinks = false
): Promise<unknown> {
  if (propKey && SECTION_IMAGE_PROP_KEYS.has(propKey)) {
    if (typeof value === 'string') {
      return await resolveAssetImage(value, entryDir);
    }
    return value;
  }

  if (
    localizeLinks &&
    targetLocale &&
    propKey &&
    SECTION_LINK_PROP_KEYS.has(propKey) &&
    typeof value === 'string'
  ) {
    return localizeMdxHref(value, targetLocale);
  }

  if (Array.isArray(value)) {
    return Promise.all(
      value.map((item) =>
        resolveSectionPropsImages(item, undefined, entryDir, targetLocale, localizeLinks)
      )
    );
  }

  if (isPlainRecord(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const nextLocalize = localizeLinks && !SECTION_SKIP_LINK_LOCALIZE_KEYS.has(k);
      const resolved = await resolveSectionPropsImages(v, k, entryDir, targetLocale, nextLocalize);
      if (resolved !== undefined) {
        out[k] = resolved;
      }
    }
    return out;
  }

  return value;
}

export interface MdxComponentsContext {
  locale: Locale | string;
  entryDir?: string;
  contained?: boolean;
  hasPageH1?: boolean;
}

interface MdxRenderState {
  seenH1: boolean;
  seenHero: boolean;
  seenFirstTopLevel: boolean;
}

function wrapMdxComponent(
  displayName: string,
  InnerComponent: any,
  transformProps: (rawProps: Record<string, unknown>) => Promise<Record<string, unknown>>
) {
  const propagation = InnerComponent?.propagation ?? 'in-tree';
  return createComponent(
    async (result: any, rawProps: Record<string, unknown>, slots: Record<string, any>) => {
      const nextProps = await transformProps(rawProps ?? {});
      return renderTemplate`${renderComponent(
        result,
        displayName,
        InnerComponent,
        nextProps,
        slots
      )}`;
    },
    InnerComponent?.moduleId,
    propagation
  );
}

/**
 * Builds the `components` map passed to `<Content components={...} />` for `.mdx` entries.
 *
 * Automatically provides:
 * - All 34 built-in section/hero blocks + `CLIENT_BLOCKS` + MDX-safe core & UI components (zero imports required)
 * - Page `locale` injection for section blocks and locale-aware core/UI helpers
 * - Sequential single-`<h1>` `headingTag` tracking across heroes (`hasPageH1` aware)
 * - Automatic WebP image resolution for string asset paths (`"src/assets/..."`, `"./..."`)
 * - Automatic `contained` and first-band `contentAuto={false}` defaults matching `<SectionComposer />`
 */
export function createMdxComponents(context: MdxComponentsContext): Record<string, any> {
  const { locale, entryDir, contained = false, hasPageH1 = false } = context;
  const state: MdxRenderState = {
    seenH1: hasPageH1,
    seenHero: hasPageH1,
    seenFirstTopLevel: false,
  };

  const components: Record<string, any> = {};

  const resolveEffectiveLocale = (rawProps: Record<string, unknown>): Locale | undefined => {
    const rawCandidate = typeof rawProps.locale === 'string' ? rawProps.locale.trim() : '';
    if (rawCandidate && isLocale(rawCandidate)) return rawCandidate;
    return isLocale(String(locale)) ? (String(locale) as Locale) : undefined;
  };

  for (const [name, BlockComponent] of Object.entries(ALL_SECTION_COMPONENTS)) {
    const isHero = HERO_COMPONENT_SET.has(name);

    components[name] = wrapMdxComponent(name, BlockComponent, async (rawProps) => {
      // Reserve H1 / first-section state synchronously BEFORE any await so sibling
      // propagators initialized in document order always observe consistent state.
      let assignedHeadingTag: 'h1' | 'h2' | undefined;
      let assignFirstContentAuto = false;

      if (isHero) {
        state.seenHero = true;
        state.seenFirstTopLevel = true;
        const explicit =
          rawProps.headingTag === 'h1' || rawProps.headingTag === 'h2'
            ? rawProps.headingTag
            : undefined;
        assignedHeadingTag = explicit ?? (state.seenH1 ? 'h2' : 'h1');
        if (assignedHeadingTag === 'h1') {
          state.seenH1 = true;
        }
      } else {
        const isFirstTopLevel = !state.seenFirstTopLevel;
        state.seenFirstTopLevel = true;
        if (isFirstTopLevel && !state.seenHero && rawProps.contentAuto === undefined) {
          assignFirstContentAuto = true;
        }
      }

      const effectiveLocale = resolveEffectiveLocale(rawProps);
      const resolved = (await resolveSectionPropsImages(
        rawProps,
        undefined,
        entryDir,
        effectiveLocale,
        true
      )) as Record<string, unknown>;
      const nextProps: Record<string, unknown> = {
        ...resolved,
        locale: effectiveLocale ?? locale,
      };

      if (isHero && assignedHeadingTag !== undefined) {
        nextProps.headingTag = assignedHeadingTag;
      } else if (!isHero) {
        if (assignFirstContentAuto) {
          nextProps.contentAuto = false;
        }
        if (contained && nextProps.contained === undefined) {
          nextProps.contained = true;
        }
      }

      return nextProps;
    });
  }

  // PageSection tracks top-level band position for `contentAuto={false}` & resolves `backdropImage`
  components.PageSection = wrapMdxComponent('PageSection', PageSection, async (rawProps) => {
    const isFirstTopLevel = !state.seenFirstTopLevel;
    state.seenFirstTopLevel = true;
    const assignFirstContentAuto =
      isFirstTopLevel && !state.seenHero && rawProps.contentAuto === undefined;
    const resolved = (await resolveSectionPropsImages(
      rawProps,
      undefined,
      entryDir,
      resolveEffectiveLocale(rawProps),
      true
    )) as Record<string, unknown>;
    if (assignFirstContentAuto) {
      resolved.contentAuto = false;
    }
    return resolved;
  });

  for (const [name, Component] of Object.entries(LOCALE_AWARE_CORE_AND_UI)) {
    components[name] = wrapMdxComponent(name, Component, async (rawProps) => {
      const effectiveLocale = resolveEffectiveLocale(rawProps);
      const resolved = (await resolveSectionPropsImages(
        rawProps,
        undefined,
        entryDir,
        effectiveLocale,
        true
      )) as Record<string, unknown>;
      resolved.locale = effectiveLocale ?? locale;
      return resolved;
    });
  }

  for (const [name, Component] of Object.entries(PASS_THROUGH_CORE_AND_UI)) {
    components[name] = wrapMdxComponent(name, Component, async (rawProps) => {
      return (await resolveSectionPropsImages(
        rawProps,
        undefined,
        entryDir,
        resolveEffectiveLocale(rawProps),
        true
      )) as Record<string, unknown>;
    });
  }

  return components;
}

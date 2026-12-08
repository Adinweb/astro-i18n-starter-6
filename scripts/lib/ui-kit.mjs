/**
 * Token-efficient UI & block discovery, API inspection, variant example
 * synthesis, design-token lookup, and pre-write validation engine.
 *
 * Powers both the `ui-kit` CLI (`scripts/ui-kit.mjs`) and the zero-dependency
 * local stdio MCP server (`scripts/ui-kit-mcp.mjs`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import {
  CLIENT_SECTION_SUMMARIES,
  CLIENT_SECTION_YAML_EXAMPLES,
  HERO_BLOCK_NAMES,
  STRUCTURAL_SECTION_NAMES,
  buildBlocksCatalog,
  extractClientBlockSchemas,
  extractPropsFromAstro,
  extractSectionArraySchemas,
  extractSectionDetailedSchemas,
} from './blocks-catalog.mjs';
import { SECTION_IMAGE_PROP_KEYS, isExistingAssetRef } from './image-reference.mjs';
import { parseMdxSections, serializeSectionsToMdx } from './mdx-sections.mjs';
import {
  ALL_SECTION_BLOCK_NAMES,
  BACKDROP_VARIANTS,
  BRAND_PRESET_KEYS,
  COLLECTION_HERO_MODES,
  HEADER_VARIANTS,
  HERO_BACKGROUNDS,
  HERO_LAYOUTS,
  HERO_OVERLAYS,
  HERO_SURFACES,
  MOTION_PRESET_KEYS,
  PAGE_HERO_MODES,
  RADIUS_PRESET_KEYS,
  SURFACE_STYLES,
  TYPOGRAPHY_PRESET_KEYS,
} from './schema-rules.mjs';

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const LIBRARY_META = {
  heroes: {
    id: 'heroes',
    title: 'Hero Sections',
    description: 'Above-the-fold page & landing hero blocks with automatic sequential <h1> assignment and LCP preloading.',
    mdxAutoInjected: true,
    composableInSections: true,
  },
  sections: {
    id: 'sections',
    title: 'Structural Sections',
    description: 'Composable page bands supporting surface, backdrop, spacing, contained, and SectionComposer / MDX authoring.',
    mdxAutoInjected: true,
    composableInSections: true,
  },
  ui: {
    id: 'ui',
    title: 'UI Primitives',
    description: 'Reusable semantic UI controls (buttons, modals, alerts, badges, accordions, inputs, tooltips, backdrops).',
    mdxAutoInjected: 'most',
    composableInSections: false,
  },
  core: {
    id: 'core',
    title: 'Core Layout & Data Components',
    description: 'Site layout orchestrators and data views such as CollectionBrowser, PageSection, PageHero, NavMenu, ContactForm.',
    mdxAutoInjected: 'subset',
    composableInSections: false,
  },
  chrome: {
    id: 'chrome',
    title: 'Site Chrome Templates',
    description: 'Built-in DefaultHeader, DefaultMobileDrawer, and DefaultFooter rendered or overridden via CLIENT_LAYOUT_TEMPLATES.',
    mdxAutoInjected: false,
    composableInSections: false,
  },
  client: {
    id: 'client',
    title: 'Client Custom Blocks',
    description: 'Project-specific custom or overridden blocks exported from CLIENT_BLOCKS.',
    mdxAutoInjected: true,
    composableInSections: true,
  },
  icons: {
    id: 'icons',
    title: 'SVG Sprite Icons',
    description: 'Registered semantic icon names rendered by <Icon name="..." /> from /icons.svg.',
    mdxAutoInjected: false,
    composableInSections: false,
  },
};

const SHARED_SECTION_PROPS = new Set([
  'id',
  'locale',
  'surface',
  'backdrop',
  'spacing',
  'contained',
  'class',
  'contentAuto',
]);

const HERO_WRAPPER_PROPS = new Set([
  'headingTag',
  'backdrop',
  'framedRails',
  'parallaxImage',
  'parallaxAlt',
  'parallaxSpeed',
  'parallaxOverlay',
  'topBanner',
  'showPreviewNav',
  'previewNavVariant',
  'previewBrand',
  'previewLinks',
  'previewCta',
  'compact',
]);

const SURFACE_VALUES = ['default', 'hero', 'surface', 'subtle'];
const SPACING_VALUES = ['sm', 'md', 'lg'];

const COMPONENT_ALIASES = {
  // UI primitives
  accordion: 'Accordion',
  faq: 'FaqAccordion',
  alert: 'UiAlert',
  callout: 'UiAlert',
  notice: 'UiAlert',
  announcement: 'AnnouncementPill',
  pill: 'AnnouncementPill',
  avatar: 'AvatarGroup',
  avatars: 'AvatarGroup',
  backdrop: 'BackdropLayer',
  badge: 'UiBadge',
  breadcrumbs: 'Breadcrumbs',
  crumb: 'Breadcrumbs',
  button: 'Button',
  btn: 'Button',
  card: 'Card',
  checkbox: 'UiCheckbox',
  check: 'UiCheckbox',
  chips: 'ChipGroup',
  chip: 'ChipGroup',
  tags: 'ChipGroup',
  code: 'CodeBlock',
  codeblock: 'CodeBlock',
  divider: 'Divider',
  separator: 'Divider',
  dropdown: 'UiDropdown',
  select: 'UiDropdown',
  headline: 'HeroHeadline',
  icon: 'Icon',
  iconbox: 'IconBox',
  'icon-button': 'IconButton',
  iconbutton: 'IconButton',
  iconbtn: 'IconButton',
  image: 'ResponsiveImage',
  img: 'ResponsiveImage',
  picture: 'ResponsiveImage',
  input: 'UiInput',
  textfield: 'UiInput',
  kbd: 'Kbd',
  modal: 'UiModal',
  dialog: 'UiModal',
  popup: 'UiModal',
  pagination: 'UiPagination',
  pager: 'UiPagination',
  progress: 'UiProgress',
  progressbar: 'UiProgress',
  rating: 'RatingStars',
  stars: 'RatingStars',
  'section-header': 'SectionHeader',
  skeleton: 'Skeleton',
  shimmer: 'Skeleton',
  social: 'SocialLinks',
  share: 'SocialLinks',
  stat: 'StatTile',
  switch: 'UiSwitch',
  toggle: 'UiSwitch',
  tooltip: 'UiTooltip',
  popover: 'UiTooltip',
  'top-banner': 'TopBanner',

  // Chrome & Navigation
  navbar: 'DefaultHeader',
  header: 'DefaultHeader',
  nav: 'NavMenu',
  menu: 'NavMenu',
  drawer: 'DefaultMobileDrawer',
  'mobile-drawer': 'DefaultMobileDrawer',
  'mobile-nav': 'DefaultMobileDrawer',
  footer: 'DefaultFooter',

  // Core
  collection: 'CollectionBrowser',
  browser: 'CollectionBrowser',
  'section-wrapper': 'PageSection',
  section: 'PageSection',
  'page-hero': 'PageHero',
  'page-header': 'PageHeader',
  'contact-form': 'ContactForm',
  form: 'ContactForm',
  composer: 'SectionComposer',
  breadcrumbs_bar: 'Breadcrumbs',

  // Section Blocks & Heroes
  hero: 'LandingHeroSplit',
  'hero-split': 'LandingHeroSplit',
  'hero-centered': 'HeroCenteredEditorial',
  'hero-dashboard': 'HeroDashboardShowcase',
  'hero-cli': 'HeroCommandCli',
  'hero-prompt': 'HeroInteractivePrompt',
  'hero-marquee': 'HeroProofMarquee',
  'hero-orb': 'HeroFloatingOrbSplit',
  about: 'AboutSplitSection',
  auth: 'AuthFormCard',
  login: 'AuthFormCard',
  signup: 'AuthFormCard',
  bento: 'BentoCapabilities',
  carousel: 'CarouselSection',
  slider: 'CarouselSection',
  comparison: 'ComparisonTable',
  table: 'ComparisonTable',
  contact: 'ContactSplitSection',
  cta: 'CtaBanner',
  banner: 'CtaBanner',
  features: 'FeatureCardGrid',
  'feature-grid': 'FeatureCardGrid',
  cards: 'FeatureCardGrid',
  tabs: 'FeatureTabsSection',
  gallery: 'ImageGallerySection',
  lightbox: 'ImageGallerySection',
  posts: 'LatestPostsSection',
  blog: 'LatestPostsSection',
  'posts-carousel': 'LatestPostsCarousel',
  newsletter: 'NewsletterBanner',
  subscribe: 'NewsletterBanner',
  parallax: 'ParallaxSection',
  partners: 'PartnerLogos',
  logos: 'PartnerLogos',
  pricing: 'PricingSection',
  plans: 'PricingSection',
  process: 'ProcessSteps',
  steps: 'ProcessSteps',
  timeline: 'ProcessSteps',
  products: 'ProductShowcaseGrid',
  shop: 'ProductShowcaseGrid',
  promo: 'PromoBanner',
  stats: 'ProofStatsRow',
  metrics: 'ProofStatsRow',
  kpi: 'ProofStatsRow',
  'swipe-tabs': 'SwipeableTabs',
  team: 'TeamSection',
  testimonials: 'TestimonialGrid',
  reviews: 'TestimonialGrid',
  marquee: 'TestimonialMarquee',
};

const RELATED_MAP = {
  DefaultHeader: ['NavMenu', 'DefaultMobileDrawer', 'HeroPreviewNav', 'DefaultFooter'],
  NavMenu: ['DefaultHeader', 'DefaultMobileDrawer', 'HorizontalNavItem'],
  DefaultMobileDrawer: ['DefaultHeader', 'NavMenu'],
  DefaultFooter: ['DefaultHeader', 'NavMenu', 'SocialLinks'],
  Accordion: ['FaqAccordion', 'FeatureTabsSection', 'SwipeableTabs'],
  FaqAccordion: ['Accordion', 'FeatureTabsSection'],
  Button: ['IconButton', 'CtaBanner', 'HeroHeadline'],
  IconButton: ['Button', 'Icon'],
  UiModal: ['UiAlert', 'UiDropdown', 'Button'],
  UiAlert: ['UiBadge', 'TopBanner', 'PromoBanner'],
  UiBadge: ['AnnouncementPill', 'ChipGroup', 'UiAlert'],
  FeatureTabsSection: ['SwipeableTabs', 'Accordion'],
  SwipeableTabs: ['FeatureTabsSection', 'CarouselSection'],
  LandingHeroSplit: [
    'HeroCenteredEditorial',
    'HeroDashboardShowcase',
    'HeroCommandCli',
    'HeroInteractivePrompt',
    'HeroProofMarquee',
    'HeroFloatingOrbSplit',
    'HomeHero',
  ],
  TestimonialGrid: ['TestimonialMarquee', 'PartnerLogos'],
  TestimonialMarquee: ['TestimonialGrid', 'HeroProofMarquee'],
  LatestPostsSection: ['LatestPostsCarousel', 'CollectionBrowser'],
  LatestPostsCarousel: ['LatestPostsSection', 'CarouselSection'],
  BentoCapabilities: ['BentoGrid', 'FeatureCardGrid'],
  BentoGrid: ['BentoCapabilities', 'FeatureCardGrid'],
  PageSection: ['BackdropLayer', 'SectionHeader', 'SectionComposer'],
  CollectionBrowser: ['ProductShowcaseGrid', 'LatestPostsSection'],
  ContactSplitSection: ['ContactForm', 'AboutSplitSection'],
  ContactForm: ['ContactSplitSection', 'NewsletterBanner', 'AuthFormCard'],
};

const CURATED_SUMMARIES = {
  // UI primitives
  Accordion: 'Accessible native <details>/<summary> collapsible disclosure group (cards or flush, optional singleOpen or slot mode).',
  AnnouncementPill: 'Interactive announcement badge pill with optional pulsing dot, badge tag, and trailing CTA arrow.',
  AvatarGroup: 'Overlapping circular avatar stack with overflow "+N" counter badge.',
  BackdropLayer: 'Reusable 11-mode decorative OKLCH background layer shared across heroes and sections.',
  Breadcrumbs: 'RTL-aware hierarchical breadcrumb trail with current-page aria marker and chevron separator.',
  Button: 'Semantic action button (<button>) or link (<a>) using unified theme button treatments and RTL directional icon mirroring.',
  Card: 'Versatile themed surface container supporting padding, radius, hover elevation, and backdrop integration.',
  ChipGroup: 'Horizontal wrap list of selectable/display chips or filter tags.',
  CodeBlock: 'Force-LTR code display frame with language label and one-click clipboard copy button.',
  Divider: 'Horizontal section or content rule supporting optional centered label or icon.',
  FormFallbackCard: 'Graceful mailto/contact fallback card shown when an external form provider is unavailable.',
  FormFeedbackBox: 'Accessible ARIA status feedback box for form success and error responses.',
  HeroHeadline: 'Primary hero heading composer pairing optional eyebrow pill with display scale titleLead/titleAccent/titleHighlight.',
  HeroParallaxLayer: 'Shared ChronoTrig parallax background image and scrim layer used inside hero wrappers.',
  HeroPreviewNav: 'Optional compact inline navigation bar rendered at the top of standalone showcase heroes.',
  HeroShowcaseCard: 'Framed dashboard/browser/showcase window card for hero visual slots.',
  Icon: 'Vector icon rendered via cached /icons.svg SVG sprite using currentColor.',
  IconBox: 'Squared or rounded-xl tinted container housing a semantic Icon with tone presets.',
  IconButton: 'Square icon-only accessible control button with required aria-label.',
  Kbd: 'Semantic keyboard shortcut keycap pill (<kbd>).',
  PartnerStrip: 'Compact row of partner marks/names with optional icons inside heroes or headers.',
  RatingStars: 'Accessible numeric + visual star rating strip using star / star-filled sprite icons.',
  ResponsiveImage: 'Optimized Astro <Picture>/<img> wrapper supporting local src/assets paths and aspect/loading defaults.',
  SectionHeader: 'Aligned eyebrow + heading + description block opening structural sections.',
  Skeleton: 'Animated/reduced-motion placeholder shimmer bar for loading states.',
  SocialLinks: 'Configured social profile links bar or share row with sprite brand icons.',
  StatTile: 'KPI number/label card formatting localized counts cleanly.',
  TopBanner: 'Dismissible top announcement bar supporting session/persistent dismissal and localized CTA.',
  UiAlert: 'Semantic status callout box (info, success, warning, error, neutral) with optional CTA and dismiss button.',
  UiBadge: 'Semantic pill badge or status tag supporting static span or clickable link rendering.',
  UiCheckbox: 'Styled accessible checkbox input paired with label and optional hint text.',
  UiDropdown: 'Accessible disclosure dropdown menu with keyboard/click outside handling.',
  UiInput: 'Labeled single-line text/email/search input field matching site focus ring tokens.',
  UiModal: 'Accessible native <dialog> modal with trigger button, backdrop blur, close button, and footer slot.',
  UiPagination: 'RTL-aware numbered page navigation bar for collections and listings.',
  UiProgress: 'Animated or immediate progress bar supporting semantic tones and percentage labels.',
  UiSwitch: 'Accessible toggle switch control rendered with role="switch".',
  UiTooltip: 'CSS/focus accessible tooltip wrapper triggered on hover and keyboard focus.',

  // Chrome & Core
  DefaultHeader: 'Responsive desktop + mobile site header supporting floating/bar/minimal variants, mega/dropdown menus, search, theme/locale switchers, and responsive mobile menu button.',
  DefaultMobileDrawer: 'Slide-in mobile navigation drawer with search tab, hierarchical accordions, theme toggle, language picker, and CTA.',
  DefaultFooter: 'Multi-column responsive site footer with brand logo, navigation columns, legal links, and cookie settings trigger.',
  NavMenu: 'Renders any configured navigation menu ID horizontally or vertically with dropdown or list display mode.',
  PageSection: 'Structural full-bleed or contained section wrapper applying surface, backdrop, spacing, and content-visibility: auto.',
  PageHero: 'Top banner hero rendered automatically for standard pages or collection index/entry headers.',
  PageHeader: 'Compact page/editorial header with breadcrumbs, title, description, and optional metadata.',
  CollectionBrowser: 'Interactive schema-driven listing grid for any enabled collection with live search, multi-facet filters, sorting, and pagination.',
  ContactForm: 'Lazily hydrated client inquiry form wired to api.provider, Turnstile, privacy consent, and mailto fallback.',
  SectionComposer: 'Renders declarative sections: [{ block, props }] arrays with sequential single-<h1> Hero tracking.',
  PostCard: 'Editorial/project/catalog card renderer tailored to collection schemas.',
  BlogPostHeroContent: 'Article hero metadata block (category, date, reading time, author).',
  BrandLogo: 'Automatic light/dark site logo switcher paired with optional adaptive dark backing and localized site name.',
  ComponentDoc: 'Interactive documentation preview card wrapping live component demos and collapsible usage snippets.',
  CookieConsent: 'Consent-gated cookie preferences banner and lazy-inflated modal.',
  HorizontalNavItem: 'Top bar navigation link or dropdown item supporting multi-level children.',
  LanguageSwitcher: 'Static locale switcher redirecting via window.location.assign to clean alternate URLs.',
  SearchModal: 'Global Pagefind search dialog lazily loading Perso-Arabic/LTR search index on open.',
  ThemeToggle: 'System / Light / Dark theme preference toggle synced with document root classes.',
};

const CURATED_DOCS = {
  DefaultHeader: {
    whereToUse: 'Configured via client/config.json (`ui.headerVariant`, `ui.navbar`, `ui.navigation`) or overridden in `CLIENT_LAYOUT_TEMPLATES.header`.',
    behaviorAndA11y: [
      'Desktop `<nav>` shows at `lg:` (`>= 1024px`) while mobile collapses cleanly to the hamburger trigger bound to `#mobile-nav-menu` (`DefaultMobileDrawer`).',
      'Automatically collapses overflowing top-level items into a "More" dropdown when links exceed `ui.navbar.maxItems`.',
      'Header variants: `"floating"` (glass pill), `"bar"` (full-width bordered bar), and `"minimal"` (lightweight transparent bar).',
    ],
  },
  UiModal: {
    whereToUse: 'Auto-injected in `.mdx` pages (zero imports needed) or imported from `@/components/ui/UiModal.astro` in `.astro` templates.',
    behaviorAndA11y: [
      'Built on native HTML `<dialog>` using `showModal()`, giving built-in top-layer stacking, focus trap behavior, backdrop click-to-close, and Escape key closing.',
      'Adds `data-lenis-prevent` on the scrollable dialog body so wheel scrolling inside long modals never freezes when smooth scroll is active.',
      'Supports named slot `"footer"` to replace default Cancel/Confirm buttons, plus `"default"` body slot.',
    ],
  },
  Accordion: {
    whereToUse: 'Auto-injected in `.mdx` pages (zero imports needed) or imported from `@/components/ui/Accordion.astro`. For full-bleed FAQ sections with JSON-LD schema, prefer `FaqAccordion`.',
    behaviorAndA11y: [
      'Built with native semantic `<details>` / `<summary>` disclosures—accessible with zero JS needed in standard mode.',
      'Pass `singleOpen` to auto-collapse sibling items when opening one panel (binds idempotent `dataset.bound` listeners cleanly across Astro transitions).',
      'Supports two usage modes: structured `items: AccordionItem[]` OR rich `<slot />` inside a single disclosure via `title` + `open`.',
    ],
  },
  Button: {
    whereToUse: 'Auto-injected in `.mdx` pages or imported from `@/components/ui/Button.astro`. Use `IconButton` for icon-only controls.',
    behaviorAndA11y: [
      'Renders an `<a>` element whenever `href` is supplied (supporting `external` `rel="noreferrer noopener"`) and a `<button>` element otherwise.',
      'Automatically flips directional icons (`arrow-right`, `chevron-left`, `chevron-right`) in RTL via `rtl:rotate-180` unless `flipIcon={false}`.',
      'Five semantic role variants (`primary`, `secondary`, `hero`, `ghost`, `glass`) stay in sync with global CTA styles.',
    ],
  },
  UiAlert: {
    whereToUse: 'Auto-injected in `.mdx` pages or imported from `@/components/ui/UiAlert.astro`.',
    behaviorAndA11y: [
      'Maps semantic `role="alert"` for error/warning variants and `role="status"` for info/success/neutral.',
      'Supports optional `action` CTA button, rich inner `<slot />`, and `dismissible` close control.',
    ],
  },
};

function stripFrontmatterAndComments(source) {
  const fmMatch = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const frontmatter = fmMatch ? fmMatch[1] : '';
  const template = fmMatch ? source.slice(fmMatch[0].length) : source;
  return { frontmatter, template };
}

function extractJsDocSummary(frontmatter) {
  const match = frontmatter.match(/^\s*\/\*\*([\s\S]*?)\*\//);
  if (!match) return '';
  const cleaned = match[1]
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\*?\s?/, '').trim())
    .filter(Boolean)
    .join(' ');
  const firstSentence = cleaned.match(/^[^.!?]+[.!?]/);
  return firstSentence ? firstSentence[0].trim() : cleaned.slice(0, 160).trim();
}

function extractSlotsFromTemplate(template) {
  const slots = new Set();
  for (const match of template.matchAll(/<slot(?:\s+name=["']([^"']+)["'])?[^>]*>/g)) {
    slots.add(match[1] || 'default');
  }
  if (template.includes('Astro.slots.has(')) {
    for (const m of template.matchAll(/Astro\.slots\.has\(\s*["']([^"']+)["']\s*\)/g)) {
      slots.add(m[1]);
    }
  }
  return [...slots];
}

function parseTsSourceFile(filePath, codeText) {
  return ts.createSourceFile(filePath, codeText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

function resolveImportTarget(spec, fromFile, rootDir) {
  if (spec.startsWith('@/')) {
    const rel = spec.slice(2);
    for (const r of [rootDir, defaultRootDir]) {
      for (const candidate of [
        path.join(r, 'src', rel),
        path.join(r, 'src', `${rel}.ts`),
        path.join(r, 'src', `${rel}.astro`),
        path.join(r, 'src', rel, 'index.ts'),
      ]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
      }
    }
    return null;
  }
  if (spec.startsWith('@client/')) {
    const rel = spec.slice(8);
    for (const r of [rootDir, defaultRootDir]) {
      for (const candidate of [
        path.join(r, 'client', rel),
        path.join(r, 'client', `${rel}.ts`),
        path.join(r, 'client', `${rel}.astro`),
        path.join(r, 'client', rel, 'index.ts'),
      ]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
      }
    }
    return null;
  }
  if (spec.startsWith('.')) {
    const base = path.resolve(path.dirname(fromFile), spec);
    for (const candidate of [base, `${base}.ts`, `${base}.astro`, path.join(base, 'index.ts')]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    }
  }
  return null;
}

function getModuleMeta(filePath, cache) {
  if (cache.has(filePath)) return cache.get(filePath);
  const raw = fs.readFileSync(filePath, 'utf-8');
  const code = filePath.endsWith('.astro') ? stripFrontmatterAndComments(raw).frontmatter : raw;
  const sf = parseTsSourceFile(filePath, code);
  const typeAliases = new Map();
  const interfaces = new Map();
  const imports = new Map();

  for (const stmt of sf.statements) {
    if (ts.isTypeAliasDeclaration(stmt)) {
      typeAliases.set(stmt.name.text, { node: stmt, sf });
    } else if (ts.isInterfaceDeclaration(stmt)) {
      interfaces.set(stmt.name.text, { node: stmt, sf });
    } else if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      const spec = stmt.moduleSpecifier.text;
      const clause = stmt.importClause;
      if (clause?.name) {
        imports.set(clause.name.text, { spec, importedName: 'default' });
      }
      if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const el of clause.namedBindings.elements) {
          imports.set(el.name.text, {
            spec,
            importedName: (el.propertyName ?? el.name).text,
          });
        }
      }
    }
  }

  const meta = { filePath, sf, typeAliases, interfaces, imports };
  cache.set(filePath, meta);
  return meta;
}

function extractEnumOptionsFromTypeNode(typeNode, mod, modCache, rootDir, depth = 0) {
  if (!typeNode || depth > 5) return null;
  if (ts.isParenthesizedTypeNode(typeNode)) {
    return extractEnumOptionsFromTypeNode(typeNode.type, mod, modCache, rootDir, depth + 1);
  }
  if (ts.isUnionTypeNode(typeNode)) {
    const values = [];
    for (const sub of typeNode.types) {
      if (sub.kind === ts.SyntaxKind.NullKeyword || sub.kind === ts.SyntaxKind.UndefinedKeyword) {
        continue;
      }
      if (ts.isLiteralTypeNode(sub) && ts.isStringLiteral(sub.literal)) {
        values.push(sub.literal.text);
      } else if (ts.isLiteralTypeNode(sub) && ts.isNumericLiteral(sub.literal)) {
        values.push(Number(sub.literal.text));
      } else {
        const nested = extractEnumOptionsFromTypeNode(sub, mod, modCache, rootDir, depth + 1);
        if (nested && nested.length > 0) {
          values.push(...nested);
        } else {
          return null;
        }
      }
    }
    return values.length > 0 ? [...new Set(values)] : null;
  }
  if (ts.isTypeReferenceNode(typeNode)) {
    const typeName = typeNode.typeName.getText(mod.sf);
    if (mod.typeAliases.has(typeName)) {
      const alias = mod.typeAliases.get(typeName);
      return extractEnumOptionsFromTypeNode(alias.node.type, alias.mod ?? mod, modCache, rootDir, depth + 1);
    }
    if (mod.imports.has(typeName)) {
      const imp = mod.imports.get(typeName);
      const target = resolveImportTarget(imp.spec, mod.filePath, rootDir);
      if (!target) return null;
      const targetMod = getModuleMeta(target, modCache);
      if (targetMod.typeAliases.has(imp.importedName)) {
        const alias = targetMod.typeAliases.get(imp.importedName);
        return extractEnumOptionsFromTypeNode(alias.node.type, targetMod, modCache, rootDir, depth + 1);
      }
    }
  }
  return null;
}

function unwrapTypeNode(node) {
  if (!node) return null;
  if (ts.isTypeOperatorNode(node) && node.operator === ts.SyntaxKind.ReadonlyKeyword) {
    return unwrapTypeNode(node.type);
  }
  if (ts.isParenthesizedTypeNode(node)) {
    return unwrapTypeNode(node.type);
  }
  if (ts.isUnionTypeNode(node)) {
    const nonNull = node.types.filter(
      (t) =>
        t.kind !== ts.SyntaxKind.NullKeyword &&
        t.kind !== ts.SyntaxKind.UndefinedKeyword &&
        !(ts.isLiteralTypeNode(t) && t.literal.kind === ts.SyntaxKind.NullKeyword)
    );
    if (nonNull.length === 1) return unwrapTypeNode(nonNull[0]);
  }
  return node;
}

function getArrayElementTypeNode(typeNode) {
  const unwrapped = unwrapTypeNode(typeNode);
  if (!unwrapped) return null;
  if (ts.isArrayTypeNode(unwrapped)) return unwrapTypeNode(unwrapped.elementType);
  if (
    ts.isTypeReferenceNode(unwrapped) &&
    ['Array', 'ReadonlyArray'].includes(unwrapped.typeName.getText()) &&
    unwrapped.typeArguments?.length === 1
  ) {
    return unwrapTypeNode(unwrapped.typeArguments[0]);
  }
  return null;
}

function resolveSymbolDecl(symbolName, mod, modCache, rootDir, depth = 0) {
  if (!mod || depth > 5) return null;
  if (mod.interfaces.has(symbolName)) {
    return { kind: 'interface', decl: mod.interfaces.get(symbolName).node, mod };
  }
  if (mod.typeAliases.has(symbolName)) {
    return { kind: 'alias', decl: mod.typeAliases.get(symbolName).node, mod };
  }
  if (mod.imports.has(symbolName)) {
    const imp = mod.imports.get(symbolName);
    const target = resolveImportTarget(imp.spec, mod.filePath, rootDir);
    if (!target) return null;
    return resolveSymbolDecl(imp.importedName, getModuleMeta(target, modCache), modCache, rootDir, depth + 1);
  }
  return null;
}

function classifyNestedField(fieldName, typeNode, mod, modCache, rootDir, depth = 0) {
  const unwrapped = unwrapTypeNode(typeNode);
  if (!unwrapped) return { kind: 'string' };
  const rawType = unwrapped.getText(mod.sf).replace(/\s+/g, ' ').trim();

  if (SECTION_IMAGE_PROP_KEYS.has(fieldName) || /\b(?:ContentImage|ImageMetadata)\b/.test(rawType)) {
    return { kind: 'string', isImage: true };
  }
  if (fieldName === 'icon' || fieldName.endsWith('Icon')) {
    return { kind: 'string', isIcon: true };
  }
  if (unwrapped.kind === ts.SyntaxKind.BooleanKeyword) return { kind: 'boolean' };
  if (unwrapped.kind === ts.SyntaxKind.NumberKeyword) return { kind: 'number' };
  if (unwrapped.kind === ts.SyntaxKind.StringKeyword) return { kind: 'string' };

  const enums = extractEnumOptionsFromTypeNode(unwrapped, mod, modCache, rootDir, 0);
  if (enums && enums.length > 0 && enums.length <= 16) {
    return { kind: 'enum', options: enums };
  }

  const elemNode = getArrayElementTypeNode(unwrapped);
  if (elemNode) {
    if (elemNode.kind === ts.SyntaxKind.StringKeyword) return { kind: 'string[]' };
    return { kind: 'json' };
  }

  if (depth < 2 && ts.isTypeReferenceNode(unwrapped)) {
    const resolved = resolveSymbolDecl(unwrapped.typeName.getText(mod.sf), mod, modCache, rootDir, 0);
    if (resolved?.kind === 'interface') {
      return {
        kind: 'object',
        fields: buildNestedFields(resolved.decl, resolved.mod, modCache, rootDir, depth + 1),
      };
    }
    if (resolved?.kind === 'alias') {
      return classifyNestedField(fieldName, resolved.decl.type, resolved.mod, modCache, rootDir, depth + 1);
    }
  }

  if (depth < 2 && ts.isTypeLiteralNode(unwrapped)) {
    return {
      kind: 'object',
      fields: buildNestedFields(unwrapped, mod, modCache, rootDir, depth + 1),
    };
  }

  return { kind: 'string' };
}

function buildNestedFields(typeContainer, mod, modCache, rootDir, depth = 0) {
  const fields = [];
  for (const member of typeContainer.members || []) {
    if (!ts.isPropertySignature(member) || !member.name) continue;
    const name = member.name.getText(mod.sf);
    const optional = Boolean(member.questionToken);
    const meta = classifyNestedField(name, member.type, mod, modCache, rootDir, depth);
    fields.push({ name, optional, ...meta });
  }
  return fields;
}

function extractNestedSchemasForMod(mod, modCache, rootDir) {
  const propsEntry = mod?.interfaces?.get('Props');
  if (!propsEntry) return {};

  const nested = {};
  for (const member of propsEntry.node.members) {
    if (!ts.isPropertySignature(member) || !member.name || !member.type) continue;
    const propName = member.name.getText(mod.sf);
    if (SHARED_SECTION_PROPS.has(propName) || HERO_WRAPPER_PROPS.has(propName)) continue;

    const arrElem = getArrayElementTypeNode(member.type);
    if (arrElem) {
      let curMod = mod;
      let elemNode = arrElem;
      for (let hop = 0; hop < 4 && elemNode && ts.isTypeReferenceNode(elemNode); hop++) {
        const resolved = resolveSymbolDecl(elemNode.typeName.getText(curMod.sf), curMod, modCache, rootDir, 0);
        if (!resolved) break;
        if (resolved.kind === 'interface') {
          nested[propName] = {
            kind: 'object[]',
            fields: buildNestedFields(resolved.decl, resolved.mod, modCache, rootDir, 0),
          };
          elemNode = null;
          break;
        }
        curMod = resolved.mod;
        elemNode = unwrapTypeNode(resolved.decl.type);
      }
      if (!nested[propName] && elemNode && ts.isTypeLiteralNode(elemNode)) {
        nested[propName] = {
          kind: 'object[]',
          fields: buildNestedFields(elemNode, curMod, modCache, rootDir, 0),
        };
      }
      continue;
    }

    const classified = classifyNestedField(propName, member.type, mod, modCache, rootDir, 0);
    if (classified.kind === 'object' && Array.isArray(classified.fields) && classified.fields.length > 0) {
      nested[propName] = classified;
    }
  }

  return nested;
}

function readIconsMetadata(rootDir) {
  const iconsFile = path.join(rootDir, 'src', 'libs', 'ui', 'icons.ts');
  const clientIconsFile = path.join(rootDir, 'client', 'icons.ts');
  const coreIcons = [];
  const directional = new Set(['arrow-right', 'chevron-left', 'chevron-right']);
  const tablerMap = {};
  const clientIcons = [];

  if (fs.existsSync(iconsFile)) {
    const sf = parseTsSourceFile(iconsFile, fs.readFileSync(iconsFile, 'utf-8'));
    const visit = (node) => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
        const varName = node.name.text;
        let init = node.initializer;
        if (init && ts.isAsExpression(init)) init = init.expression;
        if (init && ts.isSatisfiesExpression(init)) init = init.expression;
        if (init && ts.isAsExpression(init)) init = init.expression;

        if (varName === 'CORE_SITE_ICONS' && init && ts.isArrayLiteralExpression(init)) {
          for (const el of init.elements) {
            if (ts.isStringLiteral(el)) coreIcons.push(el.text);
          }
        }
        if (varName === 'CORE_ICON_TABLER_MAP' && init && ts.isObjectLiteralExpression(init)) {
          for (const prop of init.properties) {
            if (ts.isPropertyAssignment(prop) && ts.isStringLiteral(prop.initializer)) {
              const key = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : null;
              if (key) tablerMap[key] = prop.initializer.text;
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }

  if (fs.existsSync(clientIconsFile)) {
    const sf = parseTsSourceFile(clientIconsFile, fs.readFileSync(clientIconsFile, 'utf-8'));
    const visit = (node) => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
        const varName = node.name.text;
        let init = node.initializer;
        if (init && ts.isAsExpression(init)) init = init.expression;
        if (varName === 'CLIENT_ICONS' && init && ts.isArrayLiteralExpression(init)) {
          for (const el of init.elements) {
            if (ts.isStringLiteral(el)) clientIcons.push(el.text);
          }
        } else if (varName === 'CLIENT_DIRECTIONAL_ICONS' && init && ts.isArrayLiteralExpression(init)) {
          for (const el of init.elements) {
            if (ts.isStringLiteral(el)) directional.add(el.text);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }

  const all = [...new Set([...coreIcons, ...clientIcons])];
  return { coreIcons, clientIcons, all, directional: [...directional], tablerMap };
}

function readMdxAutoInjectedNames(rootDir) {
  const filePath = path.join(rootDir, 'src', 'libs', 'ui', 'mdx-components.ts');
  const set = new Set(ALL_SECTION_BLOCK_NAMES);
  if (!fs.existsSync(filePath)) return set;
  const source = fs.readFileSync(filePath, 'utf-8');
  for (const match of source.matchAll(/^\s*import\s+([A-Z][A-Za-z0-9]*)\s+from\s+'@\/components\//gm)) {
    set.add(match[1]);
  }
  return set;
}

function normalizeLookupToken(raw) {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\.astro$/i, '')
    .replace(/[^a-z0-9]/g, '');
}

function getAllEntries(rootDir = defaultRootDir) {
  const rawCatalog = buildBlocksCatalog(rootDir);
  const sectionArraySchemas = extractSectionArraySchemas(rootDir);
  const detailedSchemas = extractSectionDetailedSchemas(rootDir);
  const clientBlockSchemas = extractClientBlockSchemas(rootDir);
  const mdxAutoSet = readMdxAutoInjectedNames(rootDir);
  const modCache = new Map();

  const entries = [];
  const heroSet = new Set(HERO_BLOCK_NAMES);
  const sectionSet = new Set(STRUCTURAL_SECTION_NAMES);

  const enrichEntry = (item, library) => {
    const absPath = path.join(rootDir, item.path);
    const source = fs.existsSync(absPath) ? fs.readFileSync(absPath, 'utf-8') : '';
    const { frontmatter, template } = stripFrontmatterAndComments(source);
    const slots = extractSlotsFromTemplate(template);
    const jsdocSummary = extractJsDocSummary(frontmatter);
    const summary = CURATED_SUMMARIES[item.name] || CLIENT_SECTION_SUMMARIES[item.name] || jsdocSummary || `${item.name} component.`;

    // Extract resolved enum values and nested object/array schemas from TypeScript Props AST
    const enumMap = {};
    let extractedNested = {};
    if (fs.existsSync(absPath)) {
      const mod = getModuleMeta(absPath, modCache);
      const propsIface = mod.interfaces.get('Props');
      if (propsIface) {
        for (const member of propsIface.node.members) {
          if (!ts.isPropertySignature(member) || !member.name || !member.type) continue;
          const propName = member.name.getText(mod.sf);
          const enums = extractEnumOptionsFromTypeNode(member.type, mod, modCache, rootDir, 0);
          if (enums && enums.length > 0 && enums.length <= 16) {
            enumMap[propName] = enums;
          }
        }
      }
      if (!detailedSchemas[item.name] && !sectionArraySchemas[item.name]) {
        extractedNested = extractNestedSchemasForMod(mod, modCache, rootDir);
      }
    }

    const enrichedProps = item.props.map((p) => {
      const isShared = SHARED_SECTION_PROPS.has(p.name) && (heroSet.has(item.name) || sectionSet.has(item.name));
      const isHeroWrapper = HERO_WRAPPER_PROPS.has(p.name) && heroSet.has(item.name);
      const isImage = SECTION_IMAGE_PROP_KEYS.has(p.name) || /\b(?:Image|ContentImage|ImageMetadata)\b/.test(p.type);
      const isIcon = p.name === 'icon' || p.name.endsWith('Icon');
      return {
        ...p,
        enumValues: enumMap[p.name],
        isImage: isImage || undefined,
        isIcon: isIcon || undefined,
        group: isHeroWrapper ? 'heroWrapper' : isShared ? 'sharedSection' : 'own',
      };
    });

    const nestedSchemas = detailedSchemas[item.name] ?? sectionArraySchemas[item.name] ?? extractedNested;
    const variants = discoverVariants(item.name, enrichedProps);

    entries.push({
      name: item.name,
      library,
      path: item.path,
      absPath,
      mdxAutoInjected: mdxAutoSet.has(item.name) || library === 'client',
      composableInSections: heroSet.has(item.name) || sectionSet.has(item.name) || library === 'client',
      isHero: heroSet.has(item.name),
      summary,
      slots,
      props: enrichedProps,
      nestedSchemas,
      variants,
    });
  };

  for (const h of rawCatalog.heroes) enrichEntry(h, 'heroes');
  for (const s of rawCatalog.sections) enrichEntry(s, 'sections');
  for (const u of rawCatalog.ui) enrichEntry(u, 'ui');
  for (const c of rawCatalog.core) enrichEntry(c, 'core');
  for (const ch of rawCatalog.chrome) enrichEntry(ch, 'chrome');

  // Custom client blocks (skip built-in overrides already indexed)
  const existingNames = new Set(entries.map((e) => e.name));
  for (const [blockName, schema] of Object.entries(clientBlockSchemas)) {
    if (existingNames.has(blockName)) continue;
    const relPath = `client/blocks/${blockName}.astro`;
    entries.push({
      name: blockName,
      library: 'client',
      path: relPath,
      absPath: path.join(rootDir, relPath),
      mdxAutoInjected: true,
      composableInSections: true,
      isHero: false,
      summary: `Custom client block registered in CLIENT_BLOCKS.`,
      slots: [],
      props: schema.props.map((p) => ({ ...p, group: 'own' })),
      nestedSchemas: schema.arraySchemas ?? {},
      variants: discoverVariants(blockName, schema.props),
    });
  }

  return entries;
}

function discoverVariants(name, props) {
  const variants = new Set();
  const explicitByComponent = {
    DefaultHeader: ['responsive', 'floating', 'bar', 'minimal', 'menu', 'drawer'],
    Button: ['primary', 'secondary', 'hero', 'ghost', 'glass', 'icon', 'glow', 'link'],
    UiModal: ['default', 'confirm', 'danger', 'custom-footer'],
    Accordion: ['cards', 'flush', 'single-open', 'slot', 'hero'],
    UiAlert: ['info', 'success', 'warning', 'error', 'neutral', 'dismissible'],
    UiBadge: ['primary', 'secondary', 'accent', 'accent-solid', 'neutral', 'info', 'success', 'warning', 'error'],
    FeatureTabsSection: ['pills', 'underline'],
    SwipeableTabs: ['pills', 'underline'],
    ProcessSteps: ['cards', 'timeline'],
    ParallaxSection: ['full', 'card'],
    PromoBanner: ['hero', 'surface', 'accent'],
    CollectionBrowser: ['grid', 'gallery', 'compact'],
    LandingHeroSplit: ['split', 'centered', 'dashboard', 'cli', 'prompt', 'marquee', 'orb'],
  };

  if (explicitByComponent[name]) {
    for (const v of explicitByComponent[name]) variants.add(v);
  }

  for (const p of props) {
    if (['variant', 'headerVariant', 'layout', 'mode', 'surface'].includes(p.name) && Array.isArray(p.enumValues)) {
      for (const val of p.enumValues) {
        if (typeof val === 'string') variants.add(val);
      }
    }
  }

  return [...variants];
}

function buildEntryIndex(rootDir = defaultRootDir) {
  const entries = getAllEntries(rootDir);
  const byName = new Map(entries.map((e) => [e.name, e]));
  const byLower = new Map(entries.map((e) => [e.name.toLowerCase(), e]));
  const byNormalized = new Map(entries.map((e) => [normalizeLookupToken(e.name), e]));
  const icons = readIconsMetadata(rootDir);
  return { entries, byName, byLower, byNormalized, icons };
}

/**
 * @param {string} query
 * @param {string} [rootDir]
 * @returns {any}
 */
export function resolveComponentRef(query, rootDir = defaultRootDir) {
  const { entries, byName, byLower, byNormalized } = buildEntryIndex(rootDir);
  const trimmed = String(query ?? '').trim();
  if (!trimmed) return { entry: null, candidates: [], aliasUsed: null };

  const lower = trimmed.toLowerCase();
  const norm = normalizeLookupToken(trimmed);

  // 1. Exact or case-insensitive name match
  if (byName.has(trimmed)) {
    const entry = byName.get(trimmed);
    return { entry, candidates: [entry], aliasUsed: null };
  }
  if (byLower.has(lower)) {
    const entry = byLower.get(lower);
    return { entry, candidates: [entry], aliasUsed: null };
  }
  if (byNormalized.has(norm)) {
    const entry = byNormalized.get(norm);
    return { entry, candidates: [entry], aliasUsed: null };
  }

  // 2. Alias map match
  const aliasTarget = COMPONENT_ALIASES[lower] || COMPONENT_ALIASES[trimmed.toLowerCase()];
  if (aliasTarget && byName.has(aliasTarget)) {
    const entry = byName.get(aliasTarget);
    const siblingNames = RELATED_MAP[aliasTarget] || [];
    const siblings = siblingNames.map((n) => byName.get(n)).filter(Boolean);
    return {
      entry,
      candidates: [entry, ...siblings.filter((s) => s.name !== entry.name)],
      aliasUsed: lower,
    };
  }

  // 3. Ui-prefixed match (`modal` / `uiModal` -> `UiModal`)
  if (byNormalized.has(`ui${norm}`)) {
    const entry = byNormalized.get(`ui${norm}`);
    return { entry, candidates: [entry], aliasUsed: lower };
  }

  // 4. Ranked fuzzy match fallback
  const scored = entries
    .map((entry) => {
      const eNorm = normalizeLookupToken(entry.name);
      let score = 0;
      if (eNorm.startsWith(norm)) score += 60;
      else if (eNorm.includes(norm)) score += 40;
      else if (entry.summary.toLowerCase().includes(lower)) score += 20;
      else if (entry.props.some((p) => p.name.toLowerCase().includes(lower))) score += 10;
      return { entry, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name));

  if (scored.length === 0) {
    return { entry: null, candidates: [], aliasUsed: null };
  }

  return {
    entry: scored[0].entry,
    candidates: scored.slice(0, 6).map((s) => s.entry),
    aliasUsed: null,
  };
}

/**
 * @param {string} [library]
 * @param {{ rootDir?: string }} [options]
 * @returns {any}
 */
export function listLibraries(library, { rootDir = defaultRootDir } = {}) {
  const { entries, icons } = buildEntryIndex(rootDir);
  const libFilter = library ? String(library).trim().toLowerCase() : null;

  if (!libFilter || libFilter === 'all') {
    const counts = new Map();
    for (const e of entries) {
      counts.set(e.library, (counts.get(e.library) ?? 0) + 1);
    }

    const libraries = Object.values(LIBRARY_META).map((meta) => {
      const count = meta.id === 'icons' ? icons.all.length : (counts.get(meta.id) ?? 0);
      const samples =
        meta.id === 'icons'
          ? icons.all.slice(0, 8)
          : entries.filter((e) => e.library === meta.id).slice(0, 6).map((e) => e.name);
      return {
        ...meta,
        count,
        samples,
      };
    });

    if (!libFilter) {
      return {
        ok: true,
        mode: 'libraries',
        totalComponents: entries.length,
        totalIcons: icons.all.length,
        libraries,
      };
    }

    return {
      ok: true,
      mode: 'all',
      count: entries.length,
      items: entries.map((e) => ({
        name: e.name,
        library: e.library,
        mdxAutoInjected: e.mdxAutoInjected,
        summary: e.summary,
        variants: e.variants,
      })),
    };
  }

  if (libFilter === 'icons' || libFilter === 'icon') {
    return {
      ok: true,
      mode: 'library',
      library: 'icons',
      count: icons.all.length,
      coreCount: icons.coreIcons.length,
      clientCount: icons.clientIcons.length,
      directional: icons.directional,
      icons: icons.all,
    };
  }

  // Normalize plural/singular library names (`hero` -> `heroes`, `section` -> `sections`)
  const normalizedLib =
    libFilter === 'hero' ? 'heroes'
    : libFilter === 'section' || libFilter === 'block' || libFilter === 'blocks' ? 'sections'
    : libFilter;

  if (!LIBRARY_META[normalizedLib]) {
    return {
      ok: false,
      error: `Unknown library "${library}". Available libraries: ${Object.keys(LIBRARY_META).join(', ')}, all.`,
    };
  }

  const matched = entries.filter((e) => e.library === normalizedLib);
  return {
    ok: true,
    mode: 'library',
    library: normalizedLib,
    meta: LIBRARY_META[normalizedLib],
    count: matched.length,
    items: matched.map((e) => ({
      name: e.name,
      mdxAutoInjected: e.mdxAutoInjected,
      summary: e.summary,
      variants: e.variants,
    })),
  };
}

/**
 * @param {string} query
 * @param {{ category?: string; limit?: number; rootDir?: string }} [options]
 * @returns {any}
 */
export function searchComponents(query, { category = 'all', limit = 12, rootDir = defaultRootDir } = {}) {
  const { entries, icons } = buildEntryIndex(rootDir);
  const rawQuery = String(query ?? '').trim();
  const qLower = rawQuery.toLowerCase();
  const qNorm = normalizeLookupToken(rawQuery);
  const catFilter = String(category ?? 'all').toLowerCase();

  if (!rawQuery) {
    return listLibraries(catFilter, { rootDir });
  }

  const aliasTarget = COMPONENT_ALIASES[qLower] || COMPONENT_ALIASES[qNorm];
  const scored = [];

  for (const entry of entries) {
    if (catFilter !== 'all') {
      const normalizedCat = catFilter === 'hero' ? 'heroes' : catFilter === 'section' ? 'sections' : catFilter;
      if (entry.library !== normalizedCat) continue;
    }

    const eNorm = normalizeLookupToken(entry.name);
    let score = 0;
    const matchedOn = [];

    if (entry.name.toLowerCase() === qLower || eNorm === qNorm) {
      score += 120;
      matchedOn.push('exact');
    } else if (aliasTarget && entry.name === aliasTarget) {
      score += 105;
      matchedOn.push('alias');
    } else if (eNorm.startsWith(qNorm) && qNorm.length >= 2) {
      score += 80;
      matchedOn.push('prefix');
    } else if (eNorm.includes(qNorm) && qNorm.length >= 2) {
      score += 60;
      matchedOn.push('name');
    }

    if (entry.summary.toLowerCase().includes(qLower)) {
      score += 30;
      matchedOn.push('summary');
    }

    const matchingProps = entry.props
      .filter((p) => p.group === 'own' && p.name.toLowerCase().includes(qLower))
      .map((p) => p.name);
    if (matchingProps.length > 0) {
      score += 15 + Math.min(10, matchingProps.length * 2);
      matchedOn.push(`props:${matchingProps.slice(0, 3).join(',')}`);
    }

    if (entry.variants.some((v) => v.toLowerCase().includes(qLower))) {
      score += 18;
      matchedOn.push('variant');
    }

    if (score > 0) {
      scored.push({
        name: entry.name,
        library: entry.library,
        mdxAutoInjected: entry.mdxAutoInjected,
        summary: entry.summary,
        variants: entry.variants,
        keyProps: entry.props.filter((p) => p.group === 'own').slice(0, 6).map((p) => p.name),
        matchedOn,
        score,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const matchingIcons = icons.all.filter((ic) => ic.includes(qLower)).slice(0, 10);

  return {
    ok: true,
    query: rawQuery,
    category: catFilter,
    count: scored.length,
    results: scored.slice(0, limit).map(({ score: _s, ...rest }) => rest),
    matchingIcons,
  };
}

function buildUsageSnippet(entry, variant, format = 'mdx') {
  const resolvedVariant = variant || entry.variants[0];

  // If it's a composable block with an official YAML example, derive MDX & YAML directly
  if (CLIENT_SECTION_YAML_EXAMPLES[entry.name] && format === 'yaml') {
    return CLIENT_SECTION_YAML_EXAMPLES[entry.name];
  }

  const example = getComponentExample(entry.name, { variant: resolvedVariant, format });
  if (example.ok) {
    return example.code;
  }

  const requiredProps = entry.props.filter((p) => !p.optional && p.group === 'own');
  const propPairs = requiredProps
    .slice(0, 4)
    .map((p) => `${p.name}=${p.type.includes('boolean') ? '{true}' : p.type.includes('number') ? '{1}' : `"..."`}`);

  const attrs = propPairs.length > 0 ? ` ${propPairs.join(' ')}` : '';
  return entry.slots.length > 0
    ? `<${entry.name}${attrs}>...</${entry.name}>`
    : `<${entry.name}${attrs} />`;
}

/**
 * @param {string} name
 * @param {{ source?: boolean; format?: string; variant?: string; rootDir?: string }} [options]
 * @returns {any}
 */
export function getComponent(name, { source = false, format = 'mdx', variant, rootDir = defaultRootDir } = {}) {
  const { entry, candidates, aliasUsed } = resolveComponentRef(name, rootDir);
  if (!entry) {
    return {
      ok: false,
      error: `Component "${name}" not found. Try \`ui-kit search ${name}\` or \`ui-kit list\`.`,
    };
  }

  const astroImport = `import ${entry.name} from '@/${entry.path.replace(/^src\//, '')}';`;
  const alsoMatching = candidates.slice(1).map((c) => ({ name: c.name, library: c.library }));

  if (source) {
    const rawCode = fs.existsSync(entry.absPath) ? fs.readFileSync(entry.absPath, 'utf-8') : '';
    return {
      ok: true,
      name: entry.name,
      library: entry.library,
      aliasUsed,
      mode: 'source',
      mdxAutoInjected: entry.mdxAutoInjected,
      astroImport,
      code: rawCode,
      lineCount: rawCode ? rawCode.split(/\r?\n/).length : 0,
      alsoMatching,
    };
  }

  const snippet = buildUsageSnippet(entry, variant, format);
  return {
    ok: true,
    name: entry.name,
    library: entry.library,
    aliasUsed,
    mode: 'usage',
    format,
    mdxAutoInjected: entry.mdxAutoInjected,
    importNote: entry.mdxAutoInjected
      ? 'Auto-injected inside .mdx pages (zero import statements needed).'
      : `Import in .astro templates/layouts: \`${astroImport}\``,
    astroImport,
    variants: entry.variants,
    code: snippet,
    alsoMatching,
  };
}

/**
 * @param {string} name
 * @param {{ rootDir?: string }} [options]
 * @returns {any}
 */
export function getComponentDocs(name, { rootDir = defaultRootDir } = {}) {
  const { entry, candidates, aliasUsed } = resolveComponentRef(name, rootDir);
  if (!entry) {
    return {
      ok: false,
      error: `Component "${name}" not found. Try \`ui-kit search ${name}\`.`,
    };
  }

  const curated = CURATED_DOCS[entry.name] || {};
  const relatedNames = new Set([
    ...(RELATED_MAP[entry.name] || []),
    ...candidates.slice(1).map((c) => c.name),
  ]);
  relatedNames.delete(entry.name);

  const whereToUse =
    curated.whereToUse ||
    (entry.composableInSections
      ? 'Use directly inside `.mdx` pages (`<BlockName ... />`, no import required), frontmatter `sections: [{ block, props }]`, or `ui.homeSections` in `client/config.json`.'
      : entry.mdxAutoInjected
        ? 'Use directly inside `.mdx` pages (auto-injected, zero imports needed) or import inside `.astro` layouts and custom `client/blocks/*.astro`.'
        : entry.library === 'chrome'
          ? 'Rendered automatically by site chrome layout; customize via `client/config.json` or override in `client/templates/index.ts` (`CLIENT_LAYOUT_TEMPLATES`).'
          : `Import via \`import ${entry.name} from '@/${entry.path.replace(/^src\//, '')}';\` inside custom `.astro` templates.`);

  const sharedConventions = entry.composableInSections
    ? {
        sharedSectionProps: ['id', 'locale', 'surface (default|hero|surface|subtle)', 'backdrop (11 modes)', 'spacing (sm|md|lg)', 'contained', 'class'],
        ...(entry.isHero
          ? {
              heroProps: ['headingTag (h1|h2 auto-tracked)', 'backdrop', 'framedRails (none|dashed|solid)', 'parallaxImage', 'topBanner', 'showPreviewNav', 'compact'],
            }
          : {}),
        imagesNote: 'Pass `"src/assets/..."` or relative `"./..."` paths for automatic build-time WebP optimization.',
        localeNote: 'In `.mdx` pages, `locale` and internal `href` localization apply automatically.',
      }
    : undefined;

  const behaviorAndA11y = curated.behaviorAndA11y || [
    'Built with logical CSS properties (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`) for clean RTL/LTR mirroring.',
    'Colors resolve through semantic OKLCH design tokens paired with light/dark theme support.',
    ...(entry.isHero
      ? ['Hero blocks stay pure CSS above the fold (zero `data-trig`) to protect immediate LCP paint.']
      : []),
    ...(entry.slots.length > 0 ? [`Accepts Astro slots: ${entry.slots.join(', ')}.`] : []),
  ];

  const keyProps = entry.props
    .filter((p) => p.group === 'own')
    .slice(0, 10)
    .map((p) => {
      const opt = p.optional ? '?' : '';
      const def = p.defaultValue !== undefined ? ` = ${p.defaultValue}` : '';
      return `${p.name}${opt}: ${p.type}${def}`;
    });

  return {
    ok: true,
    name: entry.name,
    library: entry.library,
    aliasUsed,
    summary: entry.summary,
    whereToUse,
    slots: entry.slots,
    variants: entry.variants,
    keyProps,
    sharedConventions,
    behaviorAndA11y,
    related: [...relatedNames],
    nextCommands: [
      `ui-kit inspect ${entry.name}`,
      `ui-kit example ${entry.name}${entry.variants[0] ? ` --variant=${entry.variants[0]}` : ''}`,
    ],
  };
}

/**
 * @param {string} name
 * @param {{ includeShared?: boolean; rootDir?: string }} [options]
 * @returns {any}
 */
export function inspectComponentApi(name, { includeShared = false, rootDir = defaultRootDir } = {}) {
  const { entry, candidates, aliasUsed } = resolveComponentRef(name, rootDir);
  if (!entry) {
    return {
      ok: false,
      error: `Component "${name}" not found. Try \`ui-kit search ${name}\`.`,
    };
  }

  const visibleProps = includeShared
    ? entry.props
    : entry.props.filter((p) => p.group === 'own');

  const sharedPropCount = entry.props.length - entry.props.filter((p) => p.group === 'own').length;

  return {
    ok: true,
    name: entry.name,
    library: entry.library,
    aliasUsed,
    mdxAutoInjected: entry.mdxAutoInjected,
    composableInSections: entry.composableInSections,
    slots: entry.slots,
    variants: entry.variants,
    props: visibleProps.map((p) => ({
      name: p.name,
      required: !p.optional,
      type: p.type,
      ...(p.enumValues ? { enumValues: p.enumValues } : {}),
      ...(p.defaultValue !== undefined ? { defaultValue: p.defaultValue } : {}),
      ...(p.isImage ? { isImage: true } : {}),
      ...(p.isIcon ? { isIcon: true } : {}),
      ...(includeShared ? { group: p.group } : {}),
    })),
    nestedSchemas: entry.nestedSchemas,
    omittedSharedPropsCount: includeShared ? 0 : sharedPropCount,
    ...(sharedPropCount > 0 && !includeShared
      ? {
          sharedNote: `${sharedPropCount} shared section/hero props omitted (pass --include-shared to expand).`,
        }
      : {}),
    alsoMatching: candidates.slice(1).map((c) => ({ name: c.name, library: c.library })),
  };
}

const CURATED_VARIANT_EXAMPLES = {
  DefaultHeader: {
    responsive: {
      description: 'Responsive site header: horizontal links + dropdowns + CTA + search on desktop (`lg:`), automatically collapsing into `DefaultMobileDrawer` + responsive hamburger toggle on mobile/tablet.',
      code: `// 1. Configure responsive navbar + menu links in client/config.json
{
  "ui": {
    "headerVariant": "floating",
    "showLanguageSwitcher": true,
    "ctaPage": "contact",
    "navbar": {
      "maxItems": 6,
      "sticky": true
    },
    "navigation": {
      "menus": [
        {
          "id": "primary",
          "displayMode": "dropdown",
          "items": [
            { "group": "features" },
            { "group": "pricing" },
            { "contentType": "blog" },
            { "group": "about" }
          ]
        }
      ],
      "slots": {
        "header": "primary",
        "drawer": "primary"
      }
    }
  }
}

// 2. Or render / customize the responsive header & drawer in client/templates/index.ts
import Header from '@client/templates/CustomHeader.astro';
export const CLIENT_LAYOUT_TEMPLATES = { header: Header };`,
    },
    floating: {
      description: 'Floating frosted-glass pill navbar (`headerVariant: "floating"`).',
      code: `// client/config.json
{
  "ui": {
    "headerVariant": "floating",
    "surfaceStyle": "glow",
    "navbar": { "maxItems": 6, "sticky": true }
  }
}`,
    },
    bar: {
      description: 'Full-width sticky bordered bar navbar (`headerVariant: "bar"`).',
      code: `// client/config.json
{
  "ui": {
    "headerVariant": "bar",
    "surfaceStyle": "editorial-flat",
    "navbar": { "maxItems": 7, "sticky": true }
  }
}`,
    },
    minimal: {
      description: 'Lightweight minimal top bar without heavy container backdrop.',
      code: `// client/config.json
{
  "ui": {
    "headerVariant": "minimal",
    "navbar": { "maxItems": 5, "sticky": false }
  }
}`,
    },
    menu: {
      description: 'Standalone configurable navigation menu using `<NavMenu />`.',
      code: `<NavMenu menuId="primary" orientation="horizontal" displayMode="dropdown" />`,
    },
    drawer: {
      description: 'Mobile drawer layout triggered automatically by `#mobile-nav-menu` toggle in `<DefaultHeader />`.',
      code: `<!-- Rendered by Layout chrome; toggles automatically below the lg breakpoint -->
<DefaultMobileDrawer
  locale={locale}
  url={url}
  homeHref="/"
  siteName={siteName}
  drawerNav={drawerNav}
  alternates={alternates}
  brandLogo={brandLogo}
  logoAlt={logoAlt}
  showBrandText={true}
  shouldSyncAlt={false}
  showSearch={true}
/>`,
    },
  },
  Button: {
    primary: {
      description: 'Primary CTA button navigating to an internal route (auto-localized in MDX).',
      code: `<Button href="/contact/" variant="primary" icon="arrow-right">
  Get Started
</Button>`,
    },
    secondary: {
      description: 'Outlined secondary button action.',
      code: `<Button href="/pricing/" variant="secondary" size="md">
  Compare Plans
</Button>`,
    },
    hero: {
      description: 'Secondary glass-backed hero button designed for dark/colored hero surfaces.',
      code: `<Button href="/docs/" variant="hero" size="lg" icon="compass">
  Explore Architecture
</Button>`,
    },
    ghost: {
      description: 'Low-emphasis inline ghost control.',
      code: `<Button type="button" variant="ghost" size="sm">
  Cancel
</Button>`,
    },
    glass: {
      description: 'Translucent glass button with subtle border and hover lift.',
      code: `<Button href="/demo/" variant="glass" icon="player-play" iconPosition="start">
  Watch Preview
</Button>`,
    },
    glow: {
      description: 'Emphasized primary CTA with outer primary glow ring.',
      code: `<Button href="/contact/" variant="primary" glow icon="sparkles">
  Request Audit
</Button>`,
    },
    icon: {
      description: 'Icon-only accessible button control (`<IconButton>`).',
      code: `<IconButton icon="search" label="Open site search" size={18} />`,
    },
    link: {
      description: 'External link button with safe noreferrer/noopener attributes.',
      code: `<Button href="https://example.com/docs" variant="secondary" icon="external-link" external>
  Read Whitepaper
</Button>`,
    },
  },
  UiModal: {
    default: {
      description: 'Informational native `<dialog>` modal with trigger button and rich body slot.',
      code: `<UiModal
  id="project-details-modal"
  variant="default"
  triggerLabel="View Specifications"
  title="System Architecture"
  description="Summary of verified SLA and security controls."
  confirmLabel="Done"
  cancelLabel="Close"
>
  <p>Additional formatted details or checklist items inside the body slot.</p>
</UiModal>`,
    },
    confirm: {
      description: 'Confirmation dialog with success icon tone.',
      code: `<UiModal
  id="publish-modal"
  variant="confirm"
  triggerLabel="Approve Release"
  triggerVariant="primary"
  title="Confirm Publication"
  description="This update will be scheduled for deployment across all locales."
  confirmLabel="Publish"
  cancelLabel="Cancel"
/>`,
    },
    danger: {
      description: 'Destructive action confirmation dialog with error styling.',
      code: `<UiModal
  id="archive-modal"
  variant="danger"
  triggerLabel="Archive Workspace"
  title="Archive Project Data?"
  description="Archived pages remain backed up but are removed from navigation."
  confirmLabel="Archive"
  cancelLabel="Keep Active"
/>`,
    },
    'custom-footer': {
      description: 'Modal overriding footer actions via named `slot="footer"`.',
      code: `<UiModal
  id="custom-footer-modal"
  triggerLabel="Download Packet"
  title="Compliance Dossier"
  description="Select your preferred certificate bundle."
>
  <p>Includes ISO 9001 & 14001 verification documents.</p>
  <div slot="footer" class="flex items-center gap-2">
    <Button href="/downloads/iso-packet.pdf" variant="primary" size="sm">Download PDF</Button>
  </div>
</UiModal>`,
    },
  },
  Accordion: {
    cards: {
      description: 'Separated rounded disclosure cards with optional badges and first-item expanded.',
      code: `<Accordion
  variant="cards"
  openFirst
  items={[
    { title: "How is multilingual SEO handled?", content: "Canonical, hreflang, and localized URLs are generated per locale.", badge: "SEO" },
    { title: "Does it work cleanly in RTL?", content: "All spacing and arrows use CSS logical utilities and automatic RTL mirroring." },
  ]}
/>`,
    },
    flush: {
      description: 'Divided flush list inside a single bordered card.',
      code: `<Accordion
  variant="flush"
  items={[
    { title: "Implementation Timeline", content: "Standard rollout completes in 2–4 weeks." },
    { title: "Security Audits", content: "Zero runtime database or exposed client secrets." },
  ]}
/>`,
    },
    'single-open': {
      description: 'Auto-collapses open sibling items when another panel opens (`singleOpen`).',
      code: `<Accordion
  variant="cards"
  singleOpen
  openFirst
  items={[
    { title: "Phase 1: Discovery", content: "Baseline audit and content architecture." },
    { title: "Phase 2: Delivery", content: "Pre-rendered SSG build and QA gate." },
  ]}
/>`,
    },
    slot: {
      description: 'Single collapsible panel wrapping custom rich MDX/Astro slot markup.',
      code: `<Accordion title="Technical Specifications" badge="v2.4" open>
  <p>Custom rich content, code blocks, or tables nested directly inside the accordion body.</p>
</Accordion>`,
    },
    hero: {
      description: 'High-contrast surface styling tailored for dark hero bands (`surface="hero"`).',
      code: `<Accordion
  surface="hero"
  items={[
    { title: "Edge Ready", content: "Pure static HTML with sub-50ms TTFB worldwide." },
  ]}
/>`,
    },
  },
  UiAlert: {
    info: { description: 'Informational status notice.', code: `<UiAlert variant="info" title="Maintenance Window" description="Scheduled update completes cleanly with zero downtime." />` },
    success: { description: 'Success confirmation notice.', code: `<UiAlert variant="success" title="Audit Passed" description="All 12 verification checks succeeded." />` },
    warning: { description: 'Warning callout with action link.', code: `<UiAlert variant="warning" title="Draft Mode" description="Review localized slugs before publishing." action={{ label: "Open Settings", href: "/settings/" }} />` },
    error: { description: 'Error alert banner.', code: `<UiAlert variant="error" title="Validation Failed" description="Missing required description field in meta." />` },
    dismissible: { description: 'Dismissible alert card with close icon button.', code: `<UiAlert variant="neutral" dismissible title="Tip" description="Use logical CSS utilities for RTL safety." />` },
  },
  UiBadge: {
    primary: { description: 'Primary semantic tag.', code: `<UiBadge label="New Release" variant="primary" icon="sparkles" />` },
    'accent-solid': { description: 'High-contrast solid accent badge.', code: `<UiBadge label="Featured" variant="accent-solid" size="sm" />` },
    success: { description: 'Verified status badge.', code: `<UiBadge label="ISO 9001" variant="success" icon="circle-check" />` },
  },
  FeatureTabsSection: {
    pills: {
      description: 'Pill-styled horizontal interactive tab switcher.',
      code: `<FeatureTabsSection
  variant="pills"
  eyebrow="Workflow"
  heading="Explore Modules"
  tabs={[
    { label: "Plan", icon: "compass", title: "Structured Discovery", description: "Clear scope definition.", highlights: ["Site audit", "Risk matrix"] },
    { label: "Ship", icon: "rocket", title: "Verified Delivery", description: "Zero broken links.", highlights: ["Lighthouse >= 95", "Full RTL"] },
  ]}
/>`,
    },
    underline: {
      description: 'Clean underlined tab bar layout.',
      code: `<FeatureTabsSection
  variant="underline"
  eyebrow="Platform"
  heading="Core Capabilities"
  tabs={[
    { label: "Build", icon: "code", title: "Static Output", description: "Zero runtime database needed." },
    { label: "Scale", icon: "layers", title: "Multilingual", description: "Symmetric RTL and LTR routes." },
  ]}
/>`,
    },
  },
};

function convertYamlExampleToSectionObj(yamlSnippet) {
  const lines = String(yamlSnippet || '').split(/\r?\n/);
  const blockMatch = lines[0]?.match(/-\s*block:\s*(\S+)/);
  if (!blockMatch) return null;
  const block = blockMatch[1];
  const props = {};
  const bodyLines = lines.slice(1);
  let i = 0;

  // Lightweight deterministic extractor for our well-formed CLIENT_SECTION_YAML_EXAMPLES
  while (i < bodyLines.length) {
    const line = bodyLines[i];
    if (/^\s*props:\s*$/.test(line)) {
      i++;
      continue;
    }
    const propMatch = line.match(/^      ([a-zA-Z0-9_]+):\s*(.*)$/);
    if (!propMatch) {
      i++;
      continue;
    }
    const key = propMatch[1];
    const rest = propMatch[2].trim();
    if (rest) {
      try {
        if ((rest.startsWith('"') && rest.endsWith('"')) || (rest.startsWith('{') || rest.startsWith('[') || rest === 'true' || rest === 'false' || /^-?\d+(?:\.\d+)?$/.test(rest))) {
          props[key] = parseRelaxedValue(rest);
        } else {
          props[key] = rest;
        }
      } catch {
        props[key] = rest;
      }
      i++;
    } else {
      // Collect nested list (`        - ...`)
      const items = [];
      i++;
      let currentObj = null;
      while (i < bodyLines.length && /^        /.test(bodyLines[i])) {
        const subLine = bodyLines[i];
        const dashInline = subLine.match(/^        -\s+(.+)$/);
        if (dashInline) {
          const inner = dashInline[1].trim();
          if (inner.startsWith('{')) {
            items.push(parseRelaxedValue(inner));
            currentObj = null;
          } else if (inner.includes(':')) {
            const m = inner.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
            currentObj = {};
            if (m) currentObj[m[1]] = parseRelaxedValue(m[2].trim());
            items.push(currentObj);
          } else {
            items.push(parseRelaxedValue(inner));
            currentObj = null;
          }
        } else if (currentObj) {
          const kv = subLine.match(/^          ([a-zA-Z0-9_]+):\s*(.*)$/);
          if (kv) currentObj[kv[1]] = parseRelaxedValue(kv[2].trim());
        }
        i++;
      }
      props[key] = items;
    }
  }

  return { block, props };
}

function parseRelaxedValue(raw) {
  const s = String(raw ?? '').trim();
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null') return null;
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return Number(s);
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  // Convert JS/YAML inline object/array with unquoted keys to JSON
  const jsonish = s
    .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":')
    .replace(/'([^']*)'/g, '"$1"');
  try {
    return JSON.parse(jsonish);
  } catch {
    return s;
  }
}

/**
 * @param {string} name
 * @param {{ variant?: string; format?: string; rootDir?: string }} [options]
 * @returns {any}
 */
export function getComponentExample(name, { variant, format = 'mdx', rootDir = defaultRootDir } = {}) {
  const { entry, aliasUsed } = resolveComponentRef(name, rootDir);
  if (!entry) {
    return {
      ok: false,
      error: `Component "${name}" not found. Try \`ui-kit search ${name}\`.`,
    };
  }

  const requestedVariant = variant ? String(variant).trim() : undefined;
  const curatedMap = CURATED_VARIANT_EXAMPLES[entry.name];

  if (curatedMap) {
    const key =
      (requestedVariant && curatedMap[requestedVariant] ? requestedVariant : null) ||
      Object.keys(curatedMap)[0];
    const selected = curatedMap[key];
    return {
      ok: true,
      name: entry.name,
      library: entry.library,
      aliasUsed,
      variant: key,
      availableVariants: entry.variants,
      variantMatched: !requestedVariant || Boolean(curatedMap[requestedVariant]),
      format: format || 'mdx',
      description: selected.description,
      code: selected.code,
    };
  }

  // Synthesize from CLIENT_SECTION_YAML_EXAMPLES if available
  const rawYaml = CLIENT_SECTION_YAML_EXAMPLES[entry.name];
  if (rawYaml) {
    const parsedSection = convertYamlExampleToSectionObj(rawYaml);
    if (parsedSection) {
      if (requestedVariant) {
        const variantProp = entry.props.find((p) =>
          ['variant', 'layout', 'mode', 'surface'].includes(p.name)
        );
        if (variantProp) {
          parsedSection.props[variantProp.name] = requestedVariant;
        }
      }
      const code =
        format === 'yaml'
          ? rawYaml
          : serializeSectionsToMdx([parsedSection]).trim();

      return {
        ok: true,
        name: entry.name,
        library: entry.library,
        aliasUsed,
        variant: requestedVariant || entry.variants[0] || 'default',
        availableVariants: entry.variants,
        variantMatched: true,
        format,
        description: entry.summary,
        code,
      };
    }
  }

  // Fallback synthetic JSX snippet from AST props
  const sampleProps = {};
  for (const p of entry.props) {
    if (p.group !== 'own') continue;
    if (p.optional && Object.keys(sampleProps).length >= 3) continue;
    if (requestedVariant && ['variant', 'headerVariant', 'layout', 'mode'].includes(p.name)) {
      sampleProps[p.name] = requestedVariant;
    } else if (p.isIcon) {
      sampleProps[p.name] = 'sparkles';
    } else if (p.isImage) {
      sampleProps[p.name] = 'src/assets/uploads/hero.jpg';
    } else if (Array.isArray(p.enumValues) && p.enumValues.length > 0) {
      sampleProps[p.name] = p.enumValues[0];
    } else if (p.type.includes('boolean')) {
      sampleProps[p.name] = true;
    } else if (p.type.includes('number')) {
      sampleProps[p.name] = 3;
    } else {
      sampleProps[p.name] = p.name === 'href' ? '/contact/' : p.name === 'label' || p.name === 'title' ? 'Example' : 'value';
    }
  }

  const serialized = serializeSectionsToMdx([{ block: entry.name, props: sampleProps }]).trim();
  return {
    ok: true,
    name: entry.name,
    library: entry.library,
    aliasUsed,
    variant: requestedVariant || entry.variants[0] || 'default',
    availableVariants: entry.variants,
    variantMatched: true,
    format,
    description: entry.summary,
    code: entry.mdxAutoInjected
      ? serialized
      : `---\nimport ${entry.name} from '@/${entry.path.replace(/^src\//, '')}';\n---\n\n${serialized}`,
  };
}

/**
 * @param {{ kind?: string; query?: string; rootDir?: string }} [options]
 * @returns {any}
 */
export function listThemeAndIconOptions({ kind = 'all', query = '', rootDir = defaultRootDir } = {}) {
  const { icons } = buildEntryIndex(rootDir);
  const qLower = String(query ?? '').trim().toLowerCase();
  const filteredIcons = qLower ? icons.all.filter((ic) => ic.includes(qLower)) : icons.all;

  const allOptions = {
    surfaces: SURFACE_VALUES,
    backdrops: [...BACKDROP_VARIANTS],
    spacing: SPACING_VALUES,
    heroModes: [...PAGE_HERO_MODES],
    collectionHeroModes: [...COLLECTION_HERO_MODES],
    heroBackgrounds: [...HERO_BACKGROUNDS],
    heroSurfaces: [...HERO_SURFACES],
    heroLayouts: [...HERO_LAYOUTS],
    heroOverlays: [...HERO_OVERLAYS],
    headerVariants: [...HEADER_VARIANTS],
    surfaceStyles: [...SURFACE_STYLES],
    radiusPresets: [...RADIUS_PRESET_KEYS],
    motionPresets: [...MOTION_PRESET_KEYS],
    brandPresets: [...BRAND_PRESET_KEYS],
    typographyPresets: [...TYPOGRAPHY_PRESET_KEYS],
    icons: {
      total: icons.all.length,
      directional: icons.directional,
      names: filteredIcons,
    },
  };

  if (kind === 'icons') {
    return { ok: true, kind: 'icons', ...allOptions.icons };
  }
  if (kind !== 'all' && kind in allOptions) {
    return { ok: true, kind, values: allOptions[kind] };
  }
  return { ok: true, kind: 'all', ...allOptions };
}

/**
 * @param {{ sections?: any[]; mdx?: string; entryDir?: string }} input
 * @param {{ rootDir?: string }} [options]
 * @returns {any}
 */
export function validatePageSections(
  { sections, mdx, entryDir },
  { rootDir = defaultRootDir } = {}
) {
  const { entries, byName, icons } = buildEntryIndex(rootDir);
  const knownNames = new Set(entries.map((e) => e.name));
  const iconSet = new Set(icons.all);
  const errors = [];
  const warnings = [];

  let parsedSections = Array.isArray(sections) ? sections : null;
  if (!parsedSections && typeof mdx === 'string') {
    const res = parseMdxSections(mdx, knownNames);
    parsedSections = res.sections;
    if (res.hasImports) {
      warnings.push('Manual `import` lines detected inside MDX: built-in blocks & public UI primitives are auto-injected with zero imports needed.');
    }
  }

  if (!Array.isArray(parsedSections)) {
    return {
      ok: false,
      errors: ['Provide either `sections: [{ block, props }]` or `mdx: "<BlockName ... />"`.'],
      warnings: [],
    };
  }

  let h1HeroCount = 0;

  parsedSections.forEach((sec, idx) => {
    const prefix = `sections[${idx}]`;
    const blockName = String(sec?.block ?? '').trim();
    if (!blockName) {
      errors.push(`${prefix}: missing block name.`);
      return;
    }

    const entry = byName.get(blockName);
    if (!entry) {
      const suggestion = resolveComponentRef(blockName, rootDir);
      const hint = suggestion.entry ? ` Did you mean "${suggestion.entry.name}"?` : '';
      errors.push(`${prefix}: unknown component/block "${blockName}".${hint}`);
      return;
    }

    const props = sec?.props && typeof sec.props === 'object' ? sec.props : {};
    const validPropMap = new Map(entry.props.map((p) => [p.name, p]));
    const allowsWildcard = entry.props.some((p) => p.name.startsWith('[') || p.type.includes('unknown'));

    // Check required props
    for (const p of entry.props) {
      if (!p.optional && p.group === 'own' && props[p.name] === undefined && !(entry.isHero && p.name === 'headingTag')) {
        warnings.push(`${prefix} (${blockName}): prop "${p.name}" is marked required (${p.type}).`);
      }
    }

    // Track multiple unguarded H1 heroes
    if (entry.isHero) {
      const tag = props.headingTag;
      if (tag !== 'h2') h1HeroCount++;
    }

    // Check each provided prop
    for (const [k, v] of Object.entries(props)) {
      const schema = validPropMap.get(k);
      if (!schema && !allowsWildcard) {
        warnings.push(`${prefix} (${blockName}): unrecognized prop "${k}".`);
        continue;
      }

      if (schema?.enumValues && typeof v === 'string' && !schema.enumValues.includes(v)) {
        errors.push(
          `${prefix}.${k}: invalid value "${v}". Allowed: ${schema.enumValues.join(', ')}.`
        );
      }

      if (schema?.isIcon && typeof v === 'string' && v.trim() && !iconSet.has(v.trim())) {
        warnings.push(`${prefix}.${k}: icon "${v}" is not in registered SITE_ICONS (falls back to "file").`);
      }

      if (schema?.isImage && typeof v === 'string' && v.trim()) {
        if (!v.startsWith('http://') && !v.startsWith('https://') && !isExistingAssetRef(v, rootDir, entryDir)) {
          warnings.push(`${prefix}.${k}: local image asset "${v}" was not found inside workspace.`);
        }
      }

      // Check nested array object fields
      const nestedSchema = entry.nestedSchemas?.[k];
      if (nestedSchema?.fields && Array.isArray(v)) {
        const fieldMap = new Map(nestedSchema.fields.map((f) => [f.name, f]));
        v.forEach((item, itemIdx) => {
          if (!item || typeof item !== 'object') {
            errors.push(`${prefix}.${k}[${itemIdx}]: expected object item.`);
            return;
          }
          for (const f of nestedSchema.fields) {
            if (!f.optional && item[f.name] === undefined) {
              warnings.push(`${prefix}.${k}[${itemIdx}]: missing required field "${f.name}".`);
            }
          }
          for (const [ik, iv] of Object.entries(item)) {
            const fSchema = fieldMap.get(ik);
            if (!fSchema) {
              warnings.push(`${prefix}.${k}[${itemIdx}]: unrecognized field "${ik}".`);
              continue;
            }
            if (fSchema.isIcon && typeof iv === 'string' && iv.trim() && !iconSet.has(iv.trim())) {
              warnings.push(`${prefix}.${k}[${itemIdx}].${ik}: icon "${iv}" is not in registered SITE_ICONS.`);
            }
            if (fSchema.isImage && typeof iv === 'string' && iv.trim() && !iv.startsWith('http') && !isExistingAssetRef(iv, rootDir, entryDir)) {
              warnings.push(`${prefix}.${k}[${itemIdx}].${ik}: local image "${iv}" not found.`);
            }
          }
        });
      }
    }
  });

  if (h1HeroCount > 1) {
    warnings.push(`Multiple Hero blocks (${h1HeroCount}) default to <h1>; set headingTag: "h2" on secondary heroes when rendering outside automatic PageView/MDX sequential tracking.`);
  }

  return {
    ok: errors.length === 0,
    checkedCount: parsedSections.length,
    errors,
    warnings,
  };
}

# Page Composition, Blocks & `client/` Extensions

Pages default to `hero: "none"` and `container: "canvas"`. Compose pages declaratively using `docs/BLOCKS-REFERENCE.md` without reading core views, layouts, or components.

## 1. Page Frontmatter & Declarative `sections:`

Page files live at `src/content/pages/<group>/<locale>.mdx`:

| Key | Type / Default | Notes |
| :--- | :--- | :--- |
| `title` | `string` (required) | Page title & SEO title |
| `slug` | `string` (required) | Use `""` for homepage; nested paths like `"services/consulting"` supported |
| `description` | `string` | Unique meta description (required for clean handoff) |
| `image` | `string` | `"src/assets/..."` or `"./cover.jpg"` for build-time WebP + OG fallback |
| `hero` | `"none" \| "minimal" \| "default"` (`"none"`) | `"none"` lets a Hero block inside `sections:` own the page `<h1>` |
| `container` | `"canvas" \| "contained" \| "prose"` (`"canvas"`) | `"canvas"` is full-bleed; `"contained"`/`"prose"` wrap MDX body |
| `flushTop` | `boolean` (`false`) | Set `true` when the first block is a full-bleed Hero |
| `template` | `string` | `"home"` or a key registered in `client/templates/index.ts` |
| `sections` | `Array<{ block, props }>` | Ordered list of blocks from `docs/BLOCKS-REFERENCE.md` |
| `draft` | `boolean` (`false`) | Draft entries are excluded from production builds |
| `noindex` | `boolean` (`false`) | Excludes page from indexing and Pagefind |

### Example Composable Homepage (`src/content/pages/home/en.mdx`)
```yaml
---
title: "Precision Industrial Automation"
description: "Turnkey control and monitoring systems."
slug: ""
template: "home"
hero: "none"
container: "canvas"
flushTop: true
sections:
  - block: LandingHeroSplit
    props:
      eyebrow: "ISO Certified"
      title: "Engineered for"
      titleAccent: "Reliability"
      image: "src/assets/uploads/hero.jpg"
      imageAlt: "Control room"
      primaryCta: { label: "Request Quote", href: "/contact/" }
  - block: FeatureCardGrid
    props:
      surface: "surface"
      heading: "Core Services"
      columns: 3
      items:
        - { icon: "layers", title: "Architecture", description: "Modular PLC & SCADA design." }
  - block: ContactSplitSection
    props:
      surface: "default"
      heading: "Request Proposal"
      formKey: "quote"
      showPhone: true
      showCompany: true
  - block: CtaBanner
    props:
      surface: "hero"
      title: "Ready to Modernize?"
      primaryCta: { label: "Contact Us", href: "/contact/" }
---
```

**Homepage note:** When `src/content/pages/home/<locale>.mdx` uses `template: "home"`, frontmatter `sections:` renders first; if omitted, `ui.homeSections` from `client/config.json` renders instead, followed by any MDX body (so you can append `<CollectionBrowser />` or interactive showcases below `sections:`). Use per-locale `sections:` in `home/<locale>.mdx` for multilingual copy, or `ui.homeSections` for single-language sites.

### Composition Guardrails
- **Single `<h1>`**: Every page must emit exactly one `<h1>`. The first Hero block in `sections:` automatically renders `<h1>` and subsequent Hero blocks render `<h2>` (unless `hero: "minimal"` or `"default"` already emits `<h1>`).
- **Surface Rhythm**: Alternate `surface: "default"` with `"surface"` or `"subtle"` across consecutive sections; use `surface: "hero"` for high-contrast CTAs.
- **Images**: Store assets in `src/assets/` (`"src/assets/uploads/..."`, `"src/assets/content/..."`) or beside the `.mdx` file (`"./photo.jpg"`) for automatic WebP optimization. Always provide descriptive `imageAlt`.
- **Nested Usage**: Pass `contained: true` when rendering a section block inside a `container: "contained"` page.

## 2. Embedding `<CollectionBrowser />` & Showcases

Embed any enabled collection (`blog`, `projects`, or `content.types.<id>`) inside MDX or a `client/templates/*.astro` file with built-in search, filters, and pagination:

```mdx
import CollectionBrowser from "@/components/CollectionBrowser.astro";

<CollectionBrowser
  collection="projects"
  columns={3}
  perPage={6}
  initialFilters={{ categories: ["industrial"] }}
  lockedFilters={["categories"]}
  contained
/>
```
Pass `lockedFilters={true}` to lock all `initialFilters`, or an array of field keys (e.g. `['categories']`, `['query']`) to build pre-filtered landing sections. You can also embed the 4 interactive showcases (`BentoGrid`, `LatestPostsCarousel`, `SwipeableTabs`, `TestimonialMarquee`) from `@/components/<Name>.astro`. See `docs/BLOCKS-REFERENCE.md` for all props.

## 3. Client Extension Hooks

Inject shared chrome or per-collection UI without editing core layouts or views:

- **`client/LayoutHooks.astro`** (`slot: 'head' | 'top-banner' | 'brand-badge' | 'header-actions' | 'footer-top' | 'footer-bottom'`, `locale`, `url`):
  ```astro
  {slot === 'header-actions' && <Button href={localizeHref('/portal/', locale)} size="sm">Portal</Button>}
  ```
- **`client/CollectionHooks.astro`** (`hook: 'before-content' | 'after-content' | 'after-entry' | 'sidebar' | 'before-index' | 'after-index'`, `collection`, `view: 'entry' | 'index' | 'page'`, `locale`, `url`, `entry?`):
  ```astro
  {hook === 'after-entry' && collection === 'blog' && <NewsletterBanner locale={locale} surface="surface" />}
  ```

## 4. Custom Templates (`client/templates/index.ts`)

Only create custom `.astro` templates when declarative `sections:` and hooks cannot achieve a layout:

1. Create `client/templates/<MyTemplate>.astro`.
2. Register in `client/templates/index.ts`:
   - `CLIENT_PAGE_TEMPLATES`: `{ myLanding: MyLanding }` → reference `template: "myLanding"` in page frontmatter. Receives `{ entry, locale, alternates, url, schema, ogContext }`.
   - `CLIENT_COLLECTION_TEMPLATES`: keys `"<collection>:entry"`, `"<collection>"`, `"<collection>:index"`, or a custom `entry.data.template` name.
     - Entry templates receive `{ collection, view: 'entry', contentType, entry, Content, locale, alternates, url, schema, ogContext, breadcrumbs }`.
     - Index templates receive `{ collection, view: 'index', contentType, locale, alternates, switcherAlternates, url, page, totalPages, perPage, schema, ogContext, breadcrumbs }`.
3. Custom page template wrapper example:
   ```astro
   ---
   import BaseLayout from '@/layouts/BaseLayout.astro';
   import Button from '@/components/ui/Button.astro';
   import Icon from '@/components/ui/Icon.astro';
   import { localizeHref } from '@/i18n/paths';
   import * as m from '@/paraglide/messages';
   const { entry, locale, alternates, url, schema, ogContext } = Astro.props;
   ---
   <BaseLayout title={entry.data.title} description={entry.data.description} image={entry.data.image} {ogContext} {schema} {locale} {url} {alternates} flushTop canvas>
     <section class="layout-container py-16">
       <h1>{entry.data.title}</h1>
       <Button href={localizeHref('/contact/', locale)}>{m.nav_contact({}, { locale })}</Button>
     </section>
   </BaseLayout>
   ```
   Public UI helpers available under `@/components/ui/`: `Button`, `IconButton`, `Icon`, `ResponsiveImage`, `Card`, `UiBadge`, `SectionHeader`, `UiAlert` (props summarized in `docs/BLOCKS-REFERENCE.md`).

## 5. Motion, Performance & Script Rules (Custom Markup Only)

- Add `data-trig-once="true"` on custom `[data-trig]` and `[data-trig-stagger]` elements; use `.trig-delay-100`..`.trig-delay-1000` (never `data-trig-delay`) and logical `data-trig-direction="start" | "end"`.
- Put hover `transition` classes on inner child wrappers, never directly on `[data-trig]` roots.
- Default below-the-fold images to `loading="lazy"`; use `.hero-glow-primary` / `.hero-glow-accent` instead of `blur-2xl`/`blur-3xl`.
- Guard `astro:page-load` script listeners with `if (el.dataset.bound === 'true') return; el.dataset.bound = 'true';`. Never import `@/libs/config/app` inside browser `<script>`s (use `@/libs/config/client` if needed).
- When custom client scripts dynamically append or filter `[data-trig]` elements, call `refreshChronoTrig()` or `replayStaggerGrid(grid)` from `@/scripts/chronotrig`.

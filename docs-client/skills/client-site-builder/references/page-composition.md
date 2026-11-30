# Page Composition, Blocks & `client/` Hooks

Pages default to `hero: "none"` and `container: "canvas"`, giving full control over full-bleed bands without modifying core `src/views/` or `src/layouts/`.

## 1. Declarative Pages (`sections` / `ui.homeSections`)

Compose pages using `sections: [{ block, props }]` in `src/content/pages/<group>/<locale>.mdx` — or via `ui.homeSections` in `client/config.json` for the homepage:

```yaml
---
title: "Precision Industrial Automation"
description: "Turnkey control and monitoring systems."
slug: "home"
hero: "none"
container: "canvas"
flushTop: true
sections:
  - block: LandingHeroSplit
    props:
      eyebrow: "ISO Certified"
      title: "Engineered for"
      titleAccent: "Reliability"
      image: "./hero.jpg"
      imageAlt: "Control room"
      primaryCta: { label: "Request Quote", href: "/contact/" }
  - block: FeatureCardGrid
    props:
      surface: "surface"
      heading: "Core Services"
      columns: 3
      items:
        - { icon: "layers", title: "Architecture", description: "Modular PLC & SCADA design." }
  - block: CtaBanner
    props:
      surface: "hero"
      title: "Ready to Modernize?"
      primaryCta: { label: "Contact Us", href: "/contact/" }
---
```

Consult `docs/BLOCKS-REFERENCE.md` for all **7 Hero blocks**, **22 Structural Sections**, exact prop types, nested item fields, and copy-paste YAML examples.

### Composition Guardrails
- **Single `<h1>`**: Every page must emit exactly one `<h1>`. `SectionComposer` assigns `h1` to the first Hero block and `h2` to subsequent Hero blocks automatically (unless `hasPageH1` is already true, e.g., when using `hero: "minimal"` or `hero: "default"`).
- **Surface Rhythm**: Alternate `surface: "default"` with `"surface"` or `"subtle"` across consecutive sections; use `surface: "hero"` for high-contrast CTAs.
- **Image Paths**: Put local images beside the `.mdx` file and pass `"./photo.jpg"`, or store brand/shared assets in `src/assets/` (`"src/assets/uploads/..."`, `"src/assets/brand/..."`) so Astro optimizes them to WebP during `npm run build`. Always set descriptive `imageAlt`.
- **Nested Usage**: When placing a section block inside a `container: "contained"` page, pass `contained: true`.

## 2. Embedding `<CollectionBrowser />`

Embed any enabled collection (`blog`, `projects`, or custom `content.types.<id>`) inside MDX or a `client/templates/*.astro` file:

```mdx
import CollectionBrowser from "@/components/CollectionBrowser.astro";

<CollectionBrowser collection="projects" columns={3} contained />
```

## 3. Custom Client Hooks (`client/LayoutHooks.astro` & `client/CollectionHooks.astro`)

Inject custom chrome or per-entry UI without touching `src/layouts/BaseLayout.astro` or `src/views/*.astro`:
- `client/LayoutHooks.astro` slots: `"head"`, `"top-banner"`, `"brand-badge"`, `"header-actions"`, `"footer-top"`, `"footer-bottom"`.
- `client/CollectionHooks.astro` slots: `"before-content"`, `"after-content"`, `"after-entry"`, `"sidebar"`, `"before-index"`, `"after-index"`.

## 4. Custom Templates (`client/templates/index.ts`)

If a page or collection entry needs custom Astro markup beyond declarative `sections`:
1. Create `client/templates/<MyTemplate>.astro`.
2. Register it in `CLIENT_PAGE_TEMPLATES` or `CLIENT_COLLECTION_TEMPLATES` inside `client/templates/index.ts`.
3. Reference `template: "<MyTemplate>"` in the entry's MDX frontmatter.

### Custom External Forms in Client Templates
For bespoke client forms (e.g. quote, booking, onboarding), define `api.endpoints.<key>` & `api.redirects.<key>` in `client/config.json` and post directly using `submitExternalForm()` + `CLIENT_API_CONFIG` (browser-safe zero-Zod SSOT config) alongside `resolveConfiguredFormEndpoint()`, `resolvePostSubmitRedirect()`, and `dispatchFormConversion()` from `src/libs/api/client.ts`.

## 5. ChronoTrig Motion & Performance Rules in Custom Markup

- Always add `data-trig-once="true"` on custom `[data-trig]` and `[data-trig-stagger]` elements.
- Use additive `.trig-delay-100`..`.trig-delay-1000` classes (never `data-trig-delay`).
- Use logical horizontal directions: `data-trig-direction="start"` or `"end"`.
- Put hover `transition` classes on inner child wrappers, never directly on `[data-trig]` roots.
- Default below-the-fold `<Image>` tags to `loading="lazy"`; avoid `blur-2xl`/`blur-3xl` glow classes (use `.hero-glow-primary` / `.hero-glow-accent`).
- Guard client scripts on `astro:page-load` with `if (el.dataset.bound === 'true') return; el.dataset.bound = 'true';`.

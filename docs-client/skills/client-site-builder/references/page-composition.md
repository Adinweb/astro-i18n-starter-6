# Page Composition, Blocks & `client/` Extensions

Pages default to `hero: "none"` and `container: "canvas"`, giving full control over full-bleed bands without touching core layouts or views.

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
  - block: CtaBanner
    props:
      surface: "hero"
      title: "Ready to Modernize?"
      primaryCta: { label: "Contact Us", href: "/contact/" }
---
```

Consult `docs/BLOCKS-REFERENCE.md` for all **7 Hero blocks**, **22 Structural Sections**, exact props, nested item fields, and YAML examples. **Never open `.astro` files under `src/`**.

### Composition Rules
- **Single `<h1>`**: Every page must emit exactly one `<h1>`. The first Hero block in `sections:` renders as `<h1>` automatically and subsequent Heroes as `<h2>` (unless `hero: "minimal"` or `"default"` already emits the page `<h1>`).
- **Surface Rhythm**: Alternate `surface: "default"` with `"surface"` or `"subtle"` across consecutive sections; use `surface: "hero"` for high-contrast CTAs.
- **Image Paths**: Store all images under `src/assets/` (`"src/assets/uploads/..."`, `"src/assets/content/..."`) for build-time WebP optimization. Always provide descriptive `imageAlt`.
- **Nested Usage**: Inside a `container: "contained"` page, pass `contained: true` to section blocks.
- **Multi-Purpose Inquiry Forms**: Reuse `ContactSplitSection` (or `ContactForm` in MDX/templates) for quote, demo, or consultation forms via `formKey`, `source`, `showTopic`, `showPhone`, `showCompany`, `showBudget`, `submitLabel`, and `redirectTo`.

## 2. Embedding `<CollectionBrowser />`

Embed any enabled collection (`blog`, `projects`, or custom `content.types.<id>`) in MDX or `client/templates/*.astro`:

```mdx
import CollectionBrowser from "@/components/CollectionBrowser.astro";

<CollectionBrowser
  collection="projects"
  columns={3}
  initialFilters={{ categories: ["enterprise"] }}
  lockedFilters={["categories"]}
  syncUrl={false}
  contained
/>
```
- `initialFilters`: `{ query?, categories?, tags?, fields?: Record<string, string | string[] | { min?, max? }> }`
- `lockedFilters`: `true` (locks search + all filters) or array of field names / `"query"` / `"categories"` / `"tags"`.

## 3. Custom Client Hooks (`client/LayoutHooks.astro` & `client/CollectionHooks.astro`)

Inject custom slots without modifying core files:
- `client/LayoutHooks.astro` slots: `"head"`, `"top-banner"`, `"brand-badge"`, `"header-actions"`, `"footer-top"`, `"footer-bottom"`.
- `client/CollectionHooks.astro` slots: `"before-content"`, `"after-content"`, `"after-entry"`, `"sidebar"`, `"before-index"`, `"after-index"`.

## 4. Custom Templates (`client/templates/index.ts`)

When a page or collection entry needs bespoke Astro markup beyond `sections:`:
1. Create `client/templates/<MyTemplate>.astro`.
2. Register it in `CLIENT_PAGE_TEMPLATES` or `CLIENT_COLLECTION_TEMPLATES` in `client/templates/index.ts`.
3. Set `template: "<MyTemplate>"` in the entry's MDX frontmatter.

Use documented UI helpers directly (do not read their source files):
```ts
import Button from '@/components/ui/Button.astro';
import Icon from '@/components/ui/Icon.astro';
import IconButton from '@/components/ui/IconButton.astro';
import ContactForm from '@/components/ContactForm.astro';
```
Prefer `<ContactForm embedded formKey="..." showPhone showCompany showBudget />` for bespoke inquiry forms. If writing a fully custom JS form, submit via `submitConfiguredForm(formKey, { locale, fields, honeypot, turnstileToken })` imported from `@/libs/api/client` (never inspect `src/libs/api/client.ts`).

## 5. ChronoTrig Motion & Performance Rules in `client/`

- Always add `data-trig-once="true"` on custom `[data-trig]` and `[data-trig-stagger]` elements.
- Use additive `.trig-delay-100`..`.trig-delay-1000` classes (never `data-trig-delay`).
- Use logical horizontal directions: `data-trig-direction="start"` or `"end"`.
- Put hover `transition` classes on inner child wrappers, never directly on `[data-trig]` roots.
- Default below-the-fold images to `loading="lazy"`; avoid `blur-2xl`/`blur-3xl` glow classes (use `.hero-glow-primary` / `.hero-glow-accent`).
- Guard client scripts on `astro:page-load` with `if (el.dataset.bound === 'true') return; el.dataset.bound = 'true';`.

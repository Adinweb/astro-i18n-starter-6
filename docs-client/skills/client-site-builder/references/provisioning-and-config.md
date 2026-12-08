# Provisioning & Client Configuration

All configuration overrides live in `client/config.json` (developer/CLI) and `client/cms.json` (Pages CMS Layer 3). **Never read or edit `app.config.json`.**

## 1. One-Shot Provisioning (`site:reset`, `site:apply`, `client:bootstrap`)

Reset starter demo content first:
```bash
npm run site:reset -- --clean-starter --yes
# Extra flags: --keep-nav | --clean-nav, --keep-client-code (keeps client/blocks, templates, styles.css & hooks), --clean-uploads, --clean-messages, --clean-aistudio, --backup
```

Apply a complete JSON spec in one shot (pass `--skip-assets` while iterating, `--clear-cms` if `client/cms.json` shadows `client/config.json`, `--json` for machine output):
```bash
npm run site:apply -- --spec=site-spec.json --dry-run
npm run site:apply -- --spec=site-spec.json
```
Or run interactive/CLI alternatives: `npm run client:bootstrap`, `npm run site:wizard`, `npm run site:init`, or live Dev Studio at `/__studio/` while running `npm run dev`.

### Complete `site-spec.json` / `client/config.json` Reference

```json
{
  "blueprint": "corporate",
  "site": {
    "name": "Client Brand",
    "localizedNames": { "en": "Client Brand", "fa": "برند مشتری" },
    "shortName": "Client",
    "description": "One-sentence site summary.",
    "author": "Client Editorial Team",
    "contactEmail": "hello@client-domain.com",
    "robotsPolicy": "index",
    "socialImage": { "path": "src/assets/og-default.png", "width": 1200, "height": 630 }
  },
  "brand": {
    "preset": "cobalt",
    "socialCardMode": "branded",
    "defaultTheme": "system",
    "logo": { "light": "src/assets/brand/logo.svg", "alt": "Client Brand", "showText": true }
  },
  "locale": {
    "typography": {
      "en": { "bodyPreset": "jakarta", "letterSpacing": "natural", "lineHeight": 1.6 },
      "fa": { "bodyPreset": "vazirmatn", "letterSpacing": "zero", "lineHeight": 1.75 }
    }
  },
  "business": {
    "type": "Organization",
    "legalName": "Client Legal Name",
    "phone": "+98 21 8800 1200",
    "city": "Tehran",
    "country": "IR"
  },
  "ui": {
    "ctaPage": "contact",
    "showLanguageSwitcher": true,
    "homeSections": []
  }
}
```

Valid fields & enums (no need to read core schema files):
- `blueprint`: `"corporate" | "agency" | "portfolio" | "medical" | "catalog" | "legal"` (auto-configures theme preset, fonts, blog/projects toggles, and domain `content.types`).
- `site`: `name`, `localizedNames`, `shortName`, `description`, `author`, `authors` (`{ [id]: { name, jobTitle?, description?, url?, sameAs?, image? } }`), `contactEmail`, `robotsPolicy` (`"index" | "staging-noindex"`), `socialImage` (string `"src/assets/..."` or `"/..."` or `{ path, width, height }`), `socialImageWidth`/`socialImageHeight` (`site:apply` shorthand), `url` (optional validation-only field in `site-spec.json`; omit in `client/config.json` — canonical origin comes from `SITE_URL` in `.env`).
- `brand`: `preset` (`"indigo"|"cobalt"|"emerald"|"amber"|"slate"|"rose"`), `radiusPreset` (`"pill"|"soft"|"sharp"`), `strictBrandColor` (`boolean`, keeps exact light-mode brand lightness while auto-selecting contrast-safe `-fg` ink), `surfaces` (`{ light?: SurfaceMap, dark?: SurfaceMap }` overriding `bg`, `surface`, `surfaceHover`, `fg`, `muted`, `border`, `heroBase` with auto-matched `--theme-glass*`), `socialCardMode` (`"branded"|"artwork"|"default"`), `defaultTheme` (`"system"|"light"|"dark"`), `primaryColor`, `accentColor`, `themeColor`, `darkThemeColor`, `backgroundColor` (`#RRGGBB`), `ogFontPath`, `appleTouchIcon` (`"file.png"` or `{ file, size }`), `icons` (`[{ file, size, purpose? }]`), `logo` (`{ light, dark?, alt?, width?, height?, showText?, adaptiveDarkBacking?: "none"|"auto", byLocale?: { [loc]: { light?, dark?, alt?, width?, height? } } }`). Per-locale typography (`bodyPreset`, `displayPreset?`, `weights`, `italic`, `opsz`, `lineHeight`, `letterSpacing`: `"zero"|"natural"`, `ogFontPath?`) lives in `client/locales.json` (`locale.typography[loc]` in `site-spec.json`), supporting `"system"`, `"jakarta"`, `"manrope"`, `"outfit"`, `"editorial"`, `"vazirmatn"`, `"noto-arabic"`, `"iransans"`, `"yekan-bakh"`, `"peyda"`. Setting `primaryColor`/`accentColor` automatically generates light & dark OKLCH CSS variables and WCAG-accessible foreground tokens (`*-fg`) in `BaseLayout`—do **not** duplicate manual palette math. Production builds bundle only active locale presets (pass `DEV_ALL_FONTS=true` in `dev` if live-previewing all presets; `bunfig.toml` configures `linker = "hoisted"` for Bun users). Run `npm run assets:generate -- --brand-only` after changing logo/colors to regenerate favicons, PWA icons & OG defaults.
- `business`: `type` (`"Organization"|"LocalBusiness"|"ProfessionalService"|"MedicalBusiness"|"Store"`), `legalName`, `phone`, `whatsapp`, `telegram`, `address`, `city`, `country`, `workingHours`, `mapEmbedUrl`, `geo` (`{ lat, lng }`).
- `social`: `github`, `twitter`, `linkedin`, `instagram`, `telegram`.
- `ui`: `ctaPage`, `headerVariant` (`"floating"|"bar"|"minimal"`), `surfaceStyle` (`"glow"|"editorial-flat"`), `motionPreset` (`"editorial"|"snappy"|"calm"|"none"`), `showSearch`, `showThemeToggle`, `showLanguageSwitcher`, `showTopLoadingBar`, `stickyHeader`, `topBanner`, `navbar`, `quickContact`, `motion`, `navigation`, `homeSections` (accepts built-in block names + any custom keys exported in `CLIENT_BLOCKS` inside `client/blocks/index.ts`).
- `blog`: `{ postsPerPage, showReadingTime, showTableOfContents, showRelatedPosts }`.
- `analytics`: `ga4Id`, `gtmId`, `plausibleDomain`, `plausibleSrc`, `umamiWebsiteId`, `umamiSrc`, `clarityId`, `requireConsent`, `consentMode`, `allowCookielessWithoutBanner`.
- `cookies`: `enabled`, `consentVersion` (int), `storageKey`, `expirationDays` (1–400).
- `api`: `provider` (`"custom"|"web3forms"|"formspree"|"basin"|"webhook"`), `baseUrl`, `accessKey`, `turnstileSiteKey`, `timeoutMs` (1000–60000), `requirePrivacyConsent`, `endpoints` (`{ contact, newsletter, [formKey]: string }`), `redirects` (`{ contact, newsletter, [formKey]: string }`), `topics` (`[{ value, label?, labels? }]`).
- `redirects`: `[{ from: "/old/*", to: "/new/:splat", status: 301 | 302 }]`.
- `content`: `{ types: { pages?, blog?, projects?, [customKey]: ... } }` (built-in `blog`/`projects` can be toggled via `enabled: false`, extended with extra `fields` including `{ group?, groupLabels?, icon?, highlight? }` for `<CollectionBrowser>`/`CollectionEntryView` dashboard cards, or customized via `hero: { index?: HeroSlot, entry?: HeroSlot }` where each slot configures `mode: "default"|"minimal"|"split"|"none"`, `background: "image-blur"|"image"|"backdrop"|"geometric"|"none"`, `backdrop: "glow"|"grid"|"dots"|"orbital"|"wash"|"noise"|"net"|"aurora"|"stripes"|"spotlight"|"none"`, `surface: "hero"|"default"|"surface"|"subtle"`, `overlay: "hero"|"gradient"|"dark"|"subtle"`, `icon`, and `image`).
  Example — override default top-band backdrop & fallback photo globally in `client/config.json` without editing `src/`:
  ```json
  "content": {
    "types": {
      "pages": { "hero": { "entry": { "mode": "default", "backdrop": "aurora", "surface": "hero" } } },
      "blog": {
        "hero": {
          "index": { "mode": "split", "backdrop": "grid", "surface": "surface", "image": "src/assets/uploads/blog-hero.webp" },
          "entry": { "mode": "default", "background": "image", "overlay": "gradient" }
        }
      }
    }
  }
  ```
  Note: Static `pages` read `hero.entry`; setting `backdrop` (other than `"none"`) or `mode: "split"` automatically switches `background` to `"backdrop"` unless `background` is set explicitly, and `hero.*.image` overrides the default core fallback photo.
- `site:apply`-only root keys: `pages`, `entries`, `messages`, `locale` (`{ defaultLocale, solo, deleteContent, allowDraft }`).
- **Multilingual Config Hooks**: Always populate localized config maps when building multilingual sites: `site.localizedNames`, `brand.logo.byLocale`, `ui.navigation.pages[].labels`, `ui.navigation.footerColumns[].titles`, `ui.navigation.menus[].titles` / `items[].labels`, `ui.topBanner.*ByLocale`, `api.topics[].labels`, and `content.types.<key>.{labels, descriptions, search.placeholder}`.
- **Layer 3 (`client/cms.json`)**: Overrides `client/config.json` with automatic sanitization of blank/incomplete CMS fields (`geo`, `redirects`, empty locale strings). If `client/cms.json` shadows values you intend to control from `client/config.json`, pass `--clear-cms` to `site:apply` or empty `client/cms.json` (`{}`).

## 2. Config-First Navigation (`ui.navigation` + `client/navigation.ts`)

Declare pages, footer columns, and multi-level menus in `client/config.json`:
```json
{
  "ui": {
    "ctaPage": "contact",
    "navigation": {
      "pages": [
        { "group": "services", "icon": "sparkles", "labels": { "en": "Services", "fa": "خدمات" } }
      ],
      "footerColumns": [
        {
          "key": "company",
          "titles": { "en": "Company", "fa": "شرکت" },
          "items": [{ "group": "about" }, { "group": "contact" }]
        }
      ]
    }
  }
}
```
- For custom menu trees, define `ui.navigation.menus` (`[{ id, title?, titles?, displayMode: "dropdown"|"list", items: [{ id?, key?, group?, contentType?, href?, external?, icon?, label?, labels?, childrenDisplay?: "inherit"|"dropdown"|"list", children?: [] }] }]`) and bind `ui.navigation.slots` (`header`, `headerDisplayMode`, `drawer`, `drawerDisplayMode`, `footer` as string or `{ id, displayMode }`, `footerDisplayMode`, `footerMode: "append"|"replace"`, `legal`).
- `ui.ctaPage` hides automatically if that page group is unpublished.
- If programmatic nav logic is needed in `client/navigation.ts`, export `CLIENT_PAGE_ITEMS`, `getClientPrimaryExtras(ctx)`, `getClientFooterColumns(ctx)`, and `getClientLegalNavigation(ctx)` (`ctx` provides `{ locale, currentUrl, isActive }`).

## 3. Top Banner, Navbar, Quick Contact & Global Motion (`ui.motion`)

- `ui.topBanner`: `enabled`, `id`, `variant` (`"primary"|"hero"|"surface"|"accent"|"info"|"warning"`), `icon`, `heightPx` (24–160), `badge`/`badgeByLocale`, `message`/`messageByLocale`, `ctaLabel`/`ctaLabelByLocale`, `ctaHref`/`ctaHrefByLocale`, `external`, `dismissible`, `dismissMode` (`"session"|"persistent"`), `dismissTtlDays` (1–365), `dismissVersion` (int), `startsAt`/`endsAt` (ISO date/datetime), `excludePaths` (`string[]`), `items[]`.
- `ui.navbar`: `{ initialTopOffset, stickyScrollThreshold, stickyTopOffset, autoBannerOffset, manualBannerOffset }`.
- `ui.quickContact`: `{ enabled, mobileOnly, channels: ["phone", "whatsapp", "telegram"] }` — pulls handles from `business` and auto-hides when drawers/modals/cookie banner open.
- `ui.motionPreset` & `ui.motion` (drives ChronoTrig CSS variables & Lenis site-wide — pick `"editorial" | "snappy" | "calm" | "none"` via `ui.motionPreset` or fine-tune individual fields below instead of writing custom CSS transitions or installing external scroll/animation packages):
  ```json
  "ui": {
    "motion": {
      "revealDelayMs": 0,
      "revealDurationMs": 1600,
      "revealDistancePx": 56,
      "revealSmallDistancePx": 18,
      "revealEasing": "cubic-bezier(0.16, 1, 0.3, 1)",
      "staggerStepMs": 80,
      "staggerMode": "linear",
      "rootMargin": "0px 0px -8% 0px",
      "mobileBehavior": "lightweight",
      "smoothScroll": false,
      "smoothScrollLerp": 0.125
    }
  }
  ```
  `mobileBehavior` supports `"lightweight"` (replaces heavy blur filters on phones while keeping reveals crisp), `"disable"` (flattens reveals on mobile), or `"full"`. `smoothScroll` defaults to `false` for peak desktop Lighthouse TBT (set `true` to enable desktop-only lazy Lenis smooth scrolling), and `prefers-reduced-motion` is honored automatically.

## 4. Serverless Forms, Analytics & `.env`

- Never add SSR routes or backend code. Configure `.env` (from `.env.example`):
  `SITE_URL`, `STAGING_NOINDEX`, `PUBLIC_API_PROVIDER`, `PUBLIC_API_BASE_URL`, `PUBLIC_CONTACT_API_URL`, `PUBLIC_NEWSLETTER_API_URL`, `PUBLIC_TURNSTILE_SITE_KEY`, `PUBLIC_WEB3FORMS_KEY`.
- Multi-form support: define `api.endpoints.<formKey>` and `api.redirects.<formKey>` in `client/config.json`, then pass `formKey="<formKey>"` on `ContactSplitSection` (with optional `showPhone`, `showCompany`, `showBudget`, `showTopic`). If unconfigured, forms fall back cleanly to `site.contactEmail` `mailto:`.
- `AnalyticsScripts` is consent-gated by `CookieConsent` unless `analytics.requireConsent: false` or `analytics.allowCookielessWithoutBanner: true` (Plausible/Umami). If `cookies.enabled: false`, tags stay blocked unless one of those two flags is set.
- Keep `site.description` in `client/config.json` aligned with `site_description` in `client/messages/<defaultLocale>.json`.
- Remove `STAGING_NOINDEX=true` and `site.robotsPolicy: "staging-noindex"` before final delivery (`doctor:handoff` blocks shipping if active).

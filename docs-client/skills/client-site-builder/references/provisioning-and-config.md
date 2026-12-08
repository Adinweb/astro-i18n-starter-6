# Provisioning & Client Configuration

All configuration overrides live in `client/config.json` (developer/CLI) and `client/cms.json` (Pages CMS Layer 3). **Never read or edit `app.config.json`.**

## 1. One-Shot Provisioning (`site:reset`, `site:apply`, `client:bootstrap`)

```bash
npm run site:reset -- --clean-starter --yes
# Extra flags: --keep-nav | --clean-nav | --keep-client-code | --clean-uploads | --clean-messages | --clean-aistudio | --backup

npm run site:apply -- --spec=site-spec.json --dry-run
npm run site:apply -- --spec=site-spec.json [--skip-assets] [--clear-cms] [--json]
```
Alternatives: `npm run client:bootstrap`, `npm run site:wizard`, `npm run site:init`, or live Dev Studio at `/__studio/` (`npm run dev`).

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

### Valid Fields & Enums
Query live design tokens, header/brand/backdrop/motion presets, and sprite icons via `npm run ui-kit -- options` (or generate navbar/cta configs via `npm run ui-kit -- example navbar --variant=responsive|floating|bar|minimal`):
- `blueprint`: `"corporate" | "agency" | "portfolio" | "medical" | "catalog" | "legal"`.
- `site`: `name`, `localizedNames`, `shortName`, `description`, `author`, `authors` (`{ [id]: { name, jobTitle?, description?, url?, sameAs?, image? } }`), `contactEmail`, `robotsPolicy` (`"index" | "staging-noindex"`), `socialImage` (`"src/assets/..."` or `{ path, width, height }`), `url` (in `site-spec.json`; omit in `client/config.json` — canonical origin uses `SITE_URL` in `.env`).
- `brand`:
  - Colors & modes: `preset` (`"indigo"|"cobalt"|"emerald"|"amber"|"slate"|"rose"`), `radiusPreset` (`"pill"|"soft"|"sharp"`), `primaryColor`, `accentColor`, `strictBrandColor` (preserves light-mode lightness while keeping contrast-safe `-fg` ink), `themeColor`, `darkThemeColor`, `backgroundColor` (`#RRGGBB`), `defaultTheme` (`"system"|"light"|"dark"`), `socialCardMode` (`"branded"|"artwork"|"default"`), `surfaces` (`{ light?, dark? }` with `bg`, `surface`, `surfaceHover`, `fg`, `muted`, `border`, `heroBase`).
  - Logos & icons: `logo` (`{ light, dark?, alt?, width?, height?, showText?, adaptiveDarkBacking?: "none"|"auto", byLocale? }`), `ogFontPath`, `appleTouchIcon`, `icons`. Run `npm run assets:generate -- --brand-only` after logo/color changes.
  - Per-locale `typography` (`client/locales.json` or `locale.typography[loc]` in `site-spec.json`): `bodyPreset`, `displayPreset?`, `weights`, `italic`, `opsz`, `lineHeight`, `letterSpacing` (`"zero"|"natural"`), `ogFontPath?`. Supported presets: `"system"`, `"jakarta"`, `"manrope"`, `"outfit"`, `"editorial"`, `"vazirmatn"`, `"noto-arabic"`, `"iransans"`, `"yekan-bakh"`, `"peyda"`. Production bundles only active presets (`DEV_ALL_FONTS=true` previews all in dev; `bunfig.toml` sets `linker = "hoisted"`).
- `business`: `type` (`"Organization"|"LocalBusiness"|"ProfessionalService"|"MedicalBusiness"|"Store"`), `legalName`, `phone`, `whatsapp`, `telegram`, `address`, `city`, `country`, `workingHours`, `mapEmbedUrl`, `geo` (`{ lat, lng }`).
- `social`: `github`, `twitter`, `linkedin`, `instagram`, `telegram`.
- `ui`: `ctaPage`, `headerVariant` (`"floating"|"bar"|"minimal"`), `surfaceStyle` (`"glow"|"editorial-flat"`), `motionPreset` (`"editorial"|"snappy"|"calm"|"none"`), `showSearch`, `showThemeToggle`, `showLanguageSwitcher`, `showTopLoadingBar`, `stickyHeader`, `topBanner`, `navbar`, `quickContact`, `motion`, `navigation`, `homeSections`.
- `blog`: `{ postsPerPage, showReadingTime, showTableOfContents, showRelatedPosts }`.
- `analytics`: `ga4Id`, `gtmId`, `plausibleDomain`, `plausibleSrc`, `umamiWebsiteId`, `umamiSrc`, `clarityId`, `requireConsent`, `consentMode`, `allowCookielessWithoutBanner`.
- `cookies`: `enabled`, `consentVersion` (int), `storageKey`, `expirationDays` (1–400).
- `api`: `provider` (`"custom"|"web3forms"|"formspree"|"basin"|"webhook"`), `baseUrl`, `accessKey`, `turnstileSiteKey`, `timeoutMs` (1000–60000), `requirePrivacyConsent`, `endpoints` (`{ contact, newsletter, [formKey] }`), `redirects` (`{ contact, newsletter, [formKey] }`), `topics` (`[{ value, label?, labels? }]`).
- `redirects`: `[{ from: "/old/*", to: "/new/:splat", status: 301 | 302 }]`.
- `content`: `{ types: { pages?, blog?, projects?, [customKey]: ... } }`. Customize top bands via `hero: { index?: HeroSlot, entry?: HeroSlot }` (`mode`, `background`, `backdrop`, `surface`, `overlay`, `icon`, `image`):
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
- `site:apply`-only root keys: `pages`, `entries`, `messages`, `locale` (`{ defaultLocale, solo, deleteContent, allowDraft }`).
- **Multilingual & CMS Notes**: Always populate `*ByLocale`/`labels`/`descriptions` for active locales. Pass `--clear-cms` to `site:apply` (or set `client/cms.json` to `{}`) if CMS Layer 3 overrides shadow `client/config.json`.

## 2. Config-First Navigation (`ui.navigation` + `client/navigation.ts`)

```json
{
  "ui": {
    "ctaPage": "contact",
    "navigation": {
      "pages": [{ "group": "services", "icon": "sparkles", "labels": { "en": "Services", "fa": "خدمات" } }],
      "footerColumns": [{ "key": "company", "titles": { "en": "Company", "fa": "شرکت" }, "items": [{ "group": "about" }, { "group": "contact" }] }]
    }
  }
}
```
- Define recursive menu trees under `ui.navigation.menus` and bind `ui.navigation.slots` (`header`, `drawer`, `footer`, `footerMode`, `legal`). `ui.ctaPage` auto-hides if its target page is unpublished.
- For programmatic navigation logic, export `CLIENT_PAGE_ITEMS`, `getClientPrimaryExtras(ctx)`, `getClientFooterColumns(ctx)`, and `getClientLegalNavigation(ctx)` in `client/navigation.ts`.

## 3. Top Banner, Navbar, Quick Contact & Global Motion (`ui.motion`)

- `ui.topBanner`: `enabled`, `id`, `variant` (`"primary"|"hero"|"surface"|"accent"|"info"|"warning"`), `icon`, `heightPx` (24–160), `badge*`, `message*`, `ctaLabel*`, `ctaHref*`, `external`, `dismissible`, `dismissMode` (`"session"|"persistent"`), `dismissTtlDays`, `dismissVersion`, `startsAt`/`endsAt`, `excludePaths`, `items[]`.
- `ui.navbar`: `{ initialTopOffset, stickyScrollThreshold, stickyTopOffset, autoBannerOffset, manualBannerOffset }`.
- `ui.quickContact`: `{ enabled, mobileOnly, channels: ["phone", "whatsapp", "telegram"] }`.
- `ui.motionPreset` (`"editorial" | "snappy" | "calm" | "none"`) & `ui.motion`:
  ```json
  "ui": {
    "motion": {
      "revealDelayMs": 0, "revealDurationMs": 1600, "revealDistancePx": 56, "revealSmallDistancePx": 18,
      "revealEasing": "cubic-bezier(0.16, 1, 0.3, 1)", "staggerStepMs": 80, "staggerMode": "linear",
      "rootMargin": "0px 0px -8% 0px", "mobileBehavior": "lightweight",
      "smoothScroll": false, "smoothScrollLerp": 0.125
    }
  }
  ```
  `smoothScroll` defaults to `false` for peak Lighthouse TBT (setting `true` enables desktop-only lazy Lenis scrolling).

## 4. Serverless Forms, Analytics & `.env`

- Configure `.env` from `.env.example`: `SITE_URL`, `STAGING_NOINDEX`, `PUBLIC_API_PROVIDER`, `PUBLIC_API_BASE_URL`, `PUBLIC_CONTACT_API_URL`, `PUBLIC_NEWSLETTER_API_URL`, `PUBLIC_TURNSTILE_SITE_KEY`, `PUBLIC_WEB3FORMS_KEY`.
- Built-in forms (`ContactForm`, `NewsletterBanner`, `AuthFormCard`) hydrate lazily when scrolled near or focused (`registerLazyHydration()`), fall back cleanly to `site.contactEmail` `mailto:` when unconfigured, and support custom `api.endpoints.<formKey>` / `api.redirects.<formKey>`.
- `AnalyticsScripts` is consent-gated by `CookieConsent` unless `analytics.requireConsent: false` or `analytics.allowCookielessWithoutBanner: true` (Plausible/Umami).
- Keep `site.description` aligned with `site_description` in `client/messages/<defaultLocale>.json`, and remove `STAGING_NOINDEX=true` / `site.robotsPolicy: "staging-noindex"` before final delivery.

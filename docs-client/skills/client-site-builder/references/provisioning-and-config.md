# Provisioning & Client Configuration (`client/config.json`, `site:apply`)

All project configuration overrides live in `client/config.json` (developer/CLI overrides) and `client/cms.json` (non-technical Pages CMS overrides). Never edit `app.config.json`.

## 1. One-Shot Provisioning (`npm run site:apply`)

Run the interactive preset-driven wizard (`npm run site:wizard`, or use Dev Studio Tab 1) or write a JSON spec (validated against `scripts/schemas/site-spec.schema.json`; ready bilingual presets live under `scripts/schemas/examples/`: `corporate`, `agency`, `medical`, `legal`) and run:
```bash
npm run site:wizard
npm run site:apply -- --spec=scripts/schemas/examples/legal.site-spec.json --dry-run
npm run site:apply -- --spec=site-spec.json
```
Pass `--skip-assets` while iterating, `--clear-cms` to reset active Layer 3 `client/cms.json` overrides, and `--json` for machine output.

### Spec Capabilities
- `blueprint`: `"corporate" | "agency" | "portfolio" | "medical" | "catalog" | "legal"`
- `site`: `{ name, localizedNames, shortName, description, author, authors, contactEmail, robotsPolicy: "index" | "staging-noindex", socialImage }` (canonical origin comes from `SITE_URL` in `.env`; `site:apply` also accepts `spec.site.url` for validation only)
- `brand`: `{ preset: "indigo"|"cobalt"|"emerald"|"amber"|"slate"|"rose", fontPreset: "system"|"jakarta"|"manrope"|"outfit"|"editorial", rtlFontPreset: "vazirmatn"|"noto-arabic"|"iransans"|"yekan-bakh"|"peyda", socialCardMode: "branded"|"artwork"|"default", defaultTheme: "system"|"light"|"dark", themeColor, darkThemeColor, backgroundColor, primaryColor, accentColor, logo: { light, dark?, alt?, showText? }, appleTouchIcon?, icons?, ogFontPath?, ogRtlFontPath? }`
- `business`: `{ type: "Organization"|"LocalBusiness"|"ProfessionalService"|"MedicalBusiness"|"Store", legalName, phone, whatsapp, telegram, address, city, country, workingHours, mapEmbedUrl, geo: { lat, lng } }`
- `social`: `{ github, twitter, linkedin, instagram, telegram }`
- `ui`: `{ ctaPage, showSearch, showThemeToggle, showLanguageSwitcher, showTopLoadingBar, stickyHeader, topBanner, navbar, quickContact, motion, navigation, homeSections }`
- `content`: `{ types: { ... } }`
- `analytics`: `{ ga4Id, gtmId, plausibleDomain, plausibleSrc, umamiWebsiteId, umamiSrc, clarityId, requireConsent, consentMode, allowCookielessWithoutBanner }`
- `cookies`: `{ enabled, consentVersion, storageKey, expirationDays }`
- `api`: `{ provider: "custom"|"web3forms"|"formspree"|"basin"|"webhook", baseUrl, accessKey, turnstileSiteKey, timeoutMs, requirePrivacyConsent, endpoints: { contact, newsletter, ...customKey }, redirects: { contact, newsletter, ...customKey }, topics }`
- `redirects`: `[{ from: "/old/*", to: "/new/:splat", status: 301 }]`
- `pages`, `entries`, `messages`, `locale` (`{ defaultLocale, solo }`)

## 2. Config-First Navigation (`ui.navigation` + `client/navigation.ts`)

Declare simple links, multi-level dropdowns, and footer columns in `client/config.json`:
```json
{
  "ui": {
    "ctaPage": "contact",
    "showLanguageSwitcher": true,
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
- `ui.navigation` merges cleanly with `client/navigation.ts` (matching `group`/`key` overrides; new items append). For multi-level dropdown/list menus, define `ui.navigation.menus` and assign `ui.navigation.slots` (`header`, `drawer`, `footer`, `legal`).
- `ui.ctaPage` hides automatically if that page group is not published.

## 3. Top Banner, Navbar & Quick Contact

- `ui.topBanner`: supports `enabled`, `variant` (`"primary"|"hero"|"surface"|"accent"|"info"|"warning"`), `dismissMode` (`"session"|"persistent"`), `dismissTtlDays`, `dismissVersion`, `startsAt`/`endsAt` ISO scheduling, `excludePaths`, and stacked `items[]`.
- `ui.navbar`: `{ initialTopOffset, stickyScrollThreshold, stickyTopOffset, autoBannerOffset, manualBannerOffset }`.
- `ui.quickContact`: `{ enabled, mobileOnly, channels: ["phone", "whatsapp", "telegram"] }` — pulls numbers/handles from `business` and hides automatically when modals/drawers/cookie banner are open.

## 4. Serverless Forms, Analytics & `.env`

- Never build a backend server or SSR route. Set `SITE_URL`, `PUBLIC_API_PROVIDER`, `PUBLIC_WEB3FORMS_KEY`, `PUBLIC_TURNSTILE_SITE_KEY`, `PUBLIC_API_BASE_URL`, `PUBLIC_CONTACT_API_URL`, and `PUBLIC_NEWSLETTER_API_URL` in `.env` (see `.env.example`, or pass `--api-provider=...` to `client:bootstrap`).
- All built-in forms (`ContactForm`, `NewsletterBanner`, `AuthFormCard`, Hero inline forms) read the unified `api` SSOT (`API_CONFIG` / `CLIENT_API_CONFIG`). `AuthFormCard` activates live submission only when `endpoint` or `api.endpoints.auth` is explicitly configured (preventing credentials from routing to general email-form SaaS defaults). For additional custom client forms (e.g. quote, booking), define `api.endpoints.<key>` & `api.redirects.<key>` in `client/config.json` and post directly via `submitConfiguredForm(formKey, input)` (or `submitExternalForm()` + `CLIENT_API_CONFIG` in `src/libs/api/client.ts`).
- Enable `api.requirePrivacyConsent: true` when an explicit GDPR privacy checkbox is required before submission. If no form endpoint is configured, built-in contact/newsletter blocks (including non-compact Hero newsletter/subscribe sections) fall back gracefully to `site.contactEmail` `mailto:`.
- `AnalyticsScripts` is consent-gated by `CookieConsent` unless `analytics.requireConsent: false` or `analytics.allowCookielessWithoutBanner: true` (Plausible/Umami).
- Set `STAGING_NOINDEX=true` in `.env` or `site.robotsPolicy: "staging-noindex"` on staging previews (`doctor:handoff` blocks shipping until removed).

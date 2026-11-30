# Provisioning & Client Configuration (`client/config.json`, `site:apply`)

All config overrides live in `client/config.json` (developer/CLI) and `client/cms.json` (Pages CMS). Never edit `app.config.json` or inspect `scripts/*.mjs`.

## 1. One-Shot Provisioning (`npm run site:apply`)

Run `npm run site:wizard`, use Dev Studio (`/__studio/`), or apply a `site-spec.json` (validated against `scripts/schemas/site-spec.schema.json`; starter specs exist under `scripts/schemas/examples/`):
```bash
npm run site:apply -- --spec=site-spec.json --dry-run
npm run site:apply -- --spec=site-spec.json --skip-assets
```
Pass `--clear-cms` to reset Layer 3 `client/cms.json` overrides, and `--json` for machine output.

### Supported Spec / `client/config.json` Keys
- `blueprint`: `"corporate" | "agency" | "portfolio" | "medical" | "catalog" | "legal"`
- `site`: `{ name, localizedNames, shortName, description, author, authors, contactEmail, robotsPolicy: "index" | "staging-noindex", socialImage }` (canonical origin comes from `SITE_URL` in `.env`)
- `brand`: `{ preset: "indigo"|"cobalt"|"emerald"|"amber"|"slate"|"rose", fontPreset: "system"|"jakarta"|"manrope"|"outfit"|"editorial", rtlFontPreset: "vazirmatn"|"noto-arabic"|"iransans"|"yekan-bakh"|"peyda", socialCardMode: "branded"|"artwork"|"default", defaultTheme: "system"|"light"|"dark", themeColor, darkThemeColor, backgroundColor, primaryColor, accentColor, logo: { light, dark?, alt?, showText?, byLocale?: { [locale]: { light?, dark?, alt? } } }, appleTouchIcon?, icons?, ogFontPath?, ogRtlFontPath? }`
- `business`: `{ type: "Organization"|"LocalBusiness"|"ProfessionalService"|"MedicalBusiness"|"Store", legalName, phone, whatsapp, telegram, address, city, country, workingHours, mapEmbedUrl, geo: { lat, lng } }`
- `social`: `{ github, twitter, linkedin, instagram, telegram }`
- `ui`: `{ ctaPage, showSearch, showThemeToggle, showLanguageSwitcher, showTopLoadingBar, stickyHeader, topBanner, navbar, quickContact, motion, navigation, homeSections }`
- `content`: `{ types: { ... } }`
- `analytics`: `{ ga4Id, gtmId, plausibleDomain, plausibleSrc, umamiWebsiteId, umamiSrc, clarityId, requireConsent, consentMode, allowCookielessWithoutBanner }`
- `cookies`: `{ enabled, consentVersion, storageKey, expirationDays }`
- `api`: `{ provider: "custom"|"web3forms"|"formspree"|"basin"|"webhook", baseUrl, accessKey, turnstileSiteKey, timeoutMs, requirePrivacyConsent, endpoints: { contact, newsletter, auth?, ...customKey }, redirects: { contact, newsletter, auth?, ...customKey }, topics }`
- `redirects`: `[{ from: "/old/*", to: "/new/:splat", status: 301 }]`
- `pages`, `entries`, `messages`, `locale`: `{ defaultLocale, solo, calendar?: "persian"|"gregorian"|"islamic"|"islamic-umalqura" }`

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
- `ui.navigation` merges with `client/navigation.ts` (matching `group`/`key` overrides; new items append). For multi-level dropdown/list menus, define `ui.navigation.menus` and assign `ui.navigation.slots` (`header`, `drawer`, `footer`, `legal`).
- `ui.ctaPage` hides automatically if that page group is not published.

## 3. Top Banner, Navbar & Quick Contact

- `ui.topBanner`: `enabled`, `variant` (`"primary"|"hero"|"surface"|"accent"|"info"|"warning"`), `dismissMode` (`"session"|"persistent"`), `dismissTtlDays`, `dismissVersion`, `startsAt`/`endsAt` ISO scheduling, `excludePaths`, and stacked `items[]`.
- `ui.navbar`: `{ initialTopOffset, stickyScrollThreshold, stickyTopOffset, autoBannerOffset, manualBannerOffset }`.
- `ui.quickContact`: `{ enabled, mobileOnly, channels: ["phone", "whatsapp", "telegram"] }` — reads contact channels from `business` and hides when modals/drawers/cookie banner open.

## 4. Pure-SSG Forms, Analytics & `.env`

- Never build a backend server or SSR route. Set `SITE_URL`, `PUBLIC_API_PROVIDER`, `PUBLIC_WEB3FORMS_KEY`, `PUBLIC_TURNSTILE_SITE_KEY`, `PUBLIC_API_BASE_URL`, `PUBLIC_CONTACT_API_URL`, and `PUBLIC_NEWSLETTER_API_URL` in `.env` (see `.env.example`, or pass `--api-provider=...` to `client:bootstrap`).
- Built-in forms (`ContactForm`, `NewsletterBanner`, `AuthFormCard`, Hero inline forms) read `api` config + `PUBLIC_*` env overrides automatically.
- `AuthFormCard` activates live submission ONLY when `endpoint` or `api.endpoints.auth` is explicitly set (preventing preview credentials from posting to general form SaaS endpoints).
- For additional inquiry forms (quote, booking, demo), set `api.endpoints.<formKey>` and `api.redirects.<formKey>` in `client/config.json` and pass `formKey="<formKey>"` to `ContactSplitSection` or `ContactForm`.
- Set `api.requirePrivacyConsent: true` to require GDPR privacy consent. Without a configured endpoint, contact/newsletter forms fall back to `site.contactEmail` `mailto:`.
- Analytics scripts are consent-gated automatically unless `analytics.requireConsent: false` or `analytics.allowCookielessWithoutBanner: true` (Plausible/Umami).
- Set `STAGING_NOINDEX=true` in `.env` or `site.robotsPolicy: "staging-noindex"` on staging (`doctor:handoff` blocks shipping until removed).

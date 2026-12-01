# راهنمای ساخت وب‌سایت مشتری با Astro i18n Starter

> این راهنما مخصوص **ساخت و تحویل وب‌سایت واقعی برای مشتری** بدون خواندن یا ویرایش فایل‌های هستهٔ استارتر است.
> تمامی فایل‌های مشتری فقط در `client/`، `src/content/`، `src/assets/`، `public/` و `.env` قرار می‌گیرند.
> در حالت `client` (پس از `npm run mode:client`) فایل‌های هسته و کامپوننت‌های UI (`src/components/`، `src/layouts/`، `src/views/`، `src/pages/`، `src/libs/`، `src/styles/`، `src/i18n/`، `src/scripts/`، `src/content.config.ts`، `app.config.json`، `messages/core/` و `scripts/`) از دسترس خواندن و ویرایش ایجنت خارج می‌شوند.

---

## ۱. فعال‌سازی حالت ساخت سایت مشتری (پس از Clone)

```bash
# ۱) نصب وابستگی‌ها
npm install

# ۲) پیش‌نمایش و فعال‌سازی حالت مشتری (مستندات بهینه + محدودسازی هسته + پاک‌سازی دمو)
npm run mode:client -- --dry-run
npm run mode:client -- --reset --yes
```

**چه اتفاقی می‌افتد؟**
- `AGENTS.md` و Skill توسعهٔ استارتر بکاپ شده و نسخهٔ بهینهٔ مشتری در روت، `.agents/skills/` و `docs/` فعال می‌شود.
- فایل‌های `.aiignore`، `.cursorignore` و `.claude/settings.json` ساخته می‌شوند تا ایجنت هوش مصنوعی به فایل‌های هسته و کامپوننت‌های داخلی UI دسترسی خواندن/ویرایش نداشته باشد و کل پنجرهٔ کانتکست صرف پروژهٔ مشتری شود.
- در بوت‌استرپ یک‌مرحله‌ای نیز می‌توانید از `--client-docs` استفاده کنید:
  `npm run client:bootstrap -- --client-docs --reset --seed=clean --yes`

---

## ۲. نردبان سفارشی‌سازی (بدون دست‌کاری هسته)

| هدف | کجا را ویرایش کنیم؟ | فرمان مرتبط |
| :--- | :--- | :--- |
| **هویت برند، رنگ OKLCH، فونت، لوگو (`byLocale`)، SEO، فرم و آنالیتیکس** | `client/config.json` (یا `client/cms.json`) | `npm run site:apply` یا `site:init` |
| **منوی هدر، دراور موبایل، فوتر و دکمه CTA** | بخش `ui.navigation` و `ui.ctaPage` در `client/config.json` یا `client/navigation.ts` | — |
| **طراحی کاملاً سفارشی هدر پیش‌فرض یا فوتر پیش‌فرض** | `CLIENT_LAYOUT_TEMPLATES` (`header`، `footer`) در `client/templates/index.ts` | رجوع به `page-composition.md` |
| **صفحهٔ اصلی و صفحات ایستا با بلوک‌های آماده** | `ui.homeSections` در `client/config.json` یا `sections` در `.mdx` صفحات | رجوع به `docs/BLOCKS-REFERENCE.md` |
| **تغییر قالب پیش‌فرض همهٔ صفحات یا قالب اختصاصی صفحه/مجموعه** | `CLIENT_PAGE_TEMPLATES` (`default`، `home`، `<name>`) و `CLIENT_COLLECTION_TEMPLATES` در `client/templates/index.ts` | — |
| **انواع محتوای جدید (محصولات، خدمات، گالری و…)** | بخش `content.types` در `client/config.json` | `npm run content:sync` و `content:new` |
| **تزریق المان به نقاط مشخص هدر/فوتر/پست** | `client/LayoutHooks.astro` و `client/CollectionHooks.astro` | — |
| **ترجمه‌ها، تقویم زبان (`calendar`) و زبان پیش‌فرض** | `client/messages/<locale>.json` و `client/locales.json` | `npm run i18n:sync-keys` و `i18n:add-batch` |
| **استایل سفارشی، فونت تجاری فارسی و آیکون جدید** | `client/styles.css`، `client/icons.ts`، `client/ClientIcons.astro` | — |

---

## ۳. راه‌اندازی سریع پروژهٔ مشتری (۲ روش استاندارد)

### روش الف — پکیج یک‌مرحله‌ای JSON (`site:apply`) — ایده‌آل برای کار با AI
یک فایل مشخصات مثل `site-spec.json` بسازید (شامل `blueprint`، `site`، `brand`، `business`، `ui.navigation`، `ui.homeSections`، `pages`، `entries` و `messages`) و اجرا کنید:

```bash
npm run site:apply -- --spec=site-spec.json --dry-run
npm run site:apply -- --spec=site-spec.json
```

### روش ب — استودیوی بصری زنده در حالت توسعه (`/__studio/`)
هنگام اجرای `npm run dev` به نشانی `http://localhost:3000/__studio/` بروید (ویرایشگر محتوا، تنظیمات برند با پیش‌نمایش کنتراست WCAG 2.1، اعتبارسنج ریدایرکت‌ها، تستر Webhook و مدیریت رسانه). در بیلد نهایی استودیو خودکار حذف می‌شود.

---

## ۴. تغییر هدر پیش‌فرض و قالب صفحات در `client/templates/`

حتی در حالت `client` بدون دسترسی به فایل‌های هسته، می‌توانید ظاهر **هدر پیش‌فرض**، **فوتر پیش‌فرض** و **قالب پیش‌فرض صفحات** را بازطراحی کنید:
1. کامپوننت Astro دلخواه خود را در `client/templates/` بسازید (مثلاً `SiteHeader.astro` و `DefaultPage.astro`).
2. در `client/templates/index.ts` ثبت کنید:
   - `CLIENT_LAYOUT_TEMPLATES.header` و `CLIENT_LAYOUT_TEMPLATES.footer` برای جایگزینی هدر/فوتر سراسری.
   - `CLIENT_PAGE_TEMPLATES.default` برای جایگزینی قالب پیش‌فرض همهٔ صفحات عادی (و `home` برای صفحهٔ اصلی یا نام دلخواه برای `template: "<name>"`).
   - `CLIENT_COLLECTION_TEMPLATES` برای ایندکس و جزئیات وبلاگ یا مجموعه‌های سفارشی (`"blog:index"`، `"projects:entry"` و…).
3. تمام Props آماده و کلاس‌های استاندارد (`BaseLayout`، `BrandLogo`، `HorizontalNavItem`، `ThemeToggle`، `LanguageSwitcher`، `PageHero`، `SectionComposer`، `CollectionBrowser`) بدون نیاز به خواندن کد هسته در مرجع `.agents/skills/client-site-builder/references/page-composition.md` مستند شده است.

---

## ۵. کار با بلوک‌ها و چیدمان YAML (`BLOCKS-REFERENCE.md`)

فایل `docs/BLOCKS-REFERENCE.md` شامل **تمام ۲۹ بلوک سکشن (۷ هیرو + ۲۲ سکشن ساختاری)، شوکیس‌های تعاملی، `<CollectionBrowser />` و هلپرهای عمومی UI** با نمونهٔ آمادهٔ YAML است.
- پس‌زمینهٔ سکشن‌های پشت‌سرهم را بین `surface: "default"` و `"surface"` یا `"subtle"` متناوب کنید.
- هر صفحه باید **فقط یک `<h1>`** داشته باشد (اولین هیرو در `sections:` خودکار `<h1>` می‌شود).
- تمام تصاویر را داخل `src/assets/` قرار دهید و با مسیر `"src/assets/..."` ارجاع دهید تا در بیلد به WebP بهینه‌سازی شوند.
- در `<CollectionBrowser />` می‌توانید با `initialFilters` و `lockedFilters` فهرست‌های ازپیش‌فیلترشده برای صفحات لندینگ بسازید.

---

## ۶. فارسی‌سازی، تقویم، فونت تجاری، فرم‌ها و سایت تک‌زبانه

- **زبان پیش‌فرض فارسی (بدون پیشوند URL)**: `npm run i18n:set-default fa`
- **افزودن زبان با تقویم دلخواه**: `npm run i18n:add-lang -- ar --calendar=islamic-umalqura --with-content --from=en` (`persian` | `gregorian` | `islamic` | `islamic-umalqura`)
- **سایت تک‌زبانه**: `"ui": { "showLanguageSwitcher": false }` در `client/config.json` (یا `npm run i18n:solo fa`).
- **فونت‌های تجاری فارسی (IRANSansX / Yekan Bakh / Peyda)**: فایل‌های `.woff2` دارای لایسنس را در `public/fonts/` بگذارید، `@font-face` متناظر را در `client/styles.css` فعال کنید و `brand.rtlFontPreset` را تنظیم کنید.
- **لوگوی اختصاصی هر زبان**: در `brand.logo.byLocale` برای هر زبان لوگوی روشن/تیره مجزا تعریف کنید.
- **فرم‌های استاتیک و چندمنظوره (`api`)**: تنظیمات از `api` در `client/config.json` و `.env` خوانده می‌شود؛ برای فرم‌های تخصصی کلید `api.endpoints.<formKey>` را تعریف کرده و به `ContactSplitSection` یا `ContactForm` بدهید.
- **قوانین RTL**: همیشه از کلاس‌های منطقی Tailwind (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`) و گرادیان قرینه (`rtl:bg-linear-l`) استفاده کنید.

---

## ۷. چک‌لیست نهایی قبل از تحویل به مشتری

پیش از بیلد و انتشار نهایی، `SITE_URL=https://client-domain.com` را در `.env` تنظیم کرده و مطمئن شوید `STAGING_NOINDEX` روی `true` نیست:

```bash
npm run check:quick
npm run upstream:check
npm run content:sync -- --check
npm run audit:i18n -- --quiet
npm run doctor:handoff
npm run handoff:report
npm run build && npm run smoke -- --quiet && npm run link:check -- --quiet
```

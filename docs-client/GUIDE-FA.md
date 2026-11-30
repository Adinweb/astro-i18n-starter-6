# راهنمای ساخت وب‌سایت مشتری با Astro i18n Starter

> این راهنما مخصوص **ساخت و تحویل وب‌سایت واقعی برای مشتری** بدون خواندن یا ویرایش فایل‌های هستهٔ استارتر است.
> تمامی فایل‌های مشتری فقط در `client/`، `src/content/`، `src/assets/`، `public/` و `.env` قرار می‌گیرند. هرگز فایل‌های هسته (`src/components/`، `src/layouts/`، `src/views/`، `src/pages/`، `src/libs/`، `src/styles/`، `src/i18n/`، `app.config.json`، `messages/core/` و `scripts/`) را **نخوانید و تغییر ندهید**.

---

## ۱. فعال‌سازی حالت ساخت سایت مشتری (پس از Clone)

```bash
# ۱) نصب وابستگی‌ها
npm install

# ۲) پیش‌نمایش و فعال‌سازی مستندات و Skillهای مشتری + پاک‌سازی محتوای دمو (توصیه‌شده)
npm run mode:client -- --dry-run
npm run mode:client -- --reset --yes
```

**چه اتفاقی می‌افتد؟**
- `AGENTS.md` و Skill توسعهٔ استارتر ذخیره شده و نسخهٔ بهینهٔ مخصوص ساخت وب‌سایت مشتری جایگزین آن‌ها می‌شود.
- مرجع خودکار بلوک‌ها (`docs/BLOCKS-REFERENCE.md`) و همین راهنمای فارسی در `docs/` فعال می‌شوند تا پنجرهٔ کانتکست ایجنت هوش مصنوعی با مستندات هسته شلوغ نشود.
- در بوت‌استرپ یک‌مرحله‌ای نیز می‌توانید مستقیم از `--client-docs` استفاده کنید:
  `npm run client:bootstrap -- --client-docs --reset --seed=clean --yes`
- برای پاک‌سازی عمیق‌تر پیش از شروع پروژهٔ جدید، دستور `site:reset` پرچم‌های `--clean-uploads`، `--clean-messages` و `--clean-aistudio` را نیز دارد.

---

## ۲. نردبان سفارشی‌سازی (بدون دست‌کاری هسته)

| هدف | کجا را ویرایش کنیم؟ | فرمان مرتبط |
| :--- | :--- | :--- |
| **هویت برند، رنگ OKLCH، فونت، لوگو (`byLocale`)، SEO، فرم و آنالیتیکس** | `client/config.json` (یا تنظیمات CMS در `client/cms.json`) | `npm run site:apply` یا `site:init` |
| **منوی هدر، دراور موبایل، فوتر و دکمه CTA** | بخش `ui.navigation` و `ui.ctaPage` در `client/config.json` یا `client/navigation.ts` | — |
| **صفحهٔ اصلی و صفحات ایستا با بلوک‌های آماده** | `ui.homeSections` در `client/config.json` یا `sections` در فرانت‌متر `.mdx` صفحات | رجوع به `docs/BLOCKS-REFERENCE.md` |
| **انواع محتوای جدید (محصولات، خدمات، گالری و…)** | بخش `content.types` در `client/config.json` | `npm run content:sync` و `content:new` |
| **قالب اختصاصی صفحه یا تزریق المان به هدر/فوتر/پست** | `client/templates/index.ts`، `client/LayoutHooks.astro`، `client/CollectionHooks.astro` | — |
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
هنگام اجرای `npm run dev` به نشانی `http://localhost:3000/__studio/` بروید (شامل ویرایشگر محتوا، تنظیمات برند همراه با پیش‌نمایش زنده کنتراست WCAG 2.1، اعتبارسنج ریدایرکت‌ها، تستر Webhook و مدیریت رسانه). در بیلد نهایی (`npm run build`) استودیو به‌صورت خودکار حذف می‌شود.

---

## ۴. کار با بلوک‌ها و چیدمان صفحات (`BLOCKS-REFERENCE.md`)

فایل `docs/BLOCKS-REFERENCE.md` به‌صورت خودکار از Props بلوک‌ها تولید می‌شود و شامل **تمام ۲۹ بلوک سکشن (۷ هیرو + ۲۲ سکشن ساختاری)، ۴ شوکیس تعاملی و `<CollectionBrowser />`** با نمونهٔ آمادهٔ YAML است.

نمونه ترکیب چند بلوک در فرانت‌متر یک صفحهٔ MDX (`src/content/pages/services/fa.mdx`):

```yaml
---
title: "خدمات مهندسی"
description: "طراحی و اجرای سیستم‌های کنترل صنعتی"
slug: "services"
hero: "none"
container: "canvas"
flushTop: true
sections:
  - block: LandingHeroSplit
    props:
      eyebrow: "استاندارد ایزو"
      title: "اتوماسیون دقیق"
      titleAccent: "صنعتی"
      image: "src/assets/uploads/hero.jpg"
      imageAlt: "خط تولید هوشمند"
  - block: FeatureCardGrid
    props:
      surface: "surface"
      heading: "حوزه‌های تخصصی"
      columns: 3
      items:
        - { icon: "layers", title: "طراحی", description: "معماری ماژولار" }
---
```

نکات کلیدی چیدمان:
- پس‌زمینهٔ سکشن‌های پشت‌سرهم را بین `surface: "default"` و `"surface"` یا `"subtle"` متناوب کنید.
- هر صفحه باید **فقط یک `<h1>`** داشته باشد (اولین هیرو در `sections:` خودکار `<h1>` می‌شود).
- تمام تصاویر را داخل `src/assets/` قرار دهید و با مسیر `"src/assets/..."` ارجاع دهید تا در بیلد به WebP بهینه‌سازی شوند.
- در `<CollectionBrowser />` می‌توانید با `initialFilters` و `lockedFilters` فهرست‌های ازپیش‌فیلترشده برای صفحات لندینگ بسازید.

---

## ۵. فارسی‌سازی، تقویم، فونت تجاری و سایت تک‌زبانه

- **تغییر زبان پیش‌فرض (بدون پیشوند URL) به فارسی**: `npm run i18n:set-default fa`
- **افزودن زبان با تقویم دلخواه**: `npm run i18n:add-lang -- ar --calendar=islamic-umalqura --with-content --from=en` (`persian` | `gregorian` | `islamic` | `islamic-umalqura`)
- **سایت تک‌زبانه**: در `client/config.json` مقدار `"ui": { "showLanguageSwitcher": false }` را بگذارید (یا `npm run i18n:solo fa`).
- **فونت‌های تجاری فارسی (IRANSansX / Yekan Bakh / Peyda)**: فایل‌های `.woff2` دارای لایسنس را در `public/fonts/` بگذارید، `@font-face` متناظر را در `client/styles.css` فعال کنید و `brand.rtlFontPreset` را تنظیم کنید.
- **لوگوی اختصاصی هر زبان**: در `brand.logo.byLocale` می‌توانید برای هر زبان لوگوی روشن/تیره مجزا تعریف کنید.
- **قوانین RTL**: همیشه از کلاس‌های منطقی Tailwind (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`) و گرادیان قرینه (`rtl:bg-linear-l`) استفاده کنید.

---

## ۵.۱ فرم‌های استاتیک و چندمنظوره (`api`)

خروجی سایت ۱۰۰٪ استاتیک است و تمام فرم‌های آماده (`ContactForm`، `NewsletterBanner`، `AuthFormCard` و فرم‌های هیرو) تنظیمات را از بخش `api` در `client/config.json` و متغیرهای `PUBLIC_*` در `.env` می‌خوانند (`custom`، `web3forms`، `formspree`، `basin` یا `webhook`).
- برای فرم‌های تخصصی (مثل درخواست پیش‌فاکتور یا رزرو مشاوره) کافی است در `api.endpoints.<formKey>` و `api.redirects.<formKey>` کلید بسازید و در `ContactSplitSection` یا `ContactForm` از `formKey` و فیلدهای اختیاری (`showPhone`، `showCompany`، `showBudget`، `showTopic`) استفاده کنید.

---

## ۶. چک‌لیست نهایی قبل از تحویل به مشتری

پیش از بیلد و انتشار نهایی:
1. مقدار `SITE_URL=https://client-domain.com` را در `.env` تنظیم کنید و مطمئن شوید `STAGING_NOINDEX` روی `true` نمانده باشد.
2. فرمان‌های زیر را اجرا کنید تا بدون خطا پاس شوند:

```bash
npm run check:quick
npm run upstream:check
npm run content:sync -- --check
npm run audit:i18n -- --quiet
npm run doctor:handoff
npm run handoff:report
npm run build && npm run smoke -- --quiet && npm run link:check -- --quiet
```

# راهنمای ساخت وب‌سایت مشتری با Astro i18n Starter

> این راهنما مخصوص **ساخت و تحویل وب‌سایت واقعی برای مشتری** (بدون دست‌کاری فایل‌های هستهٔ استارتر) است.
> مستندات و فایل‌های مرجع ایجنت هوش مصنوعی نیز به زبان انگلیسی و با کمترین مصرف توکن در همین مجموعه آماده شده‌اند.

---

## ۱. فعال‌سازی حالت ساخت سایت مشتری (پس از Clone)

بلافاصله بعد از کلون کردن مخزن برای یک پروژهٔ جدید:

```bash
# ۱) نصب وابستگی‌ها
npm install

# ۲) پیش‌نمایش و فعال‌سازی مستندات و Skillهای مشتری + پاک‌سازی محتوای دمو (توصیه‌شده)
npm run mode:client -- --dry-run
npm run mode:client -- --reset --yes
```

**چه اتفاقی می‌افتد؟**
- `AGENTS.md` و Skill توسعهٔ استارتر به `.template-docs-backup/` منتقل شده و نسخهٔ بهینه‌شدهٔ مخصوص ساخت وب‌سایت مشتری جایگزین آن‌ها می‌شود.
- مرجع کامل و خودکار کامپوننت‌ها (`BLOCKS-REFERENCE.md`) و همین راهنمای فارسی در `docs/` فعال می‌شوند و مستندات داخلی استارتر (مثل PRD و گزارش‌های ممیزی) حذف می‌شوند تا ذهن و کانتکست ایجنت شلوغ نشود.
- اگر زمانی نیاز به بازگشت به حالت توسعهٔ تمپلیت داشتید، با `npm run mode:template -- --yes` برمی‌گردد.
- در بوت‌استرپ یک‌مرحله‌ای هم می‌توانید مستقیماً از پرچم `--client-docs` استفاده کنید:
  `npm run client:bootstrap -- --client-docs --reset --seed=clean --yes`

---

## ۲. نردبان سفارشی‌سازی (هرگز به `src/` دست نزنید)

برای حفظ قابلیت دریافت آپدیت‌های بعدی استارتر (`upstream:check`)، همیشه از ساده‌ترین لایه شروع کنید:

| هدف | کجا را ویرایش کنیم؟ | فرمان مرتبط |
| :--- | :--- | :--- |
| **هویت برند، رنگ OKLCH، فونت، لوگو، SEO، فرم و آنالیتیکس** | `client/config.json` (یا تنظیمات CMS در `client/cms.json`) | `npm run site:apply` یا `site:init` |
| **منوی هدر، دراور موبایل، فوتر و دکمه CTA** | بخش `ui.navigation` و `ui.ctaPage` در `client/config.json` یا `client/navigation.ts` | — |
| **صفحهٔ اصلی و صفحات ایستا با بلوک‌های آماده** | `ui.homeSections` در `client/config.json` یا `sections` در فرانت‌متر `.mdx` صفحات | رجوع به `docs/BLOCKS-REFERENCE.md` |
| **انواع محتوای جدید (محصولات، خدمات، گالری و…)** | بخش `content.types` در `client/config.json` | `npm run content:sync` و `content:new` |
| **قالب کاملاً اختصاصی صفحه یا تزریق المان به هدر/فوتر/پست** | `client/templates/index.ts`، `client/LayoutHooks.astro`، `client/CollectionHooks.astro` | — |
| **ترجمه‌ها و متون رابط کاربری** | `client/messages/<locale>.json` و `client/locales.json` | `npm run i18n:sync-keys` و `i18n:add-batch` |
| **استایل سفارشی، فونت تجاری فارسی و آیکون جدید** | `client/styles.css`، `client/icons.ts`، `client/ClientIcons.astro` | — |

---

## ۳. راه‌اندازی سریع پروژهٔ مشتری (۲ روش استاندارد)

### روش الف — پکیج یک‌مرحله‌ای JSON (`site:apply`) — ایده‌آل برای کار با AI
یک فایل مشخصات مثل `site-spec.json` بسازید (شامل `blueprint`، `site`، `brand`، `business`، `ui.navigation`، `ui.homeSections`، `pages`، `entries` و `messages` — با اسکیمای JSON آماده در `scripts/schemas/site-spec.schema.json`) و اجرا کنید:

```bash
npm run site:apply -- --spec=site-spec.json --dry-run
npm run site:apply -- --spec=site-spec.json
```

### روش ب — استودیوی بصری زنده در حالت توسعه (`/__studio/`)
هنگام اجرای `npm run dev` به آدرس زیر بروید (یا `npm run studio` را اجرا کنید):
- `http://localhost:3000/__studio/`
در بیلد نهایی (`npm run build`) استودیو به‌صورت خودکار غیرفعال می‌شود و خروجی ۱۰۰٪ استاتیک می‌ماند.

---

## ۴. کار با کامپوننت‌ها و چیدمان صفحات (`BLOCKS-REFERENCE.md`)

فایل `docs/BLOCKS-REFERENCE.md` به‌صورت خودکار از سورس TypeScript کامپوننت‌ها تولید می‌شود و شامل **تمام ۲۹ بلوک سکشن (۷ هیرو + ۲۲ سکشن ساختاری)، ۴ شوکیس تعاملی، `<CollectionBrowser />` و پریمیتیوهای UI** همراه با تمام Props، فیلدهای تو‌در‌تو و نمونهٔ آمادهٔ YAML است.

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
- برای صفحات غیرتخصصی نیز هر صفحه باید **فقط یک `<h1>`** داشته باشد (`SectionComposer` به‌طور خودکار اولین هیرو را `h1` می‌گذارد).
- تمام تصاویر صفحه و سایت را داخل `src/assets/` (مانند `src/assets/uploads/...` یا `src/assets/content/...`) بگذارید و با مسیر `"src/assets/..."` ارجاع دهید تا در بیلد بهینه‌سازی شوند.

---

## ۵. فارسی‌سازی، فونت‌های تجاری و سایت تک‌زبانه

- **تغییر زبان پیش‌فرض (بدون پیشوند URL) به فارسی**:
  `npm run i18n:set-default fa`
- **سایت تک‌زبانه (بدون حذف ساختار چندزبانه)**:
  در `client/config.json` مقدار `"ui": { "showLanguageSwitcher": false }` را قرار دهید (یا در صورت نیاز `npm run i18n:solo fa` را اجرا کنید).
- **فونت‌های تجاری فارسی (IRANSansX / Yekan Bakh / Peyda)**:
  فایل‌های `.woff2` دارای لایسنس را در `public/fonts/` قرار دهید، `@font-face` متناظر را در `client/styles.css` از حالت کامنت خارج کنید و در `client/config.json` مقدار `brand.rtlFontPreset` را تنظیم کنید.
- **قوانین RTL**: همیشه از کلاس‌های منطقی Tailwind (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`) استفاده کنید و گرادیان‌های افقی را با `rtl:bg-linear-l` قرینه کنید.

---

## ۵.۱ فرم‌های استاتیک و اتصال به API خارجی

خروجی سایت ۱۰۰٪ استاتیک (بدون سرور بک‌اند) است و تمام فرم‌های آماده (`ContactForm`، `NewsletterBanner`، `AuthFormCard` و فرم‌های خبرنامهٔ هیرو در `LandingHeroSplit` / `HeroInteractivePrompt`) داده‌ها را مستقیم از یک منبع تنظیمات واحد (`api` در `client/config.json` و متغیرهای `PUBLIC_*` در `.env`) می‌خوانند:
- **تنظیمات متمرکز `api`**: از طریق بخش `api` در `client/config.json` (یا تب `Config & Branding -> analytics` و بخش `.env` در `/__studio/`) می‌توانید `provider` (`custom`، `web3forms`، `formspree`، `basin` یا `webhook`)، `baseUrl`، `accessKey`، `turnstileSiteKey`، `requirePrivacyConsent` و مسیرهای `endpoints` و `redirects` را تنظیم کنید.
- **بازنویسی با `.env`**: متغیرهای `PUBLIC_API_PROVIDER`، `PUBLIC_API_BASE_URL`، `PUBLIC_CONTACT_API_URL`، `PUBLIC_NEWSLETTER_API_URL`، `PUBLIC_WEB3FORMS_KEY` و `PUBLIC_TURNSTILE_SITE_KEY` در هر محیط ساخت به‌صورت خودکار روی تنظیمات پایه اعمال می‌شوند (همچنین با `--api-provider` در `npm run client:bootstrap`).
- **افزودن فرم‌های سفارشی جدید**: اگر در قالب اختصاصی مشتری فرم جدیدی (مثل فرم ثبت سفارش یا دریافت پیش‌فاکتور) نیاز دارید، کلید آن را در `api.endpoints.<key>` و `api.redirects.<key>` ثبت کنید و با تابع `submitExternalForm()` (در `src/libs/api/client.ts`) و پیکربندی سمت مرورگر `CLIENT_API_CONFIG` (`src/libs/config/client.ts`) مستقیماً به API خارجی متصل شوید.

---

## ۶. چک‌لیست نهایی قبل از تحویل به مشتری

پیش از بیلد و انتشار نهایی روی سرور یا Cloudflare Pages / Netlify:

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

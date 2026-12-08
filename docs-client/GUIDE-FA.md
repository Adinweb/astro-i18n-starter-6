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

## ۲. نردبان سفارشی‌سازی (طراحی در `client/` بدون دست‌کاری UI و هسته)

| هدف | کجا را ویرایش کنیم؟ | فرمان مرتبط |
| :--- | :--- | :--- |
| **هویت برند، تم رنگی OKLCH، فونت، لوگو (`byLocale`)، SEO، فرم و آنالیتیکس** | `client/config.json` (`brand.*`) و `client/styles.css` (`:root` / `[data-theme='dark']`) | `npm run site:apply` یا `site:init` |
| **منوی هدر، دراور موبایل، فوتر و دکمه CTA** | بخش `ui.navigation` و `ui.ctaPage` در `client/config.json` یا `client/navigation.ts` | — |
| **بازطراحی هدر پیش‌فرض، دراور موبایل یا فوتر** | `CLIENT_LAYOUT_TEMPLATES` (`header`، `mobileDrawer`، `footer`) در `client/templates/index.ts` | رجوع به `page-composition.md` |
| **صفحهٔ اصلی و صفحات ایستا با بلوک‌های آماده** | `ui.homeSections` در `client/config.json` یا `sections` در `.mdx` صفحات | رجوع به `docs/BLOCKS-REFERENCE.md` |
| **ساخت بلوک سکشن اختصاصی یا جایگزینی بلوک‌های آماده** | فایل `.astro` در `client/blocks/` و ثبت `CLIENT_BLOCKS` / `CLIENT_HERO_BLOCKS` در `client/blocks/index.ts` | رجوع به `page-composition.md` |
| **تغییر قالب پیش‌فرض همهٔ صفحات یا قالب اختصاصی صفحه/مجموعه** | `CLIENT_PAGE_TEMPLATES` (`default`، `home`، `<name>`) و `CLIENT_COLLECTION_TEMPLATES` در `client/templates/index.ts` | — |
| **انواع محتوای جدید (محصولات، خدمات، گالری و…)** | بخش `content.types` در `client/config.json` | `npm run content:sync` و `content:new` |
| **سفارشی‌سازی هدر و پس‌زمینهٔ بالای صفحات و مجموعه‌ها** | `content.types.<key>.hero.{index,entry}` در `client/config.json` یا `hero` / `heroBackground` / `heroBackdrop` / `heroSurface` در فرانت‌متر | استودیوی `/__studio/` یا CLI |
| **تزریق المان به نقاط مشخص هدر/فوتر/پست** | `client/LayoutHooks.astro` و `client/CollectionHooks.astro` | — |
| **ترجمه‌ها، تقویم زبان (`calendar`) و زبان پیش‌فرض** | `client/messages/<locale>.json` و `client/locales.json` | `npm run i18n:sync-keys` و `i18n:add-batch` |
| **تغییر کامل سطوح تم روشن/تیره، فونت تجاری فارسی و آیکون جدید** | `client/styles.css`، `client/icons.ts`، `client/ClientIcons.astro` | — |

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

## ۴. تفکیک لایه‌های UI/هسته از لایهٔ طراحی مشتری در `client/`

در این ساختار، کامپوننت‌های پایه و زیرساختی (`ui/`، `core/`، `chrome/` و `blocks/` در `src/components/`) کاملاً ایزوله و قفل هستند و نیازی به ویرایش ندارند؛ تمام طراحی بصری اختصاصی مشتری در `client/blocks/` و `client/templates/` انجام می‌شود:
1. **بلوک‌های سکشن اختصاصی یا بازطراحی‌شده (`client/blocks/`)**: کامپوننت `.astro` را در `client/blocks/` بسازید و در `client/blocks/index.ts` داخل `CLIENT_BLOCKS` ثبت کنید (اگر نام یک بلوک آماده مثل `"LandingHeroSplit"` را بدهید، همان بلوک جایگزین می‌شود؛ برای بلوک‌های هیرو نام را در `CLIENT_HERO_BLOCKS` هم قرار دهید تا `<h1>`/`<h2>` خودکار مدیریت شود). بلافاصله در `sections:` و `ui.homeSections` قابل استفاده است.
2. **هدر، دراور موبایل و فوتر پیش‌فرض (`client/templates/`)**: کامپوننت‌ها را بسازید و در `CLIENT_LAYOUT_TEMPLATES` (`header`، `mobileDrawer`، `footer`) در `client/templates/index.ts` ثبت کنید.
3. **قالب صفحات و مجموعه‌ها (`client/templates/`)**: با `CLIENT_PAGE_TEMPLATES` (`default`، `home`، `<name>`) قالب پیش‌فرض همهٔ صفحات یا صفحهٔ مشخص را تغییر دهید و با `CLIENT_COLLECTION_TEMPLATES` ایندکس و جزئیات وبلاگ یا مجموعه‌های سفارشی (`"blog:index"`، `"projects:entry"` و…) را سفارشی کنید.
4. **هلپرهای آماده**: تمام Props و مسیرهای استاندارد (`@/layouts/BaseLayout.astro`، `@/components/core/{BrandLogo,HorizontalNavItem,ThemeToggle,LanguageSwitcher,PageHero,PageHeader,PageSection,SectionComposer,CollectionBrowser,ContactForm}.astro` و `@/components/ui/{Button,Icon,IconButton}.astro`) بدون نیاز به خواندن کد هسته در مرجع `.agents/skills/client-site-builder/references/page-composition.md` مستند شده است.

---

## ۵. کار با بلوک‌ها، MDX خودتزریق و چیدمان YAML (`BLOCKS-REFERENCE.md`)

فایل `docs/BLOCKS-REFERENCE.md` شامل **تمام ۳۴ بلوک سکشن (۸ هیرو + ۲۶ سکشن ساختاری)، `<CollectionBrowser />` و هلپرهای پایهٔ UI** است و در هر دو حالت زیر کار می‌کند:
- **حالت ۱ — نویسندگی تمیز MDX بدون `import` (پیشنهادی برای ویرایش دستی)**: داخل فایل‌های `.mdx` نیازی به نوشتن خط `import` یا تکرار `locale="fa"` نیست. تمام ۳۴ بلوک، `CLIENT_BLOCKS`، `<PageSection>`، `<CollectionBrowser />` و پریمیتیوهای UI به‌صورت خودکار تزریق می‌شوند، مسیر `"src/assets/..."` یا `./photo.jpg` خودکار به WebP تبدیل می‌شود، اولین بلوک Hero پیش‌بارگذاری LCP در `<head>` می‌گیرد و توالی `<h1>`/`<h2>` خودکار حفظ می‌شود.
- **حالت ۲ — آرایهٔ اعلان‌محور `sections:` در فرانت‌متر / `ui.homeSections` و همگام‌سازی در Studio (`/__studio/`)**: Studio صفحات نوشته‌شده با MDX تمیز را هم می‌خواند و امکان جابه‌جایی بین ذخیرهٔ YAML و خروجی MDX تمیز را (بدون تخریب متن یا کدهای دستی) فراهم می‌کند.
- پس‌زمینهٔ سکشن‌های پشت‌سرهم را بین `surface: "default"` و `"surface"` یا `"subtle"` متناوب کنید و در هر بلوک یا `<PageSection>` می‌توانید یکی از **۱۱ پترن آمادهٔ پس‌زمینه (`backdrop`)** را انتخاب کنید (`glow`، `grid`، `dots`، `orbital`، `wash`، `noise`، `net`، `aurora`، `stripes`، `spotlight` یا `none`).
- **تغییر طرح و پس‌زمینهٔ بالای صفحات `blog`، `projects`، مجموعه‌های سفارشی و `pages`**: بدون اجبار به تصویر بلور شدهٔ پیش‌فرض، می‌توانید از طریق `content.types.<key>.hero.{index,entry}` در `client/config.json` (یا مستقیم در فرانت‌متر هر ورودی) حالت `hero` (`"default"`، `"minimal"`، `"split"` با تصویر شفاف، یا `"none"`) و `heroBackground` (`"image-blur"`، `"image"` شفاف، `"backdrop"` بدون عکس با پترن، یا `"none"` سطح یک‌دست) به همراه `heroBackdrop` و `heroSurface` را تنظیم کنید.
- هر صفحه باید **فقط یک `<h1>`** داشته باشد (اولین هیرو در `sections:` یا بدنهٔ MDX یا عضو `CLIENT_HERO_BLOCKS` خودکار `<h1>` می‌شود).
- تمام تصاویر را داخل `src/assets/` قرار دهید و با مسیر `"src/assets/..."` یا نسبی `./` ارجاع دهید تا در بیلد به WebP بهینه‌سازی شوند.
- در `<CollectionBrowser />` می‌توانید با `initialFilters` و `lockedFilters` فهرست‌های ازپیش‌فیلترشده برای صفحات لندینگ بسازید.

---

## ۶. فارسی‌سازی، تقویم، انیمیشن، طراحی OKLCH و فرم‌ها

- **زبان پیش‌فرض فارسی (بدون پیشوند URL)**: `npm run i18n:set-default fa`
- **افزودن زبان با تقویم دلخواه**: `npm run i18n:add-lang -- ar --calendar=islamic-umalqura --with-content --from=en` (`persian` | `gregorian` | `islamic` | `islamic-umalqura`)
- **فرمت‌بندی بومی تاریخ و اعداد (`@/i18n/format`)**: در بلوک‌ها و قالب‌های اختصاصی `client/` به‌جای نصب کتابخانهٔ خارجی، از `formatDate`، `formatDateTime`، `formatNumber` و `formatYear` استفاده کنید تا تقویم و ارقام هر زبان خودکار اعمال شوند.
- **سایت تک‌زبانه**: `"ui": { "showLanguageSwitcher": false }` در `client/config.json` (یا `npm run i18n:solo fa`).
- **فونت‌های تجاری فارسی (IRANSansX / Yekan Bakh / Peyda)**: فایل‌های `.woff2` دارای لایسنس را در `public/fonts/` بگذارید، `@font-face` متناظر را در `client/styles.css` فعال کنید و فیلد `metadata.<locale>.typography.bodyPreset` را در `client/locales.json` تنظیم کنید.
- **طراحی، تم و رنگ‌های OKLCH**: ابتدا `brand.preset` یا `brand.primaryColor`/`accentColor` و `brand.defaultTheme` را در `client/config.json` بگذارید تا توکن‌های کنتراست‌سنجی‌شدهٔ روشن/تیره خودکار تولید شوند. برای تغییر کامل پس‌زمینه و سطوح تم روشن/تیره (`--theme-bg`, `--theme-surface`, `--theme-fg`, `--theme-glass` و…) مقادیر `:root` و `:root[data-theme='dark']` را در `client/styles.css` بازنویسی کنید (اولویت بالاتر از پیش‌فرض‌ها تضمین شده است). همچنین در هدر/دراور/فوتر اختصاصی می‌توانید از `<ThemeToggle variant="ghost" />` یا دکمهٔ سفارشی با `data-theme-toggle` استفاده کنید. هنگام تبدیل کد آماده به بلوک `client/blocks/` از `npm run block:adapt -- --file=...` استفاده کنید.
- **انیمیشن و اسکرول نرم (`ui.motion` + ChronoTrig v6.2.0)**: تنظیمات سرعت، فاصله، موبایل و Lenis را از `ui.motion` در `client/config.json` تغییر دهید و برای انیمیشن‌های ظاهرشدن و استگر بدون کتابخانهٔ خارجی از ویژگی‌های `data-trig`، `data-trig-stagger`، `data-trig-once="true"` و `data-trig-direction="start|end"` استفاده کنید.
- **لوگوی اختصاصی هر زبان**: در `brand.logo.byLocale` برای هر زبان لوگوی روشن/تیره مجزا تعریف کنید.
- **فرم‌های استاتیک و چندمنظوره (`api`)**: تنظیمات از `api` در `client/config.json` و `.env` خوانده می‌شود؛ برای فرم‌های تخصصی کلید `api.endpoints.<formKey>` را تعریف کرده و به `ContactSplitSection` یا `ContactForm` بدهید.
- **قوانین RTL**: همیشه از کلاس‌های منطقی Tailwind (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`) و گرادیان قرینه (`rtl:bg-linear-l`) استفاده کنید و کدهای لاتین میان‌متن را داخل `<bdi dir="ltr">` قرار دهید.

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

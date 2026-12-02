# گزارش تجربه استفاده از CLI، باگ‌های هسته تمپلیت و پیشنهادات بهبود

این مستند بر اساس تجربه واقعی پیاده‌سازی پروژه مشتری **GERMANCERT** روی این تمپلیت استارتر Astro v7 (در حالت `mode:client` و تک‌زبانه `de`) تهیه شده است.

---

## ۱. وضعیت اجرای ابزارهای CLI تمپلیت

در طول پیاده‌سازی از اسکریپت‌های اختصاصی CLI تمپلیت استفاده شد و بخش عمده آن‌ها به‌درستی و بسیار سریع عمل کردند:

- **ابزارهای موفق و بدون مشکل:**
  - `mode:client` و `mode:status` (جداسازی لایه مشتری و فعال‌سازی گاردهای دسترسی)
  - `site:reset -- --clean-starter --backup --yes` (پاک‌سازی امن استارتر و تهیه بکاپ خودکار)
  - `i18n:add-lang`، `i18n:remove-lang`، `i18n:set-default` و `i18n:sync-keys` (تغییر زبان پیش‌فرض به آلمانی `de`، همگام‌سازی کلیدها و حذف `en`/`fa`)
  - `assets:generate -- --from-logo=... --force` (تولید خودکار favicon، آیکون‌های PWA و `og-default.png`)
  - `content:sync`، `upstream:check`، `smoke` و `link:check` (بسیار دقیق در کشف باگ‌های خروجی HTML و لینک‌های شکسته)
  - `handoff:report` (تولید گزارش تحویل تمیز)

- **مواردی که با باگ یا رفتار غیرمنتظره در هسته مواجه شدند** در بخش ۲ به تفصیل آمده‌اند.

---

## ۲. باگ‌های کشف‌شده در هسته و معماری تمپلیت

### باگ ۱ — خراب شدن لوگوی `.svg` در Astro v7 (`BrandLogo`)
- **شرح مشکل:** در مستندات (`provisioning-and-config.md`) مسیر استاندارد لوگو `src/assets/brand/logo.svg` معرفی شده و `assets:generate` نیز همین فرمت را می‌سازد؛ اما در Astro v7 ایمپورت فایل `.svg` به‌جای `ImageMetadata` یک **کامپوننت Astro SVG** برمی‌گرداند. در نتیجه `BrandLogo` تابع کامپوننت را داخل ویژگی `src` تگ `<img>` قرار می‌دهد:
  ```html
  <img src="(...args) => { if (!validateArgs(args)) throw new AstroError(...); return cb(...args); }" ...>
  ```
- **پیامد:** در تمام ۱۷ صفحه خروجی `dist/` (در هدر، منوی موبایل و فوتر) تصویر لوگو شکسته بود و `npm run link:check` روی همه صفحات خطا داد. حتی تنظیم مسیر `"/brand/logo.svg"` از پوشه `public/` نیز همچنان به مقدار پیش‌فرض `.svg` برگشت و همان خروجی خراب را ساخت.
- **راه‌حل موقت در لایه مشتری:** تبدیل لوگوها به فایل رستر `src/assets/brand/logo.png` و `logo-dark.png`.
- **اصلاح پیشنهادی در هسته:**
  1. یا ایمپورت فایل‌های `.svg` برند با `?url` (یا رندر مستقیم کامپوننت SVG وقتی خروجی `typeof === 'function'` است) انجام شود؛
  2. و در صورت استفاده کاربر از مسیر `public/` مانند `"/brand/logo.svg"`، رزولور بدون بازگشت به `app.config.json` همان رشته URL را رندر کند.

---

### باگ ۲ — شکست `tsc --noEmit` و `vitest` در حالت تک‌زبانه (`locales: ["de"]`)
- **شرح مشکل:** وقتی زبان‌های `en` و `fa` برای یک پروژه تک‌زبانه غیرپیش‌فرض (مثلاً فقط `de`) حذف می‌شوند، تایپ `Locale` در `src/i18n/locales.ts` به `"de"` محدود (narrow) می‌شود. این موضوع باعث خطای کامپایل در فایل‌های هسته و تست‌های استارتر می‌شود:
  1. در `src/pages/llms.txt.ts` (خط `125`) فیلتر کردن `DEFAULT_LOCALE` از آرایه یک‌عضوی `LOCALES` باعث می‌شود نوع نتیجه به `never[]` تبدیل شود و خطای `Property 'name' does not exist on type 'never'` رخ دهد.
  2. تست‌های هسته (`src/i18n/icu.test.ts`، `src/i18n/paths.test.ts`، `src/libs/config/navigation.test.ts`، `src/libs/content/og-card.test.ts`، `src/libs/content/schema-config.test.ts`، `src/libs/content/service.test.ts` و `src/libs/content/studio.test.ts`) به‌صورت هاردکد شده از `'en'` و `'fa'` استفاده می‌کنند که در نتیجه `npm run lint` (`tsc --noEmit`) با ده‌ها خطا و `vitest` با ۱۶ فایل تست شکست می‌خورد، در حالی که خود کد پروژه مشتری (`client/` و `src/content/`) بدون خطاست.
- **اصلاح پیشنهادی در هسته:**
  - در `src/pages/llms.txt.ts` آرایه با `(LOCALES as readonly Locale[])` یا گارد طول آرایه تایپ‌دهی شود تا حالت تک‌زبانه تایپ `never` تولید نکند.
  - بین تست‌ها و تایپ‌چک **فریم‌ورک استارتر** (`test:core`) و **اعتبارسنجی پروژه مشتری** (`check:client` / `lint:client` که فقط `client/` و `src/content/` و صفحات غیرتستی را چک کند) تفکیک ایجاد شود، یا تست‌های هسته بر اساس مقادیر نمونه ایزوله (mock config) اجرا شوند نه `client/locales.json` زنده پروژه.

---

### باگ ۳ — عدم تطابق مستندات و اسکیمای اعتبارسنجی (۳ مورد)
1. **پشتیبانی از `hero: "split"` در صفحات MDX:**
   - در `docs-client/skills/client-site-builder/references/content-i18n-rtl.md` و `page-composition.md` مقدار `hero: "split"` برای frontmatter صفحات مجاز معرفی شده، اما `scripts/audit-i18n.mjs` آن را رد می‌کند (`FATAL: Invalid hero "split" ... expected "none", "minimal", "default", or boolean`).
2. **استفاده از `contentType` در `ui.navigation.footerColumns`:**
   - در سیستم منو مفهوم `contentType` (`"blog"` / `"projects"`) پشتیبانی می‌شود، اما اعتبارسنج Zod مربوط به `footerColumns[].items` در زمان `astro build` فقط `"group"` یا `"href"` را می‌پذیرد و با `Footer navigation item must specify either "group" or "href"` بیلد را متوقف می‌کند (در نتیجه کاربر مجبور به هاردکد `href: "/magazin/"` می‌شود).
3. **ناهمخوانی `Props` بلاک‌ها با `docs-client/BLOCKS-REFERENCE.md`:**
   - در بخش Conventions نوشته شده هر ۲۹ بلاک از `surface` و `class` پشتیبانی می‌کنند، اما در عمل `PromoBanner` پراپ `surface` را نمی‌پذیرد و `TestimonialMarquee` پراپ `class` را در تایپ `Props` ندارد.
   - برای `SwipeableTabs` (برخلاف `FeatureTabsSection`) فیلدهای `id`، `image`، `imageAlt` و `cta` در `SwipeableTabItem` وجود ندارند ولی جزئیات دقیق `SwipeableTabItem` در بخش `Interactive Showcases (5)` مستند نشده است.

---

### باگ ۴ — خطای کاذب `mtime` در `doctor:handoff` بلافاصله بعد از `messages:compile`
- **شرح مشکل:** اگر `client/messages/<locale>.json` ویرایش شود و سپس `npm run messages:compile` یا `npm run build` اجرا شود، Paraglide فایل‌هایی از `src/paraglide/` را که محتوای باینری/کدشان تغییر نکرده (مثل `runtime.js`) بازنویسی نمی‌کند و `mtime` آن‌ها قدیمی‌تر از `client/messages/*.json` می‌ماند. به همین دلیل `npm run doctor:handoff` بلافاصله خطای زیر را می‌دهد:
  `❌ Message dictionaries or client/locales.json changed after src/paraglide/ was compiled.`
  فقط با حذف دستی `src/paraglide` و `.paraglide-work` قبل از کامپایل مشکل برطرف شد.
- **اصلاح پیشنهادی در هسته:** `scripts/messages-compile.mjs` یک فایل مهر زمانی/هش (مثلاً `src/paraglide/.build-stamp.json`) بنویسد یا `scripts/doctor.mjs` به‌جای مقایسه `mtime` فایل‌ها، هش محتوایی (content hash) دیکشنری‌ها و `client/locales.json` را با آخرین بیلد مقایسه کند.

---

### باگ ۵ — خطای دسترسی‌پذیری (WCAG) در `SiteTopBanner` غیرفعال
- **شرح مشکل:** حتی زمانی که در `client/config.json` مقدار `"ui.topBanner": { "enabled": false, "items": [] }` تنظیم شده، هسته باز هم تگ زیر را در DOM رندر می‌کند:
  `<div data-site-top-banner-region aria-label="Seitenhinweis" ...>`
  در اجرای `npm run qa:browser -- --quick` موتور `axe-core` این تگ را به‌عنوان نقض جدی WCAG گزارش می‌دهد (`aria-prohibited-attr`: تگ `<div>` بدون `role` مجاز نباید `aria-label` داشته باشد).
- **اصلاح پیشنهادی در هسته:** وقتی `topBanner.enabled === false` است کانتینر رندر نشود یا تگ `<aside>` / `role="region"` داشته باشد.

---

### باگ ۶ — بودجه سخت‌گیرانه `JS payload <= 180 KB` در `qa:browser`
- **شرح مشکل:** هنگام ترکیب بلاک‌های تعاملی متعدد در صفحه اصلی (`BentoGrid`، `SwipeableTabs`، `CarouselSection`، `LatestPostsCarousel`، `TestimonialMarquee`، `ParallaxSection` و `ContactSplitSection`) حجم کل JS صفحه اصلی به `184.2 KB` رسید و باعث شکست چک `JS payload <= 180 KB` در `qa:browser` شد.
- **اصلاح پیشنهادی در هسته:**
  - لود تنبل (Lazy Hydration با `IntersectionObserver`) اسکریپت‌های سنگین‌تر مانند `Embla` یا `ContactForm` زمانی که در صفحه پایین‌تر از fold قرار دارند؛
  - یا تفکیک بودجه بر اساس پروفایل صفحه (ساده در برابر Landing جامع).

---

### باگ ۷ — هشدارهای غیرضروری `Unused client dictionary key` برای زبان‌های غیرپیش‌فرض
- **شرح مشکل:** برای زبانی که در `messages/core/` وجود ندارد (مثل `de`)، دستور `i18n:sync-keys` تمام ۶۹۴ کلید هسته را به `client/messages/de.json` منتقل می‌کند؛ سپس `audit-i18n` روی ۱۵ کلیدی که از کامپوننت‌های استارتر استفاده نشده‌اند (`block_hero_centered_f1_*`، `blog_filter_*` و...) هشدار «کلید بدون استفاده» می‌دهد.
- **اصلاح پیشنهادی:** کلیدهای پایه هسته در `audit-i18n` از کلیدهای سفارشی مشتری تفکیک شوند تا هشدارها فقط خطاهای واقعی دیکشنری را نشان دهند.

---

## ۳. پیشنهادات کاربردی برای ارتقای تمپلیت استارتر

1. **پراپ `direction?: 'start' | 'end'` و `pauseOnHover` برای `TestimonialMarquee`:**
   - بسیاری از صفحات فرود مدرن از دو ردیف Marquee در خلاف جهت هم استفاده می‌کنند. افزودن `direction?: 'start' | 'end'` (یا `reverse?: boolean`) و یکپارچه‌سازی آن با `speed` در خود `TestimonialMarquee.astro` نیاز به نوشتن کامپوننت سفارشی در `client/blocks/` را از بین می‌برد.
2. **هم‌ترازی `SwipeableTabs` با `FeatureTabsSection` (پشتیبانی اختیاری از `cta` و `image`):**
   - داشتن لینک CTA در پایین هر تب در `SwipeableTabs` برای صفحات معرفی خدمات/محصولات بسیار پرکاربرد است؛ افزودن `cta?: ActionLink` به `SwipeableTabItem` این کامپوننت را بسیار کاربردی‌تر می‌کند.
3. **پشتیبانی یکپارچه از `{ "contentType": "blog" | "projects" }` در `footerColumns`:**
   - وقتی `content.types.blog.base` به `/magazin/` یا `projects.base` به `/referenzen/` تغییر می‌کند، لینک فوتر هم باید بدون نیاز به هاردکد دستی `href` به‌صورت خودکار به‌روز شود.
4. **دستور سریع `npm run check:client` در حالت `mode:client`:**
   - وجود یک اسکریپت رسمی که در حالت تک‌زبانه یا پروژه مشتری، فقط `messages:compile` + `audit:i18n` + `astro check` بدون خطاهای تست‌های داخلی `en/fa` + `doctor:handoff` را اجرا کند، فرآیند توسعه روی پروژه‌های واقعی مشتری را بسیار روان‌تر می‌کند.
5. **مقداردهی کامل‌تر آرایه‌های `BentoGrid` از طریق `props` (بدون وابستگی صرف به کلیدهای پیش‌فرض):**
   - امکان ارسال لیست کارت‌ها یا لینک‌های اختصاصی‌تر در `BentoGrid` از طریق YAML / Props باعث می‌شود در پروژه‌های `sections:` (بدون نوشتن فایل `.astro` اختصاصی) هم کاملاً قابل شخصی‌سازی باشد.

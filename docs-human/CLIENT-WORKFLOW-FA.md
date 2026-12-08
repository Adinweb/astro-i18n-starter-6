# راهنمای قدم‌به‌قدم ساخت وب‌سایت مشتری (Studio + ویرایش مستقیم)

> **قانون طلایی مرز پروژه:** تمام تغییرات وب‌سایت مشتری فقط در `client/`، `src/content/`، `src/assets/`، `public/` و `.env` انجام می‌شود. فایل‌های هسته (`src/components/`، `src/layouts/`، `src/views/`، `src/pages/`، `src/libs/`، `src/styles/`، `src/i18n/`، `app.config.json`، `messages/core/` و `scripts/`) را هرگز تغییر ندهید (و اگر با AI کار می‌کنید، حالت مشتری را فعال کنید تا حتی خوانده نشوند).

---

## آماده‌سازی سریع ابزارها

- **روش Studio:** با اجرای `npm run dev` به نشانی `http://localhost:3000/__studio/` بروید (دارای پیش‌نمایش زندهٔ دسکتاپ/تبلت/موبایل، مدیر رسانه و چک‌لیست سلامت). برای پنل مستقل می‌توانید `npm run studio` (`http://127.0.0.1:4322/`) را اجرا کنید. *(در بیلد نهایی `npm run build` به‌طور خودکار حذف می‌شود.)*
- **روش مستقیم و CLI:** پس از `npm install`، در صورت کار با AI حالت مستندات مشتری را فعال کنید:
  ```bash
  npm run mode:client -- --reset --yes
  ```

---

## گام ۱: پاک‌سازی محتوای دمو و راه‌اندازی اولیه

پیش از شروع، تنظیمات و محتوای نمونهٔ استارتر را پاک کنید و مشخصات پایه را بسازید.

- **روش Studio:**
  1. به تب **`6. CLI Tools & Build`** بروید و با دکمه‌های **`starter:seed --clean`** یا **`site:reset`** (ترجیحاً **`site:reset --backup`**) دمو را پاک کنید.
  2. به تب **`1. Project & Wizard`** بروید؛ نام پروژه، `metadata.json` و متغیرهای `.env` (مانند `SITE_URL`) را تنظیم کنید و با **Site Wizard** یکی از قالب‌های آماده (`corporate`، `agency`، `medical`، `legal`) یا ساختار پایه را تولید کنید.
- **روش مستقیم و CLI:**
  - بوت‌استرپ یک‌مرحله‌ای تمیز:
    ```bash
    npm run client:bootstrap -- --client-docs --reset --seed=clean --yes
    ```
  - یا ساخت کل سایت از روی یک فایل مشخصات `site-spec.json` (به‌خصوص مناسب برای کار با AI):
    ```bash
    npm run site:apply -- --spec=site-spec.json --dry-run
    npm run site:apply -- --spec=site-spec.json
    ```
  - و تنظیم دامنه در `.env`:
    ```env
    SITE_URL=https://client-domain.com
    ```

---

## گام ۲: زبان پیش‌فرض، تقویم و چندزبانه‌سازی

زبان‌های سایت، جهت (RTL/LTR)، تقویم و متون رابط کاربری را مشخص کنید.

- **روش Studio:**
  1. به تب **`5. Locales & Dictionary`** بروید.
  2. زبان‌ها را ویرایش، اضافه (`i18n:add-lang` با امکان کپی محتوا `--with-content`) یا حذف کنید، زبان پیش‌فرض را تغییر دهید (`i18n:set-default`) یا سایت را تک‌زبانه کنید (`i18n:solo`).
  3. در جدول **ماتریس ترجمه**، کلیدهای `[TODO:]` را ویرایش کرده و با ذخیره، Paraglide را خودکار کامپایل کنید؛ یا کلید جدید (`i18n:add`) به دیکشنری کلاینت اضافه کنید.
- **روش مستقیم و CLI:**
  - تنظیم زبان‌ها و تقویم (`persian` | `gregorian` | `islamic` | `islamic-umalqura`) در `client/locales.json` یا با CLI:
    ```bash
    npm run i18n:set-default fa
    npm run i18n:add-lang -- ar --calendar=islamic-umalqura --with-content --from=en
    npm run i18n:solo fa   # فقط برای سایت تک‌زبانه (یا ui.showLanguageSwitcher: false)
    ```
  - همگام‌سازی و افزودن ترجمه‌ها در `client/messages/<locale>.json`:
    ```bash
    npm run i18n:sync-keys
    npm run i18n:add -- --category=cta --key=quote --en="Request Quote" --fa="درخواست پیش‌فاکتور"
    ```

---

## گام ۳: برندینگ، رنگ، فونت، لوگو، ناوبری و فرم‌ها

ظاهر، هویت بصری، منوها و اتصال فرم‌های استاتیک را پیکربندی کنید.

- **روش Studio:**
  1. از نوار بالا **Media Manager** را باز کنید، تصاویر و لوگو را آپلود کنید (خودکار در `src/assets/uploads/` و `src/assets/brand/` ذخیره می‌شوند) و با یک کلیک به‌عنوان لوگوی روشن/تیره یا تصویر OG تنظیم کنید.
  2. به تب **`2. Config & Branding`** بروید و در ۷ زیرتب کار را پیش ببرید:
     - **Site & Authors:** نام سایت، عنوان، توضیحات، نویسندگان و تاریخچه.
     - **Brand, Colors & Logo:** پالت رنگ با کنترل زندهٔ کنتراست WCAG، پروفیل تایپوگرافی هر زبان (`typography` در `client/locales.json` / تب Locales)، لوگوی مجزا برای هر زبان (`byLocale`) و تولید آیکون‌های PWA/OG (`assets:generate --brand-only`).
     - **UI, Navbar & Motion:** نوع هدر/فوتر، انیمیشن ChronoTrig/Lenis و چینش سکشن‌های صفحهٔ اصلی (`homeSections`).
     - **Top Banner & QuickContact:** بنر اطلاع‌رسانی بالای سایت و ویجت تماس سریع (تلفن، واتساپ، تلگرام).
     - **Business, Social & Blog:** اطلاعات تماس، آدرس، ساعت کاری، شبکه‌های اجتماعی و تنظیمات وبلاگ.
     - **Analytics, Cookies & API:** تنظیم ارائه‌دهندهٔ فرم‌های استاتیک (`web3forms`، `formspree`، `basin`، `webhook`، `custom`)، `formKey` اختصاصی، Turnstile و اسکریپت‌های آنالیتیکس رضایت‌محور.
     - **Menus, Navigation & Server:** ویرایشگر درختی منوها (`header`، `drawer`، `footer`، `legal`) و ریدایرکت‌ها.
- **روش مستقیم و CLI:**
  - ویرایش فایل `client/config.json` برای تمام بخش‌های `site`، `brand`، `ui` (شامل `navigation` و `homeSections`)، `business`، `analytics` و `api` (در `docs/BLOCKS-REFERENCE.md` و رفرنس‌های `docs-client` ساختار کامل موجود است).
  - قرار دادن لوگو و تصاویر در `src/assets/brand/` و `src/assets/uploads/` (برای تبدیل PNG/JPGهای قدیمی `public/uploads/` به WebP: `npm run media:optimize`).
  - برای **فونت تجاری فارسی** (مثل IRANSansX / Yekan Bakh / Peyda): فایل‌های `.woff2` را در `public/fonts/` قرار داده و `@font-face` را در `client/styles.css` فعال کنید.
  - برای استایل‌های تکمیلی، آیکون جدید یا تزریق کد به هدر/فوتر: از `client/styles.css`، `client/icons.ts`، `client/ClientIcons.astro` و `client/LayoutHooks.astro` استفاده کنید.

---

## گام ۴: تعریف کالکشن‌ها و تنظیمات قابل تغییر کارفرما (CMS)

اگر سایت علاوه‌بر صفحات و وبلاگ نیاز به کالکشن‌هایی مثل «محصولات»، «خدمات» یا «پزشکان» دارد:

- **روش Studio:**
  1. به تب **`3. CMS & Schemas`** بروید و با **`+ ایجاد نوع محتوای جدید`** کالکشن را با فیلدهای سفارشی، فیلترهای `<CollectionBrowser />` و برچسب‌های چندزبانه بسازید (یا کالکشن‌های بلااستفاده را با دکمهٔ Disable غیرفعال کنید).
  2. دکمهٔ همگام‌سازی **`.pages.yml` (`content:sync`)** را بزنید.
  3. در بخش **`client/cms.json`** مقادیر قابل ویرایش توسط کارفرما (تلفن، واتساپ، بنر بالا، ریدایرکت‌ها) را بدون دست‌زدن به `client/config.json` ثبت کنید.
- **روش مستقیم و CLI:**
  - تعریف یا تغییر اسکیما در بخش `content.types` داخل `client/config.json`.
  - غیرفعال کردن کالکشن بلااستفاده (هرگز پوشه را دستی پاک نکنید) و همگام‌سازی Pages CMS:
    ```bash
    npm run content:disable projects
    npm run content:sync
    ```
  - ثبت تنظیمات سطح کارفرما در `client/cms.json`.

---

## گام ۵: ساخت صفحات، چیدمان سکشن‌ها و تولید محتوا

صفحات لندینگ و محتوای چندزبانه را بسازید و سکشن‌ها را بچینید.

- **روش Studio:**
  1. به تب **`4. Pages & Content`** بروید و روی ساخت آیتم جدید کلیک کنید (پریست `Standard` یا `Landing`، افزودن خودکار به منو و انتشار فوری).
  2. برای صفحات، از بخش **«سکشن‌ها»** بلوک‌های آماده (مانند `LandingHeroSplit`، `FeatureCardGrid`، `FaqAccordion`، `CtaBanner`) را اضافه، جابه‌جا یا ویرایش کنید و خروجی را در پنل پیش‌نمایش زنده (`👁`) ببینید.
  3. در ویرایشگر MDX، از **پیش‌نمایش SERP گوگل**، **مبدل زنده تاریخ شمسی ⇄ میلادی**، **مقایسه با زبان مرجع** و درج مستقیم تصویر از Media Manager استفاده کنید.
- **روش مستقیم و CLI:**
  - ساخت سریع محتوا با CLI:
    ```bash
    npm run new:page -- services --title:fa="خدمات" --slug:fa="خدمات" --add-to-nav --publish
    npm run new:post -- first-news --title:fa="اولین خبر" --publish
    npm run content:new -- <collection> <group-key>
    ```
  - چیدمان صفحه در فرانت‌متر فایل `src/content/pages/<group>/<locale>.mdx` با استفاده از لیست بلوک‌ها و Propsها در `docs/BLOCKS-REFERENCE.md` (در صورت نیاز به فیلد `sections: [{ block, props }]`، `hero: "none"`، `container: "canvas"` و `flushTop: true`).
  - رعایت نکات کلیدی: هر صفحه **فقط یک `<h1>`** داشته باشد، `surface` سکشن‌های متوالی را بین `"default"` و `"surface"`/`"subtle"` متناوب کنید و در MDX تصاویر را با مسیر `"src/assets/..."` بدهید. برای صفحات اختصاصی کاملاً کدنویسی‌شده می‌توانید قالب را در `client/templates/index.ts` ثبت کرده و در `template:` فرانت‌متر استفاده کنید.

---

## گام ۶: بررسی سلامت، QA و تحویل نهایی به مشتری

پیش از استقرار نهایی، تمام تست‌های فنی، i18n و سئو را پاس کنید.

- **روش Studio:**
  1. از نوار بالا **Health & Pre-Handoff Checklist** را باز کنید تا موارد جاافتاده (مثل `SITE_URL`، `STAGING_NOINDEX` یا کلیدهای `[TODO:]`) را ببینید.
  2. در تب **`6. CLI Tools & Build`** دکمه‌های **`doctor --handoff`**، **`audit:i18n`**، **`upstream:check`**، **`npm run build`**، **`smoke`**، **`link:check`** و **`handoff:report (Write)`** را اجرا کنید.
  3. برای تحویل پنل ساده به کارفرما در محیط لوکال، Studio را با `?simple=1` باز کنید (یا فایل `.pages.yml` را برای کار با Pages CMS در گیت آماده بگذارید).
- **روش مستقیم و CLI:**
  1. در `.env` مطمئن شوید `SITE_URL` روی دامنهٔ واقعی است و `STAGING_NOINDEX=true` وجود ندارد.
  2. زنجیرهٔ بررسی و بیلد نهایی را اجرا کنید:
     ```bash
     npm run check:quick
     npm run upstream:check
     npm run audit:i18n -- --quiet
     npm run doctor:handoff
     npm run build && npm run smoke && npm run link:check
     npm run handoff:report   # تولید گزارش تحویل HANDOFF-REPORT.md
     ```
  3. خروجی استاتیک نهایی در پوشهٔ `dist/` (همراه با ایندکس جستجوی Pagefind) آمادهٔ آپلود روی Cloudflare Pages، Vercel، Netlify یا هر هاست استاتیک است.

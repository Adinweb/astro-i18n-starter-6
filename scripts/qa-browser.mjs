#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { launchQaChromium, resolveChromiumExecutable } from './lib/chromium.mjs';
import { resolveDistFile, startDistStaticServer } from './lib/static-server.mjs';
import { readLocaleConfig } from './lib/locales.mjs';
import { readMergedConfig } from './lib/config.mjs';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import {
  DEFAULT_CLS_BUDGET,
  DEFAULT_JS_BUDGET_KB,
  evaluateClsMetric,
  evaluateJsBudget,
  isTrackedAppScriptUrl,
  summarizeAxeViolations,
} from './lib/qa-metrics.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.resolve(rootDir, 'dist');

if (!fs.existsSync(distDir)) {
  console.error('❌ dist/ directory not found. Run "npm run build" before "npm run qa:browser".');
  process.exit(1);
}

const isQuick = process.argv.includes('--quick');
const requireBrowser =
  process.argv.includes('--strict') || process.argv.includes('--require-browser');
const localeConfig = readLocaleConfig(rootDir);
const mergedConfig = readMergedConfig(rootDir);
const defaultLocale = localeConfig.defaultLocale || 'en';
const secondaryLocale =
  localeConfig.locales.find((loc) => loc !== defaultLocale) ?? null;

function resolvePageRoute(group, locale) {
  const mdxPath = path.join(rootDir, 'src', 'content', 'pages', group, `${locale}.mdx`);
  if (!fs.existsSync(mdxPath)) return null;
  const { data } = parseFrontmatter(fs.readFileSync(mdxPath, 'utf-8'));
  if (data.draft === true) return null;
  const slug = typeof data.slug === 'string' ? data.slug.trim() : '';
  if (!slug && group !== 'home') return null;
  const prefix = locale === defaultLocale ? '' : `/${locale}`;
  const candidate = slug ? `${prefix}/${slug}/` : `${prefix || ''}/`;
  return resolveDistFile(distDir, candidate) ? candidate : null;
}

const candidateRoutes = ['/'];
if (secondaryLocale && resolveDistFile(distDir, `/${secondaryLocale}/`)) {
  candidateRoutes.push(`/${secondaryLocale}/`);
}

if (!isQuick) {
  for (const [typeKey, typeCfg] of Object.entries(mergedConfig.content?.types ?? {})) {
    if (typeKey === 'pages' || typeCfg?.enabled === false || typeCfg?.index === false) continue;
    const base = typeCfg?.base || typeKey;
    const defaultPath = `/${base}/`;
    if (resolveDistFile(distDir, defaultPath)) {
      candidateRoutes.push(defaultPath);
    }
    if (secondaryLocale) {
      const secPath = `/${secondaryLocale}/${base}/`;
      if (resolveDistFile(distDir, secPath)) {
        candidateRoutes.push(secPath);
      }
    }
  }

  for (const group of ['contact']) {
    const defRoute = resolvePageRoute(group, defaultLocale);
    if (defRoute && !candidateRoutes.includes(defRoute)) candidateRoutes.push(defRoute);
    if (secondaryLocale) {
      const secRoute = resolvePageRoute(group, secondaryLocale);
      if (secRoute && !candidateRoutes.includes(secRoute)) candidateRoutes.push(secRoute);
    }
  }
}

const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 812 },
  { name: 'desktop', width: 1440, height: 900 },
];
const THEMES = isQuick ? ['light'] : ['light', 'dark'];

let checks = 0;
const failures = [];

function record(ok, label, detail = '') {
  checks += 1;
  if (!ok) {
    failures.push(detail ? `${label} (${detail})` : label);
    console.error(`❌ ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

console.log(
  `🌐 Running Playwright Layout QA${isQuick ? ' (--quick)' : ''} across ${candidateRoutes.length} route(s), ${VIEWPORTS.length} viewports, ${THEMES.length} theme(s)...\n`
);

const { server, origin } = await startDistStaticServer(distDir);
let browser;
let skippedMissingBrowser = false;

try {
  try {
    browser = await launchQaChromium();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isMissingBrowser =
      (err && typeof err === 'object' && 'code' in err && err.code === 'QA_BROWSER_MISSING') ||
      !resolveChromiumExecutable() ||
      /executable doesn'?t exist|please run the following command to download new browsers|browserType\.launch:.*not found|failed to launch.*no such file/i.test(
        msg
      );
    if (isMissingBrowser && !requireBrowser) {
      console.warn(
        `⚠️  Skipping browser QA: Playwright Chromium binary is not available in this environment (${msg}). Pass --strict to enforce browser execution.`
      );
      skippedMissingBrowser = true;
    } else {
      console.error(
        `❌ Failed to launch Playwright Chromium (${msg}). Run "npx playwright install chromium" if browser binaries are missing.`
      );
      process.exitCode = 1;
      throw err;
    }
  }

  if (browser) {
  for (const route of candidateRoutes) {
    for (const viewport of VIEWPORTS) {
      for (const theme of THEMES) {
        const context = await browser.newContext({
          viewport: { width: viewport.width, height: viewport.height },
        });
        await context.addInitScript((selectedTheme) => {
          try {
            window.localStorage.setItem('theme', selectedTheme);
          } catch {}
          window.__qaCls = 0;
          if (typeof PerformanceObserver === 'function') {
            try {
              const observer = new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                  if (!entry.hadRecentInput && typeof entry.value === 'number') {
                    window.__qaCls += entry.value;
                  }
                }
              });
              observer.observe({ type: 'layout-shift', buffered: true });
            } catch {}
          }
        }, theme);

        const page = await context.newPage();
        const runtimeErrors = [];
        page.on('pageerror', (error) => runtimeErrors.push(`pageerror: ${error.message}`));
        page.on('console', (msg) => {
          if (msg.type() === 'error') {
            runtimeErrors.push(`console.error: ${msg.text()}`);
          }
        });

        await page.goto(`${origin}${encodeURI(route)}`, { waitUntil: 'load' });
        await page.evaluate(async () => {
          try {
            await document.fonts?.ready;
          } catch {}
        });
        await page.waitForTimeout(220);

        const label = `${route} [${viewport.name} ${viewport.width}x${viewport.height}, ${theme}]`;

        record(runtimeErrors.length === 0, `${label}: zero runtime errors`, runtimeErrors.join('; '));

        const topMetrics = await page.evaluate(() => {
          const docEl = document.documentElement;
          const header = document.querySelector('[data-site-header]');
          const bannerRegion = document.querySelector('[data-site-top-banner-region]');
          const visibleBanners = Array.from(
            document.querySelectorAll('[data-site-top-banner]')
          ).filter((el) => !el.hidden && el.getBoundingClientRect().height > 0);
          const cookieBanner = document.querySelector('[data-cookie-banner]');
          const quickContact = document.querySelector('[data-quick-contact-widget]');

          const headerRect = header ? header.getBoundingClientRect() : null;
          const bannerRect = bannerRegion ? bannerRegion.getBoundingClientRect() : null;
          const cookieRect =
            cookieBanner && !cookieBanner.hasAttribute('hidden') && cookieBanner.getBoundingClientRect().height > 0
              ? cookieBanner.getBoundingClientRect()
              : null;
          const quickRect =
            quickContact && !quickContact.hasAttribute('hidden') && quickContact.getBoundingClientRect().height > 0
              ? quickContact.getBoundingClientRect()
              : null;

          const rectsOverlap = (a, b) =>
            Boolean(
              a &&
                b &&
                !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom)
            );

          return {
            themeAttr: docEl.dataset.theme || '',
            scrollWidth: docEl.scrollWidth,
            innerWidth: window.innerWidth,
            headerTop: headerRect ? headerRect.top : null,
            headerHeight: headerRect ? headerRect.height : null,
            bannerBottom: visibleBanners.length > 0 && bannerRect ? bannerRect.bottom : null,
            cookieAndQuickOverlap: rectsOverlap(cookieRect, quickRect),
          };
        });

        record(topMetrics.themeAttr === theme, `${label}: theme applied`, `got "${topMetrics.themeAttr}"`);
        record(
          topMetrics.scrollWidth <= topMetrics.innerWidth + 1,
          `${label}: zero horizontal overflow`,
          `scrollWidth=${topMetrics.scrollWidth} innerWidth=${topMetrics.innerWidth}`
        );

        if (topMetrics.bannerBottom !== null && topMetrics.headerTop !== null) {
          record(
            topMetrics.headerTop >= topMetrics.bannerBottom - 1,
            `${label}: header sits cleanly below top banner`,
            `headerTop=${topMetrics.headerTop} bannerBottom=${topMetrics.bannerBottom}`
          );
        }

        if (viewport.name === 'mobile' && topMetrics.headerHeight !== null) {
          record(
            topMetrics.headerHeight <= viewport.height * 0.15,
            `${label}: mobile header height <= 15% viewport`,
            `height=${topMetrics.headerHeight}`
          );
        }

        record(
          !topMetrics.cookieAndQuickOverlap,
          `${label}: quick-contact widget does not overlap cookie banner`
        );

        await page.evaluate(() => window.scrollTo(0, 260));
        await page.waitForTimeout(180);

        if (mergedConfig.ui?.stickyHeader !== false) {
          const stuckHeader = await page.evaluate(() => {
            const header = document.querySelector('[data-site-header]');
            if (!header) return null;
            const r = header.getBoundingClientRect();
            return { top: r.top, bottom: r.bottom, vh: window.innerHeight };
          });
          if (stuckHeader) {
            record(
              stuckHeader.top >= -1 && stuckHeader.bottom <= stuckHeader.vh,
              `${label}: sticky header stays visible on scroll`,
              `top=${stuckHeader.top} bottom=${stuckHeader.bottom}`
            );
          }
        }

        const perfAndDom = await page.evaluate(() => {
          const scriptResources = performance
            .getEntriesByType('resource')
            .filter((entry) => entry.initiatorType === 'script' || entry.name.endsWith('.js'))
            .map((entry) => ({
              name: entry.name,
              bytes: entry.transferSize || entry.decodedBodySize || 0,
            }));

          const imgsWithoutAlt = Array.from(document.querySelectorAll('img')).filter((img) => {
            const hidden = img.getAttribute('aria-hidden') === 'true' || img.closest('[aria-hidden="true"]');
            if (hidden) return false;
            return !img.hasAttribute('alt');
          }).length;

          const h1Count = document.querySelectorAll('h1').length;
          return {
            cls: typeof window.__qaCls === 'number' ? window.__qaCls : 0,
            scriptResources,
            imgsWithoutAlt,
            h1Count,
          };
        });

        const clsBudget = Number(process.env.QA_CLS_BUDGET) || DEFAULT_CLS_BUDGET;
        const clsEval = evaluateClsMetric(perfAndDom.cls, clsBudget);
        record(
          clsEval.ok,
          `${label}: CLS <= ${clsEval.budget}`,
          `cls=${clsEval.value}`
        );

        const jsBudgetKb = Number(process.env.QA_JS_BUDGET_KB) || DEFAULT_JS_BUDGET_KB;
        const appScriptBytes = perfAndDom.scriptResources
          .filter((entry) => isTrackedAppScriptUrl(entry.name, origin))
          .reduce((sum, entry) => sum + entry.bytes, 0);
        const jsEval = evaluateJsBudget(appScriptBytes, jsBudgetKb);
        record(
          jsEval.ok,
          `${label}: JS payload <= ${jsEval.budgetKb} KB`,
          `${jsEval.totalKb} KB`
        );

        record(
          perfAndDom.imgsWithoutAlt === 0,
          `${label}: all visible <img> tags declare alt`,
          `missing=${perfAndDom.imgsWithoutAlt}`
        );
        record(
          perfAndDom.h1Count === 1,
          `${label}: single top-level <h1> landmark`,
          `count=${perfAndDom.h1Count}`
        );

        // Fast-forward active reveal animations only AFTER CLS has been captured
        // so Axe evaluates settled contrast ratios rather than mid-fade opacity frames.
        await page.evaluate(
          () =>
            new Promise((resolve) => {
              document.documentElement.dataset.motion = 'reduced';
              if (typeof document.getAnimations === 'function') {
                for (const anim of document.getAnimations()) {
                  try {
                    anim.finish();
                  } catch {}
                }
              }
              requestAnimationFrame(() => requestAnimationFrame(resolve));
            })
        );

        const axeResult = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze();
        const axeSummary = summarizeAxeViolations(axeResult.violations);
        record(
          axeSummary.ok,
          `${label}: zero critical/serious WCAG a11y violations`,
          axeSummary.summaryLines.join(' | ')
        );

        await context.close();
      }
    }
  }

  // Interactive flows (Search modal, Mobile Drawer, QuickContact vs CookieConsent, ImageGallery lightbox)
  if (!isQuick) {
    const desktopCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const desktopPage = await desktopCtx.newPage();
    await desktopPage.goto(`${origin}/`, { waitUntil: 'load' });
    await desktopPage.waitForTimeout(150);

    const searchBtn = desktopPage.locator('[data-open-search]').first();
    if ((await searchBtn.count()) > 0 && (await searchBtn.isVisible())) {
      await searchBtn.click();
      await desktopPage.waitForTimeout(80);
      const modalOpen = await desktopPage.evaluate(() =>
        Boolean(document.querySelector('[data-search-modal][open]'))
      );
      record(modalOpen, 'Interactive: desktop Search modal opens on trigger click');
      if (modalOpen) {
        await desktopPage.fill('#search-input', 'astro');
        const inputBox = await desktopPage.locator('#search-input').boundingBox();
        if (inputBox) {
          await desktopPage.mouse.click(
            inputBox.x + inputBox.width - 8,
            inputBox.y + inputBox.height / 2
          );
        }
        const searchModalState = await desktopPage.evaluate(() => {
          const input = document.getElementById('search-input');
          let hasHideRule = false;
          for (const sheet of document.styleSheets) {
            try {
              for (const rule of sheet.cssRules) {
                if (
                  rule.selectorText?.includes('-webkit-search-cancel-button') &&
                  rule.style?.display === 'none'
                ) {
                  hasHideRule = true;
                  break;
                }
              }
            } catch {
              // ignore cross-origin stylesheets if any
            }
            if (hasHideRule) break;
          }
          return {
            hasHideRule,
            valuePreserved: input instanceof HTMLInputElement && input.value === 'astro',
          };
        });
        record(
          searchModalState.hasHideRule && searchModalState.valuePreserved,
          'Interactive: SearchModal hides native ::-webkit-search-cancel-button'
        );
        await desktopPage.locator('#search-close-btn').click();
        await desktopPage.waitForTimeout(80);
        const modalClosed = await desktopPage.evaluate(
          () => !document.querySelector('[data-search-modal][open]')
        );
        record(modalClosed, 'Interactive: desktop Search modal closes cleanly');
      }
    }
    await desktopCtx.close();

    const mobileCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const mobilePage = await mobileCtx.newPage();
    await mobilePage.goto(`${origin}/`, { waitUntil: 'load' });
    await mobilePage.waitForTimeout(150);

    const menuBtn = mobilePage.locator('[data-mobile-menu-btn]').first();
    if ((await menuBtn.count()) > 0 && (await menuBtn.isVisible())) {
      await menuBtn.click();
      await mobilePage.waitForTimeout(120);
      const drawerOpen = await mobilePage.evaluate(() =>
        Boolean(document.querySelector('[data-mobile-menu].is-open'))
      );
      record(drawerOpen, 'Interactive: mobile drawer opens with .is-open');
      if (drawerOpen) {
        const drawerSearchTab = mobilePage.locator('[data-drawer-tab="search"]').first();
        if ((await drawerSearchTab.count()) > 0 && (await drawerSearchTab.isVisible())) {
          await drawerSearchTab.click();
          await mobilePage.fill('[data-drawer-search-input]', 'astro');
          await mobilePage.waitForTimeout(60);
          const clearVisibleBefore = await mobilePage.evaluate(() => {
            const btn = document.querySelector('[data-drawer-search-clear]');
            return Boolean(btn && !btn.classList.contains('hidden'));
          });
          await mobilePage.locator('[data-drawer-search-clear]').click();
          await mobilePage.waitForTimeout(60);
          const clearedCleanly = await mobilePage.evaluate(() => {
            const input = document.querySelector('[data-drawer-search-input]');
            const btn = document.querySelector('[data-drawer-search-clear]');
            return (
              input instanceof HTMLInputElement &&
              input.value === '' &&
              Boolean(btn && btn.classList.contains('hidden'))
            );
          });
          record(
            clearVisibleBefore && clearedCleanly,
            'Interactive: DrawerSearch shows single custom clear icon and clears cleanly'
          );
        }
        await mobilePage.locator('[data-close-menu]').first().click();
        await mobilePage.waitForTimeout(120);
        const drawerClosed = await mobilePage.evaluate(
          () => !document.querySelector('[data-mobile-menu].is-open')
        );
        record(drawerClosed, 'Interactive: mobile drawer closes cleanly');
      }
    }

    if (resolveDistFile(distDir, '/blog/germancert-trustmark-standard/')) {
      await mobilePage.goto(`${origin}/blog/germancert-trustmark-standard/`, { waitUntil: 'load' });
      await mobilePage.waitForTimeout(160);
      const breadcrumbMetrics = await mobilePage.evaluate(() => {
        const ol = document.querySelector('[data-page-hero] nav ol');
        if (!ol) return null;
        const r = ol.getBoundingClientRect();
        return {
          left: r.left,
          right: r.right,
          height: r.height,
          innerWidth: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
        };
      });
      if (breadcrumbMetrics) {
        record(
          breadcrumbMetrics.left >= 0 &&
            breadcrumbMetrics.right <= breadcrumbMetrics.innerWidth + 1 &&
            breadcrumbMetrics.scrollWidth <= breadcrumbMetrics.innerWidth + 1 &&
            breadcrumbMetrics.height <= 44,
          'Interactive: long mobile hero breadcrumb stays single-line inside viewport',
          `left=${Math.round(breadcrumbMetrics.left)} right=${Math.round(breadcrumbMetrics.right)} height=${Math.round(breadcrumbMetrics.height)} vw=${breadcrumbMetrics.innerWidth}`
        );
      }
      await mobilePage.goto(`${origin}/`, { waitUntil: 'load' });
      await mobilePage.waitForTimeout(120);
    }

    const hasQuickWidget = (await mobilePage.locator('[data-quick-contact-widget]').count()) > 0;
    const hasCookieBanner = (await mobilePage.locator('[data-cookie-banner]').count()) > 0;
    if (hasQuickWidget && hasCookieBanner) {
      const hiddenWhileUndecided = await mobilePage.evaluate(() => {
        const banner = document.querySelector('[data-cookie-banner]');
        const quick = document.querySelector('[data-quick-contact-widget]');
        return Boolean(banner && !banner.hasAttribute('hidden') && quick?.hasAttribute('hidden'));
      });
      record(
        hiddenWhileUndecided,
        'Interactive: QuickContactWidget stays hidden while undecided CookieConsent banner is visible'
      );

      const acceptBtn = mobilePage.locator('[data-cookie-accept-banner]').first();
      if ((await acceptBtn.count()) > 0 && (await acceptBtn.isVisible())) {
        await acceptBtn.click();
        await mobilePage.waitForTimeout(120);
        const quickVisibleAfterAccept = await mobilePage.evaluate(() => {
          const quick = document.querySelector('[data-quick-contact-widget]');
          return Boolean(quick && !quick.hasAttribute('hidden'));
        });
        record(
          quickVisibleAfterAccept,
          'Interactive: QuickContactWidget reveals once CookieConsent is decided'
        );
        if (quickVisibleAfterAccept) {
          await mobilePage.locator('[data-quick-contact-toggle]').click();
          await mobilePage.waitForTimeout(80);
          const expanded = await mobilePage.getAttribute('[data-quick-contact-toggle]', 'aria-expanded');
          record(expanded === 'true', 'Interactive: QuickContactWidget expands channels on click');
          await mobilePage.locator('[data-quick-contact-toggle]').click();
        }
      }
    }
    await mobileCtx.close();

    if (resolveDistFile(distDir, '/components/')) {
      const galleryCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const galleryPage = await galleryCtx.newPage();
      await galleryPage.goto(`${origin}/components/`, { waitUntil: 'load' });
      await galleryPage.waitForTimeout(150);

      const opener = galleryPage.locator('[data-gallery-open]').first();
      if ((await opener.count()) > 0) {
        await opener.scrollIntoViewIfNeeded();
        await opener.click();
        await galleryPage.waitForTimeout(100);
        const galleryState = await galleryPage.evaluate(() => {
          const dialog = document.querySelector('[data-gallery-dialog]');
          const counter = dialog?.querySelector('[data-dialog-counter]')?.textContent?.trim() || '';
          return {
            open: Boolean(dialog?.hasAttribute('open')),
            counter,
          };
        });
        record(galleryState.open, 'Interactive: ImageGallerySection lightbox dialog opens');

        const nextBtn = galleryPage.locator('[data-gallery-dialog] [data-gallery-next]').first();
        if (galleryState.open && (await nextBtn.isVisible()) && !(await nextBtn.isDisabled())) {
          const beforeCounter = galleryState.counter;
          await nextBtn.click();
          await galleryPage.waitForTimeout(80);
          const afterCounter = await galleryPage.evaluate(
            () =>
              document
                .querySelector('[data-gallery-dialog] [data-dialog-counter]')
                ?.textContent?.trim() || ''
          );
          record(
            Boolean(afterCounter && afterCounter !== beforeCounter),
            'Interactive: ImageGallerySection lightbox cycles slides cleanly',
            `${beforeCounter} -> ${afterCounter}`
          );
        }

        if (galleryState.open) {
          await galleryPage.locator('[data-gallery-dialog] [data-gallery-close]').first().click();
          await galleryPage.waitForTimeout(80);
          const dialogClosed = await galleryPage.evaluate(
            () => !document.querySelector('[data-gallery-dialog][open]')
          );
          record(dialogClosed, 'Interactive: ImageGallerySection lightbox closes cleanly');
        }
      }
      await galleryCtx.close();
    }
  }
  }
} finally {
  await browser?.close();
  server.close();
}

if (skippedMissingBrowser) {
  process.exit(0);
}

console.log(`\n📊 Browser QA summary: ${checks - failures.length}/${checks} checks passed.`);
if (failures.length > 0) {
  console.error('\nFailures:');
  for (const f of failures) {
    console.error(` - ${f}`);
  }
  process.exit(1);
}
console.log('✨ Browser Layout QA passed with zero regressions!');

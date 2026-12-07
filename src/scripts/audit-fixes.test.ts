import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import {
  inspectApiConfigReadiness,
  inspectStarterTopBanner,
} from '../../scripts/lib/client-readiness.mjs';
import { buildAllowListedCommand } from '../../scripts/lib/studio/handlers-ops.mjs';
import { DEFAULT_LOCALE } from '@/i18n/locales';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

describe('Template Audit Fixes & Agency CLI Guards', () => {
  it('BaseLayout.astro protects cookie banner/modal and quick-contact widget when mobile drawer is open', () => {
    const src = fs.readFileSync(path.join(rootDir, 'src/layouts/BaseLayout.astro'), 'utf-8');
    expect(src).not.toContain('[data-cookie-root]');
    expect(src).toContain('[data-cookie-banner]');
    expect(src).toContain('[data-cookie-modal]');
    expect(src).toContain('[data-quick-contact-widget]');
  });

  it('BaseLayout.astro distinguishes touch/auto hover-focus opens from intentional click toggles in desktop dropdowns', () => {
    const src = fs.readFileSync(path.join(rootDir, 'src/layouts/BaseLayout.astro'), 'utf-8');
    expect(src).toContain('openedJustNowByTapOrFocus');
    expect(src).toContain("openReason === 'click'");
  });

  it('HeaderMenuBranch.astro avoids invalid focus-within/sub variant tokens', () => {
    const src = fs.readFileSync(
      path.join(rootDir, 'src/components/core/HeaderMenuBranch.astro'),
      'utf-8'
    );
    expect(src).toContain('group-focus-within/sub:block');
    expect(src).not.toMatch(/(?:^|\s)focus-within\/sub:block/);
  });

  it('HorizontalNavItem.astro binds chevron rotation to aria-expanded instead of stale focus-within', () => {
    const src = fs.readFileSync(
      path.join(rootDir, 'src/components/core/HorizontalNavItem.astro'),
      'utf-8'
    );
    expect(src).toContain('group-has-[[data-dropdown-trigger][aria-expanded=true]]:rotate-180');
  });

  it('ContactForm.astro generates per-instance unique IDs instead of hardcoded locale-only IDs', () => {
    const src = fs.readFileSync(path.join(rootDir, 'src/components/core/ContactForm.astro'), 'utf-8');
    expect(src).toContain('const instancePrefix = id ?? `contact-${crypto.randomUUID().slice(0, 6)}`;');
    expect(src).toContain('id={`${instancePrefix}-name-${locale}`}');
    expect(src).toContain('errorId={`${instancePrefix}-email-error-${locale}`}');
  });

  it('CollectionBrowser.astro keeps search visibility consistent and debounces text/range inputs', () => {
    const src = fs.readFileSync(
      path.join(rootDir, 'src/components/core/CollectionBrowser.astro'),
      'utf-8'
    );
    expect(src).toMatch(/const showSearchInput\s*=\s*searchEnabled && published\.length > 1/);
    expect(src).toContain('{showSearchInput && (');
    expect(src).toContain('scheduleFilterApply()');
    expect(src).toContain('cancelPendingFilterDebounce()');
  });

  it('CarouselSection.astro cleans up autoplay timers and AbortController listeners on astro:before-swap', () => {
    const src = fs.readFileSync(
      path.join(rootDir, 'src/components/blocks/CarouselSection.astro'),
      'utf-8'
    );
    expect(src).toContain('activeCarouselCleanups');
    expect(src).toContain('abortController.abort()');
    expect(src).toContain('window.clearInterval(timer)');
  });

  it('SearchModal.astro closes mobile drawer before opening modal dialog', () => {
    const src = fs.readFileSync(path.join(rootDir, 'src/components/core/SearchModal.astro'), 'utf-8');
    expect(src).toContain("document.dispatchEvent(new CustomEvent('app:close-drawer'))");
  });

  it('form-dom.ts synchronizes Cloudflare Turnstile widget theme with html[data-theme]', () => {
    const src = fs.readFileSync(path.join(rootDir, 'src/libs/api/form-dom.ts'), 'utf-8');
    expect(src).toContain("attributeFilter: ['data-theme']");
    expect(src).toContain('apiRef.remove?.(prevId)');
    expect(src).toContain("document.addEventListener('astro:before-swap', cleanupObserver");
  });

  it('doctor.mjs skips disabled content types and checks hero="none" section-composed pages for missing H1', () => {
    const src = fs.readFileSync(path.join(rootDir, 'scripts/doctor.mjs'), 'utf-8');
    expect(src).toContain("candidate.key === 'pages' || candidate.enabled !== false");
    expect(src).toContain('HERO_SECTION_SET');
    expect(src).toContain('with no hero section or <h1> heading in its body');
  });

  it('add-language.mjs syncs dictionary keys after restoring from .locale-archive', () => {
    const src = fs.readFileSync(path.join(rootDir, 'scripts/add-language.mjs'), 'utf-8');
    expect(src).toContain('syncDictionaryKeys(rootDir, { compile: false })');
  });

  it('site:restore and media:optimize CLI entrypoints and Studio allowlist enforce safety checks', () => {
    const restoreHelp = execFileSync(
      process.execPath,
      [path.join(rootDir, 'scripts/site-restore.mjs'), '--help'],
      { cwd: rootDir, encoding: 'utf-8' }
    );
    expect(restoreHelp).toContain('--latest');

    const mediaOut = execFileSync(
      process.execPath,
      [path.join(rootDir, 'scripts/media-optimize.mjs'), '--dry-run'],
      { cwd: rootDir, encoding: 'utf-8' }
    );
    expect(mediaOut).toMatch(/No (?:unoptimized PNG\/JPEG|upload image) files|Would convert/);

    const restoreSpec = buildAllowListedCommand('site:restore', { dryRun: true }, rootDir);
    expect('args' in restoreSpec && restoreSpec.args).toContain('--latest');
    expect('args' in restoreSpec && restoreSpec.args).toContain('--dry-run');

    expect(() =>
      buildAllowListedCommand('site:restore', { from: '../outside' }, rootDir)
    ).toThrow();

    const optimizeSpec = buildAllowListedCommand(
      'media:optimize',
      { dryRun: true, quality: 85, keep: true },
      rootDir
    );
    expect('args' in optimizeSpec && optimizeSpec.args).toContain('--dry-run');
    expect('args' in optimizeSpec && optimizeSpec.args).toContain('--quality=85');
    expect('args' in optimizeSpec && optimizeSpec.args).toContain('--keep');

    expect(() =>
      buildAllowListedCommand('media:optimize', { quality: 999 }, rootDir)
    ).toThrow();

    const mediaSrc = fs.readFileSync(path.join(rootDir, 'scripts/media-optimize.mjs'), 'utf-8');
    expect(mediaSrc).toContain("path.join(rootDir, 'src', 'assets', 'uploads')");
    expect(mediaSrc).toContain('`src/assets/uploads/${nextRel}`');
  });

  it('ContactSplitSection avoids empty-string shadowing of business.geo embed URL, isolates LTR phone/email values, and guards map iframe URLs', () => {
    const src = fs.readFileSync(
      path.join(rootDir, 'src/components/blocks/ContactSplitSection.astro'),
      'utf-8'
    );
    expect(src).toContain(
      "mapEmbedUrl?.trim() || BUSINESS_CONFIG.mapEmbedUrl?.trim() || geoEmbedUrl"
    );
    expect(src).toContain('<bdi dir="ltr">{item.value}</bdi>');
    expect(src).toContain("parsed.protocol === 'http:' || parsed.protocol === 'https:'");
  });

  it('CollectionBrowser guards chip divider with showSearchInput instead of searchEnabled', () => {
    const src = fs.readFileSync(
      path.join(rootDir, 'src/components/core/CollectionBrowser.astro'),
      'utf-8'
    );
    expect(src).toContain('{(showSearchInput || compactControls.length > 0 || idx > 0) && (');
    expect(src).not.toContain('{(searchEnabled || compactControls.length > 0 || idx > 0) && (');
  });

  it('ContactForm wires optional requirePrivacyConsent and UiCheckbox resets cleanly with parent forms', () => {
    const formSrc = fs.readFileSync(path.join(rootDir, 'src/components/core/ContactForm.astro'), 'utf-8');
    const checkboxSrc = fs.readFileSync(
      path.join(rootDir, 'src/components/ui/UiCheckbox.astro'),
      'utf-8'
    );
    expect(formSrc).toContain("name=\"privacyConsent\"");
    expect(formSrc).toContain('data-field-error="privacyConsent"');
    expect(checkboxSrc).toContain("input.form?.addEventListener('reset'");
  });

  it('Studio UI supports relative api.baseUrl input, exposes api.requirePrivacyConsent, and computes live Google SERP snippets', () => {
    const html = fs.readFileSync(path.join(rootDir, 'scripts/lib/studio-ui.html'), 'utf-8');
    expect(html).toContain('data-cfg="api.baseUrl"');
    expect(html).not.toContain('<input type="url" class="mono" data-cfg="api.baseUrl"');
    expect(html).toContain('data-cfg-bool="api.requirePrivacyConsent"');
    expect(html).toContain('data-serp-preview');
    expect(html).toContain('updateEntrySerpPreviewDom');

    const fnMatch = html.match(
      /function buildEntryPreviewUrl[\s\S]*?\n    \}\s*\n\s*function resolveEntrySerpData[\s\S]*?\n    \}/
    );
    expect(fnMatch).toBeTruthy();
    const resolveEntrySerpData = new Function(
      'state',
      `${fnMatch![0]}\nreturn resolveEntrySerpData;`
    )({
      locales: { defaultLocale: 'en', locales: ['en', 'fa'] },
      contentTypes: [{ key: 'blog', base: 'blog', enabled: true }],
      projectMeta: { env: { SITE_URL: 'https://acme.example/' } },
      coreAndClientConfig: {
        site: { name: 'Acme', localizedNames: { fa: 'آکمه' } },
      },
    });
    const serp = resolveEntrySerpData('blog', 'launch', 'fa', {
      title: 'معرفی محصول',
      slug: 'product-launch',
      description: 'توضیح آزمایشی برای بررسی پیش‌نمایش نتیجه جستجو',
      noindex: true,
    });
    expect(serp.url).toBe('https://acme.example/fa/blog/product-launch/');
    expect(serp.title).toBe('معرفی محصول | آکمه');
    expect(serp.titleLen).toBe(11);
    expect(serp.noindex).toBe(true);
  });

  it('inspectApiConfigReadiness honors PUBLIC_* env overrides over app.config values and inspectStarterTopBanner flags starter placeholders', () => {
    const readiness = inspectApiConfigReadiness(
      rootDir,
      {
        api: {
          provider: 'custom',
          baseUrl: 'https://config.example.com',
          accessKey: 'cfg-key',
          turnstileSiteKey: 'cfg-turnstile',
          endpoints: { contact: '/contact', newsletter: '/newsletter' },
        },
        site: { contactEmail: 'hello@acme.example' },
      },
      {
        PUBLIC_API_PROVIDER: 'web3forms',
        PUBLIC_WEB3FORMS_KEY: 'env-key',
        PUBLIC_API_BASE_URL: 'https://env.example.com',
        PUBLIC_TURNSTILE_SITE_KEY: 'env-turnstile',
      }
    );
    expect(readiness.provider).toBe('web3forms');
    expect(readiness.web3formsKey).toBe('env-key');
    expect(readiness.apiBaseUrl).toBe('https://env.example.com');
    expect(readiness.turnstileSiteKey).toBe('env-turnstile');

    expect(
      inspectStarterTopBanner({ ui: { topBanner: { enabled: true, id: 'promo', message: '' } } })
    ).toEqual({ enabled: true, activeStarterBanners: ['promo'] });

    expect(
      inspectStarterTopBanner({
        ui: {
          topBanner: {
            enabled: true,
            items: [
              { id: 'done', enabled: true, messageByLocale: { fa: 'اطلاعیه ویژه' } },
              { id: 'disabled-empty', enabled: false, message: '' },
            ],
          },
        },
      })
    ).toEqual({ enabled: true, activeStarterBanners: [] });
  });

  it('Turnstile controller handles load failure retries and BaseLayout/manifest normalize leading slashes', () => {
    const formDom = fs.readFileSync(path.join(rootDir, 'src/libs/api/form-dom.ts'), 'utf-8');
    expect(formDom).toContain('dataset.turnstileFailed');
    expect(formDom).toContain('isReady:');
    expect(formDom).toContain('retry:');

    const layoutSrc = fs.readFileSync(path.join(rootDir, 'src/layouts/BaseLayout.astro'), 'utf-8');
    const manifestSrc = fs.readFileSync(
      path.join(rootDir, 'src/pages/site.webmanifest.ts'),
      'utf-8'
    );
    expect(layoutSrc).toContain("siteConfig.appleTouchIcon.replace(/^\\/+/, '')");
    expect(manifestSrc).toContain("`/${file.replace(/^\\/+/, '')}`");

    const mimeFnMatch = manifestSrc.match(/function resolveIconMimeType\(file: string\): string \{[\s\S]*?\n\}/);
    expect(mimeFnMatch).toBeTruthy();
    const resolveMime = new Function(
      `${mimeFnMatch![0].replace('(file: string): string', '(file)')}\nreturn resolveIconMimeType;`
    )() as (file: string) => string;
    expect(resolveMime('/favicon.svg')).toBe('image/svg+xml');
    expect(resolveMime('/icon.webp?v=2')).toBe('image/webp');
    expect(resolveMime('/favicon.ico')).toBe('image/x-icon');
    expect(resolveMime('/photo.jpeg')).toBe('image/jpeg');
    expect(resolveMime('/icon-192.png')).toBe('image/png');
  });

  it('CollectionBrowser refreshes ChronoTrig on initial filtered load and renders retryable catalog error alert', () => {
    const src = fs.readFileSync(
      path.join(rootDir, 'src/components/core/CollectionBrowser.astro'),
      'utf-8'
    );
    expect(src).toContain('refreshChronoTrig');
    expect(src).toContain('data-collection-error');
    expect(src).toContain('data-collection-retry');
    expect(src).toContain('img.complete && img.naturalWidth === 0');
    expect(src).toContain('__collectionFilterBound');
  });

  it('LatestPostsCarousel and SwipeableTabs abort listeners and reset dataset.bound on astro:before-swap', () => {
    for (const file of ['LatestPostsCarousel.astro', 'SwipeableTabs.astro']) {
      const src = fs.readFileSync(path.join(rootDir, 'src/components/blocks', file), 'utf-8');
      expect(src).toContain('new AbortController()');
      expect(src).toContain('abortController.abort()');
      expect(src).toContain('delete root.dataset.bound');
    }
  });

  it('QuickContactWidget observes nested dialog mounts, SearchModal avoids dialog stacking, and SPA guards live on window', () => {
    const quickContact = fs.readFileSync(
      path.join(rootDir, 'src/components/core/QuickContactWidget.astro'),
      'utf-8'
    );
    expect(quickContact).toContain('{ childList: true, subtree: true }');

    const searchModal = fs.readFileSync(
      path.join(rootDir, 'src/components/core/SearchModal.astro'),
      'utf-8'
    );
    expect(searchModal).toContain("document.querySelector('dialog[open]')");
    expect(searchModal).toContain('__searchShortcutsBound');

    const notFoundSrc = fs.readFileSync(path.join(rootDir, 'src/pages/404.astro'), 'utf-8');
    expect(notFoundSrc).toContain("el.querySelector('[data-cta-label]') ?? el");
    expect(notFoundSrc).toContain('__notFoundBound');

    const headerChromeSrc = fs.readFileSync(path.join(rootDir, 'src/components/chrome/DefaultHeader.astro'), 'utf-8');
    const drawerChromeSrc = fs.readFileSync(path.join(rootDir, 'src/components/chrome/DefaultMobileDrawer.astro'), 'utf-8');
    expect(headerChromeSrc).toContain('<span data-cta-label>');
    expect(drawerChromeSrc).toContain('<span data-cta-label>');

    const guardedFiles = [
      'src/layouts/BaseLayout.astro',
      'src/components/core/LanguageSwitcher.astro',
      'src/components/core/ThemeToggle.astro',
      'src/scripts/theme.ts',
      'src/components/core/SiteTopBanner.astro',
      'src/components/core/SearchModal.astro',
      'src/components/core/CollectionBrowser.astro',
      'src/components/core/AnalyticsScripts.astro',
      'src/components/core/CookieConsent.astro',
      'src/components/core/TopLoadingBar.astro',
      'src/components/blocks/ContactSplitSection.astro',
      'src/components/core/DevThemePreview.astro',
      'src/components/ui/HeroPreviewNav.astro',
      'src/components/ui/UiDropdown.astro',
      'src/views/BlogPostView.astro',
      'src/pages/404.astro',
    ];
    for (const rel of guardedFiles) {
      const fileSrc = fs.readFileSync(path.join(rootDir, rel), 'utf-8');
      expect(fileSrc).not.toMatch(/document\.documentElement\.dataset\.[a-zA-Z0-9_]*(?:Bound|Global)/);
    }
  });

  it('supports client-mode Theme, Header, Drawer, and Footer customization cleanly', () => {
    const globalCss = fs.readFileSync(path.join(rootDir, 'src/styles/global.css'), 'utf-8');
    expect(globalCss).toContain(':where(:root) {');
    expect(globalCss).toContain(":where(:root[data-theme='dark']) {");
    expect(globalCss).toContain('max(var(--navbar-clearance-height, 5rem), calc(var(--navbar-height, 4rem) + 1rem))');

    const layoutSrc = fs.readFileSync(path.join(rootDir, 'src/layouts/BaseLayout.astro'), 'utf-8');
    expect(layoutSrc).toContain("import { setupThemeToggle } from '@/scripts/theme'");
    expect(layoutSrc).toContain('setupThemeToggle()');
    expect(layoutSrc).toContain('class="site-header group/header z-40"');

    const themeScript = fs.readFileSync(path.join(rootDir, 'src/scripts/theme.ts'), 'utf-8');
    expect(themeScript).toContain('btn.dataset.themeValue');
    expect(themeScript).toContain("explicit === 'system'");
    expect(themeScript).toContain('__themeToggleBound');

    const themeToggle = fs.readFileSync(path.join(rootDir, 'src/components/core/ThemeToggle.astro'), 'utf-8');
    expect(themeToggle).toContain("variant?: 'glass' | 'ghost'");
    expect(themeToggle).toContain('Astro.slots.has(\'default\')');

    const langSwitcher = fs.readFileSync(path.join(rootDir, 'src/components/core/LanguageSwitcher.astro'), 'utf-8');
    expect(langSwitcher).toContain("menuAlign?: 'start' | 'end'");
    expect(langSwitcher).toContain("menuPlacement?: 'bottom' | 'top'");
    expect(langSwitcher).toContain('variant?: ButtonVariant');

    const smokeSrc = fs.readFileSync(path.join(rootDir, 'scripts/smoke.mjs'), 'utf-8');
    expect(smokeSrc).toContain('hasCustomHeaderOrDrawerTemplate');
    expect(smokeSrc).toContain("clientTemplateRegs.layoutKeys.has('header')");
    expect(smokeSrc).toContain("clientTemplateRegs.layoutKeys.has('mobileDrawer')");

    const docsModeSrc = fs.readFileSync(path.join(rootDir, 'scripts/lib/docs-mode.mjs'), 'utf-8');
    expect(docsModeSrc).not.toContain("'client/'");
    expect(docsModeSrc).not.toContain("'client/styles.css'");
  });

  it('BaseLayout avoids prohibited aria-label on roleless top-banner wrapper and assets.ts handles SVG via ?url', () => {
    const layoutSrc = fs.readFileSync(path.join(rootDir, 'src/layouts/BaseLayout.astro'), 'utf-8');
    const bannerRegionLine = layoutSrc
      .split('\n')
      .find((line) => line.includes('data-site-top-banner-region'));
    expect(bannerRegionLine).toBeDefined();
    expect(bannerRegionLine).not.toContain('aria-label=');

    const assetsSrc = fs.readFileSync(path.join(rootDir, 'src/libs/content/assets.ts'), 'utf-8');
    expect(assetsSrc).toContain("import.meta.glob<string>('/src/assets/**/*.svg', {");
    expect(assetsSrc).toContain("query: '?url'");

    const llmsSrc = fs.readFileSync(path.join(rootDir, 'src/pages/llms.txt.ts'), 'utf-8');
    expect(llmsSrc).toContain('(loc as string) !== (DEFAULT_LOCALE as string)');
  });

  it('doctor.mjs trusts .build-stamp.json hash over stale mtime when message sources are unchanged', async () => {
    const { PARAGLIDE_STAMP_FILENAME, computeMessagesSourceHash } = await import(
      '../../scripts/lib/compile-messages.mjs'
    );
    const { spawnSync } = await import('node:child_process');
    const os = await import('node:os');
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'doctor-stamp-'));
    try {
      for (const rel of ['package.json', 'app.config.json', '.pages.yml']) {
        fs.copyFileSync(path.join(rootDir, rel), path.join(tmpRoot, rel));
      }
      fs.cpSync(path.join(rootDir, 'client'), path.join(tmpRoot, 'client'), { recursive: true });
      fs.cpSync(path.join(rootDir, 'messages'), path.join(tmpRoot, 'messages'), { recursive: true });
      fs.cpSync(path.join(rootDir, 'scripts'), path.join(tmpRoot, 'scripts'), { recursive: true });

      const paraglideMsgDir = path.join(tmpRoot, 'src/paraglide/messages');
      fs.mkdirSync(paraglideMsgDir, { recursive: true });
      const olderTime = new Date(Date.now() - 60_000);
      const newerTime = new Date(Date.now() - 10_000);
      const indexFile = path.join(paraglideMsgDir, '_index.js');
      fs.writeFileSync(indexFile, '// compiled stub\n', 'utf-8');
      fs.utimesSync(indexFile, olderTime, olderTime);

      // Write stamp matching current sources, while source JSON mtime is newer than _index.js
      const hash = computeMessagesSourceHash(tmpRoot);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
      fs.writeFileSync(
        path.join(tmpRoot, 'src/paraglide', PARAGLIDE_STAMP_FILENAME),
        JSON.stringify({ hash, compiledAt: new Date().toISOString() }),
        'utf-8'
      );
      fs.utimesSync(path.join(tmpRoot, `client/messages/${DEFAULT_LOCALE}.json`), newerTime, newerTime);

      const staleMsg = 'Message dictionaries or client/locales.json changed after src/paraglide/ was compiled.';
      const freshRun = spawnSync(
        process.execPath,
        [path.join(tmpRoot, 'scripts/doctor.mjs'), '--json'],
        { cwd: tmpRoot, encoding: 'utf-8' }
      );
      if (!freshRun.stdout.trim()) {
        throw new Error(`doctor.mjs produced empty stdout (status ${freshRun.status}): ${freshRun.stderr}`);
      }
      const freshReport = JSON.parse(freshRun.stdout) as {
        findings: Array<{ level: string; title: string }>;
      };
      expect(freshReport.findings.some((f) => f.title === staleMsg)).toBe(false);
      expect(
        freshReport.findings.some((f) => f.level === 'ok' && f.title === 'Compiled messages are up to date.')
      ).toBe(true);

      // Mutate message JSON without updating stamp -> must detect stale compiled messages
      const clientDefaultPath = path.join(tmpRoot, `client/messages/${DEFAULT_LOCALE}.json`);
      const clientDefault = JSON.parse(fs.readFileSync(clientDefaultPath, 'utf-8'));
      clientDefault.__doctor_stamp_probe = 'Changed';
      fs.writeFileSync(clientDefaultPath, JSON.stringify(clientDefault), 'utf-8');

      const staleRun = spawnSync(
        process.execPath,
        [path.join(tmpRoot, 'scripts/doctor.mjs'), '--json'],
        { cwd: tmpRoot, encoding: 'utf-8' }
      );
      if (!staleRun.stdout.trim()) {
        throw new Error(`doctor.mjs produced empty stdout (status ${staleRun.status}): ${staleRun.stderr}`);
      }
      const staleReport = JSON.parse(staleRun.stdout) as {
        findings: Array<{ level: string; title: string }>;
      };
      expect(staleReport.findings.some((f) => f.title === staleMsg)).toBe(true);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('audit-i18n.mjs accepts hero: "split" and avoids false unused-key warnings on single non-English locale', async () => {
    const os = await import('node:os');
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-de-'));
    try {
      for (const rel of ['app.config.json', 'client/config.json', 'client/cms.json']) {
        const dest = path.join(tmpRoot, rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(path.join(rootDir, rel), dest);
      }
      fs.cpSync(path.join(rootDir, 'messages'), path.join(tmpRoot, 'messages'), { recursive: true });
      fs.cpSync(path.join(rootDir, 'scripts'), path.join(tmpRoot, 'scripts'), { recursive: true });

      fs.mkdirSync(path.join(tmpRoot, 'client/messages'), { recursive: true });
      fs.writeFileSync(
        path.join(tmpRoot, 'client/locales.json'),
        JSON.stringify(
          {
            defaultLocale: 'de',
            locales: ['de'],
            metadata: {
              de: {
                dir: 'ltr',
                htmlLang: 'de',
                name: 'Deutsch',
                typography: { bodyPreset: 'system', letterSpacing: 'natural', lineHeight: 1.6 },
              },
            },
          },
          null,
          2
        ),
        'utf-8'
      );
      // Include core keys (e.g. nav_home, home_badge) inside client/messages/de.json as happens when seeding a non-core locale
      fs.writeFileSync(
        path.join(tmpRoot, 'client/messages/de.json'),
        JSON.stringify({ nav_home: 'Startseite', home_badge: 'Neu', brand_tag: 'Marke' }, null, 2),
        'utf-8'
      );

      fs.mkdirSync(path.join(tmpRoot, 'src/content/pages/home'), { recursive: true });
      fs.writeFileSync(
        path.join(tmpRoot, 'src/content/pages/home/de.mdx'),
        '---\ntitle: "Startseite"\nslug: ""\nhero: "split"\ndraft: false\n---\n\nHallo.\n',
        'utf-8'
      );
      fs.mkdirSync(path.join(tmpRoot, 'src/components'), { recursive: true });
      fs.writeFileSync(
        path.join(tmpRoot, 'src/components/Sample.astro'),
        [
          '---',
          `import * as m from '@/paraglide/' + 'messages';`,
          '---',
          `<span>{m.${'brand_tag'}()}</span>`,
          '',
        ]
          .join('\n')
          .replace("' + '", ''),
        'utf-8'
      );

      const out = execFileSync(
        process.execPath,
        [path.join(tmpRoot, 'scripts/audit-i18n.mjs'), '--json'],
        { cwd: tmpRoot, encoding: 'utf-8' }
      );
      const parsed = JSON.parse(out) as { errors: string[]; warnings: string[] };
      expect(parsed.errors).toEqual([]);
      expect(parsed.warnings.some((w) => w.includes('Unused client dictionary key'))).toBe(false);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('Bug 1 & Bug 5: tsconfig.check.json excludes *.test.ts for solo-locale check:client and sections.ts avoids static @client/blocks/index import', () => {
    const checkTsconfig = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'tsconfig.check.json'), 'utf-8')
    ) as { extends?: string; exclude?: string[] };
    expect(checkTsconfig.extends).toBe('./tsconfig.json');
    expect(checkTsconfig.exclude).toEqual(
      expect.arrayContaining(['**/*.test.ts', '**/*.test.tsx', '**/*.spec.ts', 'src/test/**'])
    );

    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf-8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts['check:client']).toContain('--tsconfig tsconfig.check.json');

    const sectionsSrc = fs.readFileSync(path.join(rootDir, 'src/libs/ui/sections.ts'), 'utf-8');
    expect(sectionsSrc).not.toMatch(/from\s+['"]@client\/blocks\/index['"]/);
    expect(sectionsSrc).toContain('inspectClientBlockRegistrations');
  });

  it('Bug 4 & Suggestion #3: pkg-manager defaults to npm with lockfile/env detection, and headingTag is documented', async () => {
    const { detectPkgManager, installDepsCmd, runScriptCmd } = await import(
      '../../scripts/lib/pkg-manager.mjs'
    );
    const os = await import('node:os');
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-detect-'));
    try {
      expect(detectPkgManager(tmpRoot, {})).toBe('npm');
      expect(runScriptCmd('check:client', '', 'npm')).toBe('npm run check:client');
      expect(installDepsCmd('npm')).toBe('npm install');

      fs.writeFileSync(path.join(tmpRoot, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n', 'utf-8');
      expect(detectPkgManager(tmpRoot, {})).toBe('pnpm');
      expect(detectPkgManager(tmpRoot, { npm_config_user_agent: 'bun/1.1.0 npm/? node/v22' })).toBe('bun');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }

    const blocksApi = fs.readFileSync(path.join(rootDir, 'docs/BLOCKS-API.md'), 'utf-8');
    const blocksRef = fs.readFileSync(path.join(rootDir, 'docs-client/BLOCKS-REFERENCE.md'), 'utf-8');
    expect(blocksApi).toContain('headingTag');
    expect(blocksRef).toContain('headingTag');
  });

  it('Bug 3: starter:seed --clean deletes only starter asset files, preserves custom assets, and honors --dry-run and --keep-assets', async () => {
    const os = await import('node:os');
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'seed-clean-'));
    try {
      for (const rel of ['package.json', 'app.config.json', '.pages.yml']) {
        fs.copyFileSync(path.join(rootDir, rel), path.join(tmpRoot, rel));
      }
      fs.cpSync(path.join(rootDir, 'client'), path.join(tmpRoot, 'client'), { recursive: true });
      fs.cpSync(path.join(rootDir, 'messages'), path.join(tmpRoot, 'messages'), { recursive: true });
      fs.cpSync(path.join(rootDir, 'scripts'), path.join(tmpRoot, 'scripts'), { recursive: true });
      fs.symlinkSync(path.join(rootDir, 'node_modules'), path.join(tmpRoot, 'node_modules'), 'dir');

      fs.mkdirSync(path.join(tmpRoot, 'starter-kit/assets/content/pages/about'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'starter-kit/assets/germancert'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'starter-kit/content/pages/about'), { recursive: true });
      fs.writeFileSync(path.join(tmpRoot, 'starter-kit/assets/content/pages/about/hero.png'), 'starter', 'utf-8');
      fs.writeFileSync(path.join(tmpRoot, 'starter-kit/assets/germancert/hero.png'), 'starter-gc', 'utf-8');
      fs.writeFileSync(path.join(tmpRoot, 'starter-kit/content/pages/about/en.mdx'), '---\ntitle: "About"\nslug: "about"\ndraft: false\n---\n', 'utf-8');

      // Populate src/assets with matching starter files AND custom client files
      fs.mkdirSync(path.join(tmpRoot, 'src/assets/content/pages/about'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'src/assets/germancert'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'src/content/pages/about'), { recursive: true });
      const starterHero = path.join(tmpRoot, 'src/assets/content/pages/about/hero.png');
      const customAbout = path.join(tmpRoot, 'src/assets/content/pages/about/custom.png');
      const starterGc = path.join(tmpRoot, 'src/assets/germancert/hero.png');
      const customGc = path.join(tmpRoot, 'src/assets/germancert/custom.png');
      fs.writeFileSync(starterHero, 'starter', 'utf-8');
      fs.writeFileSync(customAbout, 'custom-about', 'utf-8');
      fs.writeFileSync(starterGc, 'starter-gc', 'utf-8');
      fs.writeFileSync(customGc, 'custom-gc', 'utf-8');
      fs.writeFileSync(path.join(tmpRoot, 'src/content/pages/about/en.mdx'), '---\ntitle: "About"\nslug: "about"\ndraft: false\n---\n', 'utf-8');

      const dryOut = execFileSync(
        process.execPath,
        [path.join(tmpRoot, 'scripts/seed-starter.mjs'), '--clean', '--dry-run', '--yes'],
        { cwd: tmpRoot, encoding: 'utf-8' }
      );
      expect(dryOut).toContain('hero.png');
      expect(dryOut).not.toContain('custom.png');
      expect(fs.existsSync(starterHero)).toBe(true);
      expect(fs.existsSync(customAbout)).toBe(true);

      execFileSync(
        process.execPath,
        [path.join(tmpRoot, 'scripts/seed-starter.mjs'), '--clean', '--keep-assets', '--yes'],
        { cwd: tmpRoot, encoding: 'utf-8' }
      );
      expect(fs.existsSync(starterHero)).toBe(true);
      expect(fs.existsSync(customGc)).toBe(true);

      execFileSync(
        process.execPath,
        [path.join(tmpRoot, 'scripts/seed-starter.mjs'), '--clean', '--yes'],
        { cwd: tmpRoot, encoding: 'utf-8' }
      );
      expect(fs.existsSync(starterHero)).toBe(false);
      expect(fs.existsSync(starterGc)).toBe(false);
      expect(fs.existsSync(customAbout)).toBe(true);
      expect(fs.existsSync(customGc)).toBe(true);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  }, 45_000);

  it('Suggestion #2: resolveSeedPack provides curated translations for de, fr, ar, tr, es without touching core', async () => {
    const { resolveSeedPack, SEED_PACK_LOCALES } = await import(
      '../../scripts/lib/locale-seed-translations.mjs'
    );
    expect([...SEED_PACK_LOCALES].sort()).toEqual(['ar', 'de', 'es', 'fr', 'tr']);
    const dePack = resolveSeedPack('de');
    expect(dePack).toBeTruthy();
    expect(dePack?.messages.nav_home).toBe('Startseite');
    expect(dePack?.messages.drawer_tab_search).toBe('Suche');
    expect(dePack?.pageTitles.home).toBe('Startseite');

    const arPack = resolveSeedPack('ar-SA');
    expect(arPack?.messages.nav_home).toBe('الرئيسية');
  });

  it('Suggestion #4: new:page --preset=legal scaffolds minimal prose page populated from business & site config without image', async () => {
    const os = await import('node:os');
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'legal-preset-'));
    try {
      for (const rel of ['package.json', 'app.config.json', '.pages.yml']) {
        fs.copyFileSync(path.join(rootDir, rel), path.join(tmpRoot, rel));
      }
      fs.cpSync(path.join(rootDir, 'client'), path.join(tmpRoot, 'client'), { recursive: true });
      fs.cpSync(path.join(rootDir, 'messages'), path.join(tmpRoot, 'messages'), { recursive: true });
      fs.cpSync(path.join(rootDir, 'scripts'), path.join(tmpRoot, 'scripts'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'src/libs/config'), { recursive: true });
      fs.copyFileSync(
        path.join(rootDir, 'src/libs/config/theme-presets.json'),
        path.join(tmpRoot, 'src/libs/config/theme-presets.json')
      );
      fs.symlinkSync(path.join(rootDir, 'node_modules'), path.join(tmpRoot, 'node_modules'), 'dir');

      const clientCfgPath = path.join(tmpRoot, 'client/config.json');
      fs.writeFileSync(
        clientCfgPath,
        JSON.stringify(
          {
            site: { name: 'GERMANCERT GmbH', contactEmail: 'info@germancert.example' },
            business: {
              legalName: 'GERMANCERT Zertifizierungs GmbH',
              address: 'Friedrichstraße 12',
              postalCode: '10117',
              city: 'Berlin',
              country: 'Deutschland',
              vatId: 'DE999888777',
            },
          },
          null,
          2
        ),
        'utf-8'
      );

      execFileSync(
        process.execPath,
        [
          path.join(tmpRoot, 'scripts/new-page.mjs'),
          'impressum',
          '--preset=legal',
          '--skip-nav',
          '--title=Impressum',
          '--desc=Rechtliche Angaben',
        ],
        { cwd: tmpRoot, encoding: 'utf-8' }
      );

      const mdxPath = path.join(tmpRoot, `src/content/pages/impressum/${DEFAULT_LOCALE}.mdx`);
      expect(fs.existsSync(mdxPath)).toBe(true);
      const mdx = fs.readFileSync(mdxPath, 'utf-8');
      expect(mdx).toMatch(/^hero:\s*["']?minimal["']?$/m);
      expect(mdx).toMatch(/^container:\s*["']?prose["']?$/m);
      expect(mdx).not.toMatch(/^image:/m);
      expect(mdx).toContain('GERMANCERT Zertifizierungs GmbH');
      expect(mdx).toContain('info@germancert.example');
      expect(mdx).toContain('DE999888777');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('Suggestion #5: generate-assets supports --from-dark-logo, --og-theme, and --badge-bg to render distinct 1200x630 OG images', async () => {
    const os = await import('node:os');
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-assets-'));
    try {
      for (const rel of ['package.json', 'app.config.json']) {
        fs.copyFileSync(path.join(rootDir, rel), path.join(tmpRoot, rel));
      }
      fs.cpSync(path.join(rootDir, 'client'), path.join(tmpRoot, 'client'), { recursive: true });
      fs.cpSync(path.join(rootDir, 'scripts'), path.join(tmpRoot, 'scripts'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'src/libs/config'), { recursive: true });
      fs.copyFileSync(
        path.join(rootDir, 'src/libs/config/theme-presets.json'),
        path.join(tmpRoot, 'src/libs/config/theme-presets.json')
      );
      fs.mkdirSync(path.join(tmpRoot, 'public'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'src/assets/brand'), { recursive: true });
      fs.symlinkSync(path.join(rootDir, 'node_modules'), path.join(tmpRoot, 'node_modules'), 'dir');

      const lightLogo = path.join(tmpRoot, 'src/assets/brand/logo-light.svg');
      const darkLogo = path.join(tmpRoot, 'src/assets/brand/logo-dark.svg');
      fs.writeFileSync(
        lightLogo,
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#0f172a"/></svg>',
        'utf-8'
      );
      fs.writeFileSync(
        darkLogo,
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="#38bdf8"/></svg>',
        'utf-8'
      );

      execFileSync(
        process.execPath,
        [
          path.join(tmpRoot, 'scripts/generate-assets.mjs'),
          '--brand-only',
          '--force',
          `--from-logo=${lightLogo}`,
          `--from-dark-logo=${darkLogo}`,
          '--og-theme=dark',
          '--badge-bg=transparent',
        ],
        { cwd: tmpRoot, encoding: 'utf-8' }
      );
      const darkOg = fs.readFileSync(path.join(tmpRoot, 'src/assets/og-default.png'));
      expect(darkOg.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(darkOg.readUInt32BE(16)).toBe(1200);
      expect(darkOg.readUInt32BE(20)).toBe(630);

      execFileSync(
        process.execPath,
        [
          path.join(tmpRoot, 'scripts/generate-assets.mjs'),
          '--brand-only',
          '--force',
          `--from-logo=${lightLogo}`,
          '--og-theme=light',
          '--badge-bg=light',
        ],
        { cwd: tmpRoot, encoding: 'utf-8' }
      );
      const lightOg = fs.readFileSync(path.join(tmpRoot, 'src/assets/og-default.png'));
      expect(lightOg.readUInt32BE(16)).toBe(1200);
      expect(lightOg.readUInt32BE(20)).toBe(630);
      expect(Buffer.compare(darkOg, lightOg)).not.toBe(0);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('upstream-sync.mjs syncs core template paths cleanly while preserving client/, content, assets, and package.json', async () => {
    const {
      CORE_SYNC_PATHS,
      PROTECTED_CLIENT_PATHS,
      listChangedCorePaths,
      syncFromUpstreamRef,
    } = await import('../../scripts/upstream-sync.mjs');
    expect(CORE_SYNC_PATHS).toContain('src/components/');
    expect(PROTECTED_CLIENT_PATHS).toContain('client/');

    const os = await import('node:os');
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'upstream-sync-'));
    try {
      const git = (args: string[]) =>
        execFileSync('git', args, { cwd: tmpRoot, encoding: 'utf-8' });

      git(['init', '-b', 'main']);
      git(['config', 'user.email', 'test@example.com']);
      git(['config', 'user.name', 'Test User']);

      fs.mkdirSync(path.join(tmpRoot, 'src/components/ui'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'src/content/pages/home'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'client'), { recursive: true });
      fs.writeFileSync(path.join(tmpRoot, 'src/components/ui/Keep.astro'), '<div>v1</div>\n');
      fs.writeFileSync(path.join(tmpRoot, 'src/components/ui/OldCore.astro'), '<div>legacy</div>\n');
      fs.writeFileSync(path.join(tmpRoot, 'src/content/pages/home/en.mdx'), '# Client Home\n');
      fs.writeFileSync(path.join(tmpRoot, 'client/config.json'), '{"site":{"name":"ClientCo"}}\n');
      fs.writeFileSync(
        path.join(tmpRoot, 'package.json'),
        JSON.stringify({ name: 'client-site', scripts: { custom: 'echo hi' }, dependencies: { astro: '^7.0.0' } }, null, 2)
      );
      git(['add', '.']);
      git(['commit', '-m', 'base client state']);

      // Simulate an upstream branch commit
      git(['checkout', '-b', 'upstream-sim']);
      fs.writeFileSync(path.join(tmpRoot, 'src/components/ui/Keep.astro'), '<div>v2</div>\n');
      fs.writeFileSync(path.join(tmpRoot, 'src/components/ui/NewCore.astro'), '<div>new</div>\n');
      fs.rmSync(path.join(tmpRoot, 'src/components/ui/OldCore.astro'));
      // Upstream changes to client/, content, and package.json must NEVER overwrite client work
      fs.writeFileSync(path.join(tmpRoot, 'client/config.json'), '{"site":{"name":"UpstreamReset"}}\n');
      fs.writeFileSync(path.join(tmpRoot, 'src/content/pages/home/en.mdx'), '# Upstream Demo\n');
      fs.writeFileSync(
        path.join(tmpRoot, 'package.json'),
        JSON.stringify(
          {
            name: 'upstream-template',
            scripts: { custom: 'echo hi', 'upstream:sync': 'node scripts/upstream-sync.mjs' },
            dependencies: { astro: '^7.4.7' },
          },
          null,
          2
        )
      );
      git(['add', '-A']);
      git(['commit', '-m', 'upstream v2']);

      git(['checkout', 'main']);

      const dryPlan = listChangedCorePaths({ rootDir: tmpRoot, ref: 'upstream-sim' });
      expect(dryPlan.added).toEqual(['src/components/ui/NewCore.astro']);
      expect(dryPlan.updated).toEqual(['src/components/ui/Keep.astro']);
      expect(dryPlan.deleted).toEqual(['src/components/ui/OldCore.astro']);
      expect(dryPlan.packageDiff?.hasChanges).toBe(true);
      expect(dryPlan.packageDiff?.scripts).toEqual([
        {
          name: 'upstream:sync',
          kind: 'added',
          local: null,
          upstream: 'node scripts/upstream-sync.mjs',
        },
      ]);

      const dryResult = syncFromUpstreamRef({ rootDir: tmpRoot, ref: 'upstream-sim', dryRun: true });
      expect(dryResult.applied).toBe(false);
      expect(fs.readFileSync(path.join(tmpRoot, 'src/components/ui/Keep.astro'), 'utf-8')).toBe('<div>v1</div>\n');

      const applied = syncFromUpstreamRef({ rootDir: tmpRoot, ref: 'upstream-sim' });
      expect(applied.applied).toBe(true);
      expect(fs.readFileSync(path.join(tmpRoot, 'src/components/ui/Keep.astro'), 'utf-8')).toBe('<div>v2</div>\n');
      expect(fs.readFileSync(path.join(tmpRoot, 'src/components/ui/NewCore.astro'), 'utf-8')).toBe('<div>new</div>\n');
      expect(fs.existsSync(path.join(tmpRoot, 'src/components/ui/OldCore.astro'))).toBe(false);

      // Client files and package.json must stay untouched
      expect(fs.readFileSync(path.join(tmpRoot, 'client/config.json'), 'utf-8')).toBe('{"site":{"name":"ClientCo"}}\n');
      expect(fs.readFileSync(path.join(tmpRoot, 'src/content/pages/home/en.mdx'), 'utf-8')).toBe('# Client Home\n');
      const localPkg = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'package.json'), 'utf-8'));
      expect(localPkg.name).toBe('client-site');
      expect(localPkg.dependencies.astro).toBe('^7.0.0');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('detects unregistered custom client hero blocks for doctor.mjs while respecting CLIENT_HERO_BLOCKS', async () => {
    const { inspectClientBlockRegistrations, inspectCustomSectionHero } = await import(
      '../../scripts/lib/client-templates.mjs'
    );
    const os = await import('node:os');
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'custom-hero-check-'));
    try {
      fs.mkdirSync(path.join(tmpRoot, 'client', 'blocks'), { recursive: true });
      fs.writeFileSync(
        path.join(tmpRoot, 'client', 'blocks', 'BespokeBanner.astro'),
        '---\ninterface Props { headingTag?: "h1" | "h2"; title: string }\n---\n<section><HeroHeadline headingTag="h1" lead="Welcome" /></section>\n'
      );
      fs.writeFileSync(
        path.join(tmpRoot, 'client', 'blocks', 'StandardBand.astro'),
        '<section><h2>Features</h2></section>\n'
      );
      fs.writeFileSync(
        path.join(tmpRoot, 'client', 'blocks', 'DeclaredHero.astro'),
        '<section><h1>Already Declared</h1></section>\n'
      );
      fs.writeFileSync(
        path.join(tmpRoot, 'client', 'blocks', 'index.ts'),
        [
          "import BespokeBanner from './BespokeBanner.astro';",
          "import StandardBand from './StandardBand.astro';",
          "import DeclaredHero from './DeclaredHero.astro';",
          'export const CLIENT_BLOCKS = { BespokeHero: BespokeBanner, StandardBand, DeclaredHero };',
          "export const CLIENT_HERO_BLOCKS = ['DeclaredHero'];",
        ].join('\n')
      );

      const regs = inspectClientBlockRegistrations(tmpRoot);
      const bespoke = inspectCustomSectionHero(tmpRoot, 'BespokeHero', regs);
      expect(bespoke.isRegisteredClientBlock).toBe(true);
      expect(bespoke.isDeclaredHero).toBe(false);
      expect(bespoke.hasHeroMarkup).toBe(true);
      expect(bespoke.isCustomHero).toBe(true);

      const standard = inspectCustomSectionHero(tmpRoot, 'StandardBand', regs);
      expect(standard.isCustomHero).toBe(false);
      expect(standard.hasHeroMarkup).toBe(false);

      const declared = inspectCustomSectionHero(tmpRoot, 'DeclaredHero', regs);
      expect(declared.isDeclaredHero).toBe(true);
      expect(declared.isCustomHero).toBe(false);

      const doctorSrc = fs.readFileSync(path.join(rootDir, 'scripts/doctor.mjs'), 'utf-8');
      expect(doctorSrc).toContain('inspectCustomSectionHero(');
      expect(doctorSrc).toContain('not listed in CLIENT_HERO_BLOCKS');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('collects and formats categorized dist/ build size breakdowns', async () => {
    const { collectDistSizeBreakdown, formatDistSizeReport } = await import(
      '../../scripts/lib/dist-assets.mjs'
    );
    const os = await import('node:os');
    const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-size-'));
    try {
      fs.mkdirSync(path.join(tmpDist, '_astro'), { recursive: true });
      fs.mkdirSync(path.join(tmpDist, 'pagefind'), { recursive: true });
      fs.writeFileSync(path.join(tmpDist, 'index.html'), 'a'.repeat(1200));
      fs.writeFileSync(path.join(tmpDist, '_astro', 'hero.webp'), 'b'.repeat(4096));
      fs.writeFileSync(path.join(tmpDist, '_astro', 'font.woff2'), 'c'.repeat(2048));
      fs.writeFileSync(path.join(tmpDist, '_astro', 'app.css'), 'd'.repeat(512));
      fs.writeFileSync(path.join(tmpDist, '_astro', 'app.js'), 'e'.repeat(1024));
      fs.writeFileSync(path.join(tmpDist, 'pagefind', 'pagefind.js'), 'f'.repeat(600));

      const breakdown = collectDistSizeBreakdown(tmpDist);
      expect(breakdown.totalFiles).toBe(6);
      expect(breakdown.totalBytes).toBe(1200 + 4096 + 2048 + 512 + 1024 + 600);
      expect(breakdown.categories.images).toEqual({ files: 1, bytes: 4096 });
      expect(breakdown.categories.fonts).toEqual({ files: 1, bytes: 2048 });
      expect(breakdown.categories.search).toEqual({ files: 1, bytes: 600 });
      expect(breakdown.largestFiles[0].path).toBe('_astro/hero.webp');

      const report = formatDistSizeReport(breakdown, { topN: 3 });
      expect(report).toContain('dist/ build size:');
      expect(report).toContain('6 file(s)');
      expect(report).toContain('_astro/hero.webp');

      const pagefindScript = fs.readFileSync(path.join(rootDir, 'scripts/index-pagefind.mjs'), 'utf-8');
      expect(pagefindScript).toContain('collectDistSizeBreakdown(distDir)');
      expect(pagefindScript).toContain('formatDistSizeReport(distBreakdown)');
    } finally {
      fs.rmSync(tmpDist, { recursive: true, force: true });
    }
  });

  it('resolves aligned WebP preload descriptors from HERO_MEDIA_PRESETS', async () => {
    const { HERO_MEDIA_PRESETS, resolveHeroImagePreload } = await import('@/libs/content/media');
    const mockImage = {
      src: '/assets/hero.png',
      width: 1600,
      height: 900,
      format: 'png' as const,
    };
    const mockGetImage = async ({ src, width, format, quality }: { src: unknown; width?: number; format?: string; quality?: number }) => {
      void src;
      void quality;
      return {
        src: `/_astro/hero.${width}.${format ?? 'webp'}`,
        attributes: {},
        options: {},
        rawOptions: {},
      };
    };

    const preload = await resolveHeroImagePreload(
      mockImage,
      mockGetImage as never,
      HERO_MEDIA_PRESETS.landingHeroSplit
    );
    expect(preload).toBeDefined();
    expect(preload?.type).toBe('image/webp');
    expect(preload?.imageSizes).toBe(HERO_MEDIA_PRESETS.landingHeroSplit.sizes);
    expect(preload?.imageSrcSet).toContain('480w');
    expect(preload?.imageSrcSet).toContain('1280w');
    expect(preload?.href).toBe('/_astro/hero.1280.webp');

    const strPreload = await resolveHeroImagePreload(
      '/uploads/banner.webp',
      mockGetImage as never,
      HERO_MEDIA_PRESETS.pageHeroBand
    );
    expect(strPreload).toEqual({ href: '/uploads/banner.webp' });
  });

  it('audit-i18n.mjs scans site config translations (menus, footer, topBanner, topics, collection fields/options, search placeholder)', async () => {
    const os = await import('node:os');
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'audit-cfg-i18n-'));
    try {
      fs.copyFileSync(path.join(rootDir, 'app.config.json'), path.join(tmpRoot, 'app.config.json'));
      fs.mkdirSync(path.join(tmpRoot, 'client/messages'), { recursive: true });
      fs.copyFileSync(path.join(rootDir, 'client/cms.json'), path.join(tmpRoot, 'client/cms.json'));
      fs.cpSync(path.join(rootDir, 'messages'), path.join(tmpRoot, 'messages'), { recursive: true });
      fs.cpSync(path.join(rootDir, 'scripts'), path.join(tmpRoot, 'scripts'), { recursive: true });

      fs.writeFileSync(
        path.join(tmpRoot, 'client/locales.json'),
        JSON.stringify(
          {
            defaultLocale: 'de',
            locales: ['de', 'fr'],
            metadata: {
              de: {
                dir: 'ltr',
                htmlLang: 'de',
                name: 'Deutsch',
                typography: { bodyPreset: 'system', letterSpacing: 'natural', lineHeight: 1.6 },
              },
              fr: {
                dir: 'ltr',
                htmlLang: 'fr',
                name: 'Français',
                typography: { bodyPreset: 'system', letterSpacing: 'natural', lineHeight: 1.6 },
              },
            },
          },
          null,
          2
        ),
        'utf-8'
      );
      fs.writeFileSync(path.join(tmpRoot, 'client/messages/de.json'), '{}', 'utf-8');
      fs.writeFileSync(path.join(tmpRoot, 'client/messages/fr.json'), '{}', 'utf-8');
      fs.mkdirSync(path.join(tmpRoot, 'src/content/pages/home'), { recursive: true });
      fs.writeFileSync(
        path.join(tmpRoot, 'src/content/pages/home/de.mdx'),
        '---\ntitle: "Start"\nslug: ""\ndraft: false\n---\n',
        'utf-8'
      );
      fs.writeFileSync(
        path.join(tmpRoot, 'src/content/pages/home/fr.mdx'),
        '---\ntitle: "Accueil"\nslug: ""\ndraft: false\n---\n',
        'utf-8'
      );

      // Config missing French translations across all Section 5b categories
      fs.writeFileSync(
        path.join(tmpRoot, 'client/config.json'),
        JSON.stringify(
          {
            ui: {
              topBanner: {
                enabled: true,
                message: 'Wartungsfenster am Sonntag',
                messageByLocale: { de: 'Wartungsfenster am Sonntag' },
              },
              navigation: {
                menus: [
                  {
                    id: 'main',
                    title: 'Hauptmenü',
                    items: [{ label: 'Leistungen', href: '/services/' }],
                  },
                ],
                footerColumns: [
                  {
                    title: 'Unternehmen',
                    items: [{ label: 'Über uns', href: '/about/' }],
                  },
                ],
              },
            },
            api: {
              topics: [{ value: 'sales', label: 'Vertrieb' }],
            },
            content: {
              types: {
                catalog: {
                  enabled: true,
                  base: 'catalog',
                  labels: { de: 'Katalog' },
                  descriptions: { de: 'Produktübersicht' },
                  search: { placeholder: { de: 'Suchen...' } },
                  fields: [
                    {
                      name: 'tier',
                      type: 'enum',
                      label: 'Stufe',
                      options: ['pro', 'enterprise'],
                      optionLabels: {
                        pro: { de: 'Profi', fr: 'Pro' },
                      },
                      filter: { enabled: true, label: 'Stufe filtern', allLabel: { de: 'Alle' } },
                    },
                  ],
                },
              },
            },
          },
          null,
          2
        ),
        'utf-8'
      );

      const warnOut = execFileSync(
        process.execPath,
        [path.join(tmpRoot, 'scripts/audit-i18n.mjs'), '--json'],
        { cwd: tmpRoot, encoding: 'utf-8' }
      );
      const warnParsed = JSON.parse(warnOut) as { errors: string[]; warnings: string[] };
      expect(warnParsed.errors).toEqual([]);
      expect(warnParsed.warnings.some((w) => w.includes('ui.topBanner.messageByLocale'))).toBe(true);
      expect(warnParsed.warnings.some((w) => w.includes('ui.navigation.menus[0].items[0].labels'))).toBe(true);
      expect(warnParsed.warnings.some((w) => w.includes('ui.navigation.footerColumns[0].titles'))).toBe(true);
      expect(warnParsed.warnings.some((w) => w.includes('api.topics[0].labels'))).toBe(true);
      expect(warnParsed.warnings.some((w) => w.includes('content.types.catalog.search.placeholder'))).toBe(true);
      expect(warnParsed.warnings.some((w) => w.includes('content.types.catalog.fields[0].optionLabels.enterprise'))).toBe(true);
      expect(warnParsed.warnings.some((w) => w.includes('content.types.catalog.fields[0].filter.allLabel'))).toBe(true);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});





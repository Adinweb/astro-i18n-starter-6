import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { buildAllowListedCommand } from '../../scripts/lib/studio/handlers-ops.mjs';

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
      path.join(rootDir, 'src/components/HeaderMenuBranch.astro'),
      'utf-8'
    );
    expect(src).toContain('group-focus-within/sub:block');
    expect(src).not.toMatch(/(?:^|\s)focus-within\/sub:block/);
  });

  it('HorizontalNavItem.astro binds chevron rotation to aria-expanded instead of stale focus-within', () => {
    const src = fs.readFileSync(
      path.join(rootDir, 'src/components/HorizontalNavItem.astro'),
      'utf-8'
    );
    expect(src).toContain('group-has-[[data-dropdown-trigger][aria-expanded=true]]:rotate-180');
  });

  it('ContactForm.astro generates per-instance unique IDs instead of hardcoded locale-only IDs', () => {
    const src = fs.readFileSync(path.join(rootDir, 'src/components/ContactForm.astro'), 'utf-8');
    expect(src).toContain('const instancePrefix = id ?? `contact-${crypto.randomUUID().slice(0, 6)}`;');
    expect(src).toContain('id={`${instancePrefix}-name-${locale}`}');
    expect(src).toContain('errorId={`${instancePrefix}-email-error-${locale}`}');
  });

  it('CollectionBrowser.astro keeps search visibility consistent and debounces text/range inputs', () => {
    const src = fs.readFileSync(
      path.join(rootDir, 'src/components/CollectionBrowser.astro'),
      'utf-8'
    );
    expect(src).toContain('const showSearchInput = searchEnabled && published.length > 1;');
    expect(src).toContain('{showSearchInput && (');
    expect(src).toContain('scheduleFilterApply()');
    expect(src).toContain('cancelPendingFilterDebounce()');
  });

  it('CarouselSection.astro cleans up autoplay timers and AbortController listeners on astro:before-swap', () => {
    const src = fs.readFileSync(
      path.join(rootDir, 'src/components/CarouselSection.astro'),
      'utf-8'
    );
    expect(src).toContain('activeCarouselCleanups');
    expect(src).toContain('abortController.abort()');
    expect(src).toContain('window.clearInterval(timer)');
  });

  it('SearchModal.astro closes mobile drawer before opening modal dialog', () => {
    const src = fs.readFileSync(path.join(rootDir, 'src/components/SearchModal.astro'), 'utf-8');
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
    expect(mediaOut).toMatch(/No unoptimized PNG\/JPEG files|Would convert/);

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
  });
});

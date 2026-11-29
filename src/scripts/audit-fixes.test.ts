import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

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

  it('site:restore and media:optimize CLI entrypoints execute cleanly with --help / --dry-run', () => {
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
  });
});

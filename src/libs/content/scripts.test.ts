import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalizeBatchData } from '../../../scripts/i18n-add-batch.mjs';
import { mergeTranslation } from '../../../scripts/i18n-add.mjs';
import {
  normalizeImageReference,
  resolveImageOption,
  findArtworkFile,
  placeArtwork,
  placeArtworkFor,
} from '../../../scripts/lib/image-reference.mjs';
import {
  parseFrontmatter as parsePageFm,
  stringifyFrontmatter as stringifyPageFm,
} from '../../../scripts/new-page.mjs';
import {
  parseFrontmatter as parsePostFm,
  stringifyFrontmatter as stringifyPostFm,
} from '../../../scripts/new-post.mjs';
import {
  escapeYamlString,
  unescapeYamlDoubleQuoted,
} from '../../../scripts/lib/frontmatter.mjs';
import { parseLocaleConfig, readLocaleConfig } from '../../../scripts/lib/locales.mjs';
import {
  deepMergeConfig,
  diffSparseConfig,
} from '../../../scripts/lib/config.mjs';
import {
  compileMessages,
  findParaglideBin,
} from '../../../scripts/lib/compile-messages.mjs';
import {
  DEFAULT_CLS_BUDGET,
  DEFAULT_JS_BUDGET_KB,
  DEFAULT_LIGHTHOUSE_THRESHOLDS,
  evaluateClsMetric,
  evaluateJsBudget,
  evaluateLighthouseResult,
  isTrackedAppScriptUrl,
  summarizeAxeViolations,
} from '../../../scripts/lib/qa-metrics.mjs';
import { resolveChromiumExecutable } from '../../../scripts/lib/chromium.mjs';
import { upsertEnvContent } from '../../../scripts/client-bootstrap.mjs';
import { extractMessagePlaceholders } from '../../../scripts/lib/merge-messages.mjs';

describe('scripts/i18n-add-batch.mjs normalizeBatchData', () => {
  const activeLocales = ['en', 'de', 'fr', 'fa', 'ar'];

  it('normalizes key-to-locale dictionary mapping', () => {
    const input = {
      checkout_title: {
        en: 'Checkout',
        fa: 'تسویه حساب',
        de: 'Kasse',
      },
      checkout_submit: {
        en: 'Place Order',
        fa: 'ثبت سفارش',
      },
    };

    const normalized = normalizeBatchData(input, '', activeLocales, 'en');
    expect(normalized).toBeDefined();
    expect(normalized.checkout_title).toEqual({
      en: 'Checkout',
      fa: 'تسویه حساب',
      de: 'Kasse',
    });
    expect(normalized.checkout_submit).toEqual({
      en: 'Place Order',
      fa: 'ثبت سفارش',
    });
  });

  it('normalizes locale-to-keys dictionary mapping', () => {
    const input = {
      en: {
        checkout_title: 'Checkout',
        checkout_submit: 'Place Order',
      },
      fa: {
        checkout_title: 'تسویه حساب',
        checkout_submit: 'ثبت سفارش',
      },
    };

    const normalized = normalizeBatchData(input, '', activeLocales, 'en');
    expect(normalized.checkout_title).toEqual({
      en: 'Checkout',
      fa: 'تسویه حساب',
    });
    expect(normalized.checkout_submit).toEqual({
      en: 'Place Order',
      fa: 'ثبت سفارش',
    });
  });

  it('normalizes nested category mapping and applies category prefix', () => {
    const input = {
      auth: {
        login: { en: 'Sign In', fa: 'ورود' },
        register: { en: 'Sign Up', fa: 'ثبت نام' },
      },
    };

    const normalized = normalizeBatchData(input, '', activeLocales, 'en');
    expect(normalized.auth_login).toEqual({ en: 'Sign In', fa: 'ورود' });
    expect(normalized.auth_register).toEqual({ en: 'Sign Up', fa: 'ثبت نام' });
  });

  it('applies default category prefix when key does not have it', () => {
    const input = {
      save: { en: 'Save', fa: 'ذخیره' },
      button_cancel: { en: 'Cancel', fa: 'انصراف' },
    };

    const normalized = normalizeBatchData(input, 'button', activeLocales, 'en');
    expect(normalized.button_save).toEqual({ en: 'Save', fa: 'ذخیره' });
    expect(normalized.button_cancel).toEqual({ en: 'Cancel', fa: 'انصراف' });
  });

  it('normalizes array format with keys and translations', () => {
    const input = [
      { key: 'cta_buy', en: 'Buy Now', fa: 'خرید' },
      { key: 'cta_learn', en: 'Learn More', fa: 'بیشتر بدانید' },
    ];

    const normalized = normalizeBatchData(input, '', activeLocales, 'en');
    expect(normalized.cta_buy).toEqual({ en: 'Buy Now', fa: 'خرید' });
    expect(normalized.cta_learn).toEqual({ en: 'Learn More', fa: 'بیشتر بدانید' });
  });
});

describe('Frontmatter Parsing and Updating (new-page.mjs & new-post.mjs)', () => {
  it('parses page frontmatter and preserves markdown body exactly', () => {
    const raw = `---
title: "Original Page"
slug: "original-page"
description: "Original description"
draft: false
---

# Original Page

This is the body text that should never be deleted.
`;

    const { data, body } = parsePageFm(raw) as { data: Record<string, any>; body: string };
    expect(data.title).toBe('Original Page');
    expect(data.slug).toBe('original-page');
    expect(data.description).toBe('Original description');
    expect(data.draft).toBe(false);
    expect(body).toContain('This is the body text that should never be deleted.');

    // Update title and description while keeping slug and body
    data.title = 'Updated Page Title';
    data.description = 'Updated page description';

    const serialized = stringifyPageFm(data, body);
    expect(serialized).toContain('title: "Updated Page Title"');
    expect(serialized).toContain('slug: "original-page"');
    expect(serialized).toContain('description: "Updated page description"');
    expect(serialized).toContain('draft: false');
    expect(serialized).toContain('This is the body text that should never be deleted.');
  });

  it('round-trips flexible container, hero, flushTop, and template fields', () => {
    const raw = `---
title: "Custom Landing"
slug: "landing"
description: "Bespoke canvas page"
template: "home"
hero: "none"
container: "canvas"
flushTop: true
draft: false
---

<section class="layout-container">Custom section</section>
`;

    const { data, body } = parsePageFm(raw) as { data: Record<string, any>; body: string };
    expect(data.template).toBe('home');
    expect(data.hero).toBe('none');
    expect(data.container).toBe('canvas');
    expect(data.flushTop).toBe(true);
    expect(data.draft).toBe(false);

    const serialized = stringifyPageFm(data, body);
    expect(serialized).toContain('template: "home"');
    expect(serialized).toContain('hero: "none"');
    expect(serialized).toContain('container: "canvas"');
    expect(serialized).toContain('flushTop: true');
    expect(serialized).toContain('<section class="layout-container">Custom section</section>');
  });

  it('round-trips blog taxonomy arrays through post frontmatter', () => {
    const raw = `---
title: "Taxonomy Post"
slug: "taxonomy-post"
description: "With categories"
image: "./taxonomy-post.png"
categories: ["engineering", "guides"]
tags: ["astro", "i18n"]
publishedAt: 2026-06-01
draft: false
---

Body copy.
`;

    const { data, body } = parsePostFm(raw) as { data: Record<string, any>; body: string };
    expect(data.categories).toEqual(['engineering', 'guides']);
    expect(data.tags).toEqual(['astro', 'i18n']);
    expect(data.image).toBe('./taxonomy-post.png');

    data.tags = ['astro', 'rtl', 'performance'];
    const serialized = stringifyPostFm(data, body);
    expect(serialized).toContain('categories: ["engineering", "guides"]');
    expect(serialized).toContain('tags: ["astro", "rtl", "performance"]');
    expect(serialized).toContain('image: "./taxonomy-post.png"');
    expect(serialized).toContain('Body copy.');
  });

  it('parses post frontmatter and preserves publishedAt and markdown body', () => {
    const raw = `---
title: "Tech Trends 2026"
slug: "tech-trends"
description: "Predictions for 2026"
publishedAt: 2026-05-15
draft: false
---

# Tech Trends 2026

Content exploring future AI workflows...
`;

    const { data, body } = parsePostFm(raw) as { data: Record<string, any>; body: string };
    expect(data.title).toBe('Tech Trends 2026');
    expect(data.slug).toBe('tech-trends');
    expect(data.publishedAt).toBe('2026-05-15');
    expect(data.draft).toBe(false);

    // Update description and sync
    data.description = 'Synchronized new description';
    const serialized = stringifyPostFm(data, body);

    expect(serialized).toContain('description: "Synchronized new description"');
    expect(serialized).toContain('publishedAt: 2026-05-15');
    expect(serialized).toContain('Content exploring future AI workflows...');
  });

  it('escapes and unescapes quotes, backslashes, and unquoted updatedAt symmetrically', () => {
    const tricky = 'Guide to "Astro v7" & C:\\content\\blog';
    const escaped = escapeYamlString(tricky);
    expect(unescapeYamlDoubleQuoted(escaped)).toBe(tricky);

    const serialized = stringifyPostFm(
      {
        title: tricky,
        slug: 'astro-guide',
        description: 'Line with "quoted" segment',
        publishedAt: '2026-05-15',
        updatedAt: '2026-06-20',
        tags: ['tag"one', 'C:\\tag'],
        draft: false,
      },
      '\nBody text.\n'
    );

    expect(serialized).toContain('updatedAt: 2026-06-20');
    expect(serialized).not.toContain('updatedAt: "2026-06-20"');

    const reparsed = parsePostFm(serialized) as { data: Record<string, any>; body: string };
    expect(reparsed.data.title).toBe(tricky);
    expect(reparsed.data.description).toBe('Line with "quoted" segment');
    expect(reparsed.data.updatedAt).toBe('2026-06-20');
    expect(reparsed.data.tags).toEqual(['tag"one', 'C:\\tag']);
  });
});

describe('Hero artwork references (scripts/lib/image-reference.mjs)', () => {
  it('turns a file name into a reference relative to the content file', () => {
    expect(normalizeImageReference('cover.png')).toBe('./cover.png');
    expect(normalizeImageReference('./cover.png')).toBe('./cover.png');
  });

  it('keeps a sub-directory relative to the content file', () => {
    expect(normalizeImageReference('art/cover.png')).toBe('./art/cover.png');
  });

  it('recovers the intended path from a Git Bash mangled argument', () => {
    // Git Bash rewrites `/images/x.png` into `<git-root>/images/x.png`.
    expect(normalizeImageReference('C:/Program Files/Git/images/pages/contact.png')).toBe(
      './images/pages/contact.png'
    );
    expect(normalizeImageReference('/usr/bin/Git/images/blog/post.png')).toBe(
      './images/blog/post.png'
    );
  });

  it('rejects an absolute Windows path that is not under a Git root', () => {
    expect(normalizeImageReference('C:/Windows/System32/evil.png')).toBe('');
  });

  it('returns an empty string for a missing value', () => {
    expect(normalizeImageReference('')).toBe('');
    expect(normalizeImageReference(undefined)).toBe('');
  });
});

describe('Hero image option (resolveImageOption)', () => {
  it('normalizes a reference', () => {
    expect(resolveImageOption('cover.png', '')).toBe('./cover.png');
    expect(resolveImageOption('./blog/post.png', '')).toBe('./blog/post.png');
  });

  it('opts out of a page-specific artwork with "none"', () => {
    expect(resolveImageOption('none', '')).toBe('');
    expect(resolveImageOption('NONE', '')).toBe('');
  });

  it('rejects a value that cannot be mapped to a reference', () => {
    expect(resolveImageOption('C:/Windows/System32/evil.png', '')).toBeNull();
  });

  it('omits the image from the frontmatter when it is empty', () => {
    const serialized = stringifyPageFm(
      { title: 'Page', slug: 'page', description: 'Desc', image: undefined },
      '\n# Page\n'
    );
    expect(serialized).not.toContain('image:');
    expect(serialized).toContain('title: "Page"');
  });
});

describe('Artwork placement (scripts/lib/image-reference.mjs)', () => {
  let rootDir = '';
  let groupDir = '';

  beforeEach(() => {
    rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'astro-artwork-'));
    groupDir = path.join(rootDir, 'src', 'content', 'pages', 'contact');
    fs.mkdirSync(groupDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(rootDir, { recursive: true, force: true });
  });

  it('finds the artwork next to the content and in the project root', () => {
    const inGroup = path.join(groupDir, 'cover.png');
    fs.writeFileSync(inGroup, 'x');
    expect(findArtworkFile('./cover.png', rootDir, groupDir)).toBe(inGroup);

    const inRoot = path.join(rootDir, 'brand.png');
    fs.writeFileSync(inRoot, 'x');
    expect(findArtworkFile('./brand.png', rootDir, groupDir)).toBe(inRoot);
  });

  it('returns null when no artwork exists', () => {
    expect(findArtworkFile('./missing.png', rootDir, groupDir)).toBeNull();
  });

  it('copies an artwork into the group folder and references the copy', () => {
    const source = path.join(rootDir, 'brand.png');
    fs.writeFileSync(source, 'x');

    const reference = placeArtwork({ sourceFile: source, groupDir, group: 'contact' });

    expect(reference).toBe('./brand.png');
    expect(fs.existsSync(path.join(groupDir, 'brand.png'))).toBe(true);
  });

  it('keeps a file that already sits in the group folder', () => {
    const source = path.join(groupDir, 'cover.png');
    fs.writeFileSync(source, 'x');

    const reference = placeArtwork({ sourceFile: source, groupDir, group: 'contact' });

    expect(reference).toBe('./cover.png');
  });

  it('renames an artwork the generator would overwrite', () => {
    const source = path.join(rootDir, 'contact.png');
    fs.writeFileSync(source, 'x');

    const reference = placeArtwork({ sourceFile: source, groupDir, group: 'contact' });

    expect(reference).toBe('./contact-custom.png');
    expect(fs.existsSync(path.join(groupDir, 'contact-custom.png'))).toBe(true);
  });

  it('copies external artwork into src/assets/content/<collection>/<group>/ when rootDir & collection are provided', () => {
    const source = path.join(rootDir, 'brand.png');
    fs.writeFileSync(source, 'x');

    const reference = placeArtwork({
      sourceFile: source,
      rootDir,
      collection: 'pages',
      group: 'contact',
    });

    expect(reference).toBe('src/assets/content/pages/contact/brand.png');
    expect(fs.existsSync(path.join(rootDir, 'src', 'assets', 'content', 'pages', 'contact', 'brand.png'))).toBe(true);
  });

  it('keeps an existing file already in src/assets/ and resolves src/assets/... references', () => {
    const sharedDir = path.join(rootDir, 'src', 'assets', 'uploads');
    fs.mkdirSync(sharedDir, { recursive: true });
    const sharedFile = path.join(sharedDir, 'hero.webp');
    fs.writeFileSync(sharedFile, 'x');

    const reference = placeArtworkFor({
      value: 'src/assets/uploads/hero.webp',
      rootDir,
      groupDir,
      collection: 'pages',
      group: 'contact',
    });

    expect(reference).toBe('src/assets/uploads/hero.webp');
  });

  it('reports a missing artwork instead of a broken reference', () => {
    expect(
      placeArtworkFor({ value: './missing.png', rootDir, groupDir, group: 'contact' })
    ).toBeNull();
  });
});

describe('Translation preservation (i18n-add.mjs mergeTranslation)', () => {
  it('applies the explicit translation for the given locale', () => {
    const merged = mergeTranslation({}, 'nav_features', 'en', 'features', { en: 'Features' });
    expect(merged.nav_features).toBe('Features');
  });

  it('keeps an existing translation in a locale without an explicit value', () => {
    const dict = { nav_features: 'Funktionen' };
    const merged = mergeTranslation(dict, 'nav_features', 'de', 'features', { en: 'Features' });
    expect(merged.nav_features).toBe('Funktionen');
  });

  it('seeds a placeholder only for a key that does not exist yet', () => {
    const merged = mergeTranslation({}, 'nav_features', 'de', 'features', { en: 'Features' });
    expect(merged.nav_features).toBe('[TODO: de] features');
  });

  it('never mutates the dictionary it was given', () => {
    const dict = { nav_features: 'Funktionen' };
    mergeTranslation(dict, 'nav_features', 'en', 'features', { en: 'Features' });
    expect(dict.nav_features).toBe('Funktionen');
  });
});

describe('Locale configuration (scripts/lib/locales.mjs)', () => {
  const source = `
export const LOCALES = ['en', 'fa'] as const;
export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_METADATA = {
  en: {
    dir: 'ltr',
    htmlLang: 'en',
    name: 'English',
  },
  fa: {
    dir: 'rtl',
    htmlLang: 'fa',
    name: 'فارسی',
  },
} satisfies Record<Locale, LocaleMeta>;
`;

  it('reads the locale list, the default locale and the metadata', () => {
    const config = parseLocaleConfig(source);
    expect(config.locales).toEqual(['en', 'fa']);
    expect(config.defaultLocale).toBe('en');
    expect(config.metadata.fa.dir).toBe('rtl');
    expect(config.metadata.en.htmlLang).toBe('en');
  });

  it('does not depend on the order of the keys inside a locale block', () => {
    const reordered = source.replace(
      /(\n  \w+: \{\n)    dir: '(\w+)',\n/g,
      '$1    htmlLang: "x",\n    dir: "$2",\n'
    );
    expect(parseLocaleConfig(reordered).metadata.fa.dir).toBe('rtl');
    expect(parseLocaleConfig(reordered).metadata.en.dir).toBe('ltr');
  });

  it('reports a locale without a direction instead of guessing one', () => {
    const withoutDirection = source.replace("    dir: 'rtl',\n", '');
    expect(parseLocaleConfig(withoutDirection).metadata.fa.dir).toBeUndefined();
  });

  it('parses quoted BCP-47 hyphenated locale keys cleanly', () => {
    const bcpSource = `
export const LOCALES = ['en', 'pt-br'] as const;
export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_METADATA = {
  en: { dir: 'ltr', htmlLang: 'en', name: 'English' },
  'pt-br': { dir: 'ltr', htmlLang: 'pt-BR', name: 'Português' },
} satisfies Record<Locale, LocaleMeta>;
`;
    const parsed = parseLocaleConfig(bcpSource);
    expect(parsed.locales).toEqual(['en', 'pt-br']);
    expect(parsed.metadata['pt-br']?.dir).toBe('ltr');
  });

  it('describes the locales this project actually builds from client/locales.json', () => {
    const config = readLocaleConfig();
    const clientLocales = JSON.parse(
      fs.readFileSync(
        path.join(process.cwd(), 'client', 'locales.json'),
        'utf-8'
      )
    );
    expect(config.locales).toEqual(clientLocales.locales);
    expect(config.defaultLocale).toBe(clientLocales.defaultLocale);
    for (const locale of config.locales) {
      expect(['ltr', 'rtl']).toContain(config.metadata[locale].dir);
    }
  });
});

describe('Two-tier configuration helpers (scripts/lib/config.mjs)', () => {
  it('deep-merges client overrides onto upstream core config without mutating inputs', () => {
    const core = { site: { name: 'Core', author: 'Team' }, blog: { postsPerPage: 9 } };
    const override = { site: { name: 'Acme' } };
    const merged = deepMergeConfig(core, override);

    expect(merged).toEqual({
      site: { name: 'Acme', author: 'Team' },
      blog: { postsPerPage: 9 },
    });
    expect(core.site.name).toBe('Core');
  });

  it('computes minimal sparse diffs against core config', () => {
    const core = { site: { name: 'Core', author: 'Team' }, ui: { showSearch: true } };
    const next = { site: { name: 'Acme', author: 'Team' }, ui: { showSearch: true } };
    expect(diffSparseConfig(core, next)).toEqual({ site: { name: 'Acme' } });
    expect(diffSparseConfig(core, core)).toEqual({});
  });
});

describe('Paraglide CLI helper (scripts/lib/compile-messages.mjs)', () => {
  it(
    'merges core + client dictionaries into .paraglide-work and compiles without pnpm on PATH',
    () => {
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'astro-paraglide-compile-'));
      try {
        fs.mkdirSync(path.join(tempDir, 'client'), { recursive: true });
        fs.copyFileSync(
          path.join(process.cwd(), 'client', 'locales.json'),
          path.join(tempDir, 'client', 'locales.json')
        );
        fs.cpSync(path.join(process.cwd(), 'client', 'messages'), path.join(tempDir, 'client', 'messages'), {
          recursive: true,
        });
        fs.cpSync(path.join(process.cwd(), 'messages'), path.join(tempDir, 'messages'), {
          recursive: true,
        });
        const bin = findParaglideBin(process.cwd());
        expect(bin).toBeTruthy();
        const prevBin = process.env.PARAGLIDE_BIN;
        process.env.PARAGLIDE_BIN = bin!;
        try {
          compileMessages(tempDir);
        } finally {
          if (prevBin === undefined) delete process.env.PARAGLIDE_BIN;
          else process.env.PARAGLIDE_BIN = prevBin;
        }

        expect(fs.existsSync(path.join(tempDir, '.paraglide-work', 'project.inlang', 'settings.json'))).toBe(true);
        expect(fs.existsSync(path.join(tempDir, 'src', 'paraglide', 'messages.js'))).toBe(true);
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    },
    20_000
  );
});

describe('CLI --sync-frontmatter propagation (new-page.mjs & new-post.mjs)', () => {
  let sandboxDir: string;

  beforeEach(() => {
    sandboxDir = fs.mkdtempSync(path.join(os.tmpdir(), 'astro-sync-fm-'));
    fs.mkdirSync(path.join(sandboxDir, 'client'), { recursive: true });
    fs.writeFileSync(
      path.join(sandboxDir, 'client', 'locales.json'),
      JSON.stringify(
        {
          defaultLocale: 'en',
          locales: ['en', 'fa'],
          metadata: {
            en: { dir: 'ltr', htmlLang: 'en', name: 'English', typography: { bodyPreset: 'system' } },
            fa: { dir: 'rtl', htmlLang: 'fa', name: 'فارسی', typography: { bodyPreset: 'vazirmatn' } },
          },
        },
        null,
        2
      ),
      'utf-8'
    );
  });

  afterEach(() => {
    fs.rmSync(sandboxDir, { recursive: true, force: true });
  });

  it('propagates hero, container, flushTop, template, and image across locales in new-page.mjs --sync-frontmatter', async () => {
    const { execFileSync } = await import('node:child_process');
    const pageDir = path.join(sandboxDir, 'src', 'content', 'pages', 'showcase');
    fs.mkdirSync(pageDir, { recursive: true });

    fs.writeFileSync(
      path.join(pageDir, 'en.mdx'),
      `---
title: "Showcase"
slug: "showcase"
description: "English showcase"
template: "home"
hero: "none"
container: "canvas"
flushTop: true
draft: false
---

English body.
`,
      'utf-8'
    );

    fs.writeFileSync(
      path.join(pageDir, 'fa.mdx'),
      `---
title: "ویترین"
slug: "ویترین"
description: "ویترین فارسی"
image: "./showcase.png"
hero: "default"
container: "contained"
draft: false
---

متن فارسی.
`,
      'utf-8'
    );

    execFileSync(
      process.execPath,
      [path.join(process.cwd(), 'scripts', 'new-page.mjs'), 'showcase', '--sync-frontmatter', '--skip-nav'],
      { cwd: sandboxDir, stdio: 'pipe' }
    );

    const faParsed = parsePageFm(fs.readFileSync(path.join(pageDir, 'fa.mdx'), 'utf-8')) as {
      data: Record<string, unknown>;
      body: string;
    };
    expect(faParsed.data.title).toBe('ویترین');
    expect(faParsed.data.slug).toBe('ویترین');
    expect(faParsed.data.template).toBe('home');
    expect(faParsed.data.hero).toBe('none');
    expect(faParsed.data.container).toBe('canvas');
    expect(faParsed.data.flushTop).toBe(true);
    expect(faParsed.data.image).toBeUndefined();
    expect(faParsed.body).toContain('متن فارسی.');
  });

  it('propagates categories, tags, image, and publishedAt across locales in new-post.mjs --sync-frontmatter', async () => {
    const { execFileSync } = await import('node:child_process');
    const postDir = path.join(sandboxDir, 'src', 'content', 'blog', 'architecture-notes');
    fs.mkdirSync(postDir, { recursive: true });

    fs.writeFileSync(
      path.join(postDir, 'en.mdx'),
      `---
title: "Architecture Notes"
slug: "architecture-notes"
description: "System notes"
image: "./architecture-notes.png"
categories: ["engineering", "design"]
tags: ["astro", "rtl"]
publishedAt: 2026-07-10
draft: false
---

English post body.
`,
      'utf-8'
    );

    fs.writeFileSync(
      path.join(postDir, 'fa.mdx'),
      `---
title: "یادداشت‌های معماری"
slug: "یادداشت‌های-معماری"
description: "یادداشت‌های سیستم"
categories: ["guides"]
tags: ["i18n"]
publishedAt: 2026-01-01
draft: false
---

متن مقاله فارسی.
`,
      'utf-8'
    );

    execFileSync(
      process.execPath,
      [path.join(process.cwd(), 'scripts', 'new-post.mjs'), 'architecture-notes', '--sync-frontmatter'],
      { cwd: sandboxDir, stdio: 'pipe' }
    );

    const faParsed = parsePostFm(fs.readFileSync(path.join(postDir, 'fa.mdx'), 'utf-8')) as {
      data: Record<string, unknown>;
      body: string;
    };
    expect(faParsed.data.title).toBe('یادداشت‌های معماری');
    expect(faParsed.data.slug).toBe('یادداشت‌های-معماری');
    expect(faParsed.data.image).toBe('./architecture-notes.png');
    expect(faParsed.data.categories).toEqual(['engineering', 'design']);
    expect(faParsed.data.tags).toEqual(['astro', 'rtl']);
    expect(faParsed.data.publishedAt).toBe('2026-07-10');
    expect(faParsed.body).toContain('متن مقاله فارسی.');
  });
});

describe('scripts/lib/qa-metrics.mjs & scripts/client-bootstrap.mjs', () => {
  it('evaluates CLS, JS bundle budget, script URL filtering, and Axe critical/serious violations', () => {
    expect(DEFAULT_CLS_BUDGET).toBe(0.05);
    expect(DEFAULT_JS_BUDGET_KB).toBe(180);

    expect(isTrackedAppScriptUrl('http://127.0.0.1:4321/_astro/hoisted.js', 'http://127.0.0.1:4321')).toBe(true);
    expect(isTrackedAppScriptUrl('http://127.0.0.1:4321/pagefind/pagefind.js', 'http://127.0.0.1:4321')).toBe(false);
    expect(isTrackedAppScriptUrl('https://cdn.example.com/analytics.js', 'http://127.0.0.1:4321')).toBe(false);

    expect(evaluateClsMetric(0.012)).toEqual({ ok: true, value: 0.012, budget: 0.05 });
    expect(evaluateClsMetric(0.091)).toEqual({ ok: false, value: 0.091, budget: 0.05 });

    expect(evaluateJsBudget(92 * 1024)).toEqual({ ok: true, totalKb: 92, budgetKb: 180 });
    expect(evaluateJsBudget(250 * 1024)).toEqual({ ok: false, totalKb: 250, budgetKb: 180 });

    const cleanSummary = summarizeAxeViolations([{ id: 'region', impact: 'moderate', help: 'Landmarks', nodes: [{}] }]);
    expect(cleanSummary.ok).toBe(true);
    expect(cleanSummary.totalCount).toBe(1);
    expect(cleanSummary.blockingCount).toBe(0);

    const blockingSummary = summarizeAxeViolations([
      { id: 'color-contrast', impact: 'serious', help: 'Insufficient contrast', nodes: [{}, {}] },
    ]);
    expect(blockingSummary.ok).toBe(false);
    expect(blockingSummary.blockingCount).toBe(1);
    expect(blockingSummary.summaryLines[0]).toContain('[serious] color-contrast');

    const lhPass = evaluateLighthouseResult({
      categories: {
        performance: { score: 0.96 },
        accessibility: { score: 1 },
        'best-practices': { score: 1 },
        seo: { score: 1 },
      },
      audits: { 'cumulative-layout-shift': { numericValue: 0.01 } },
    });
    expect(lhPass.ok).toBe(true);
    expect(lhPass.scores).toEqual({
      performance: 96,
      accessibility: 100,
      bestPractices: 100,
      seo: 100,
    });

    const lhFail = evaluateLighthouseResult(
      {
        categories: {
          performance: { score: 0.72 },
          accessibility: { score: 0.91 },
          'best-practices': { score: 0.96 },
          seo: { score: 1 },
        },
        audits: { 'cumulative-layout-shift': { numericValue: 0.12 } },
      },
      DEFAULT_LIGHTHOUSE_THRESHOLDS
    );
    expect(lhFail.ok).toBe(false);
    expect(lhFail.failures.length).toBe(3);

    const bin = resolveChromiumExecutable();
    expect(bin === undefined || typeof bin === 'string').toBe(true);
  });

  it('updates and appends .env keys cleanly while sanitizing newlines', () => {
    const initial = `# Comment\nSITE_URL=https://old.example\nCUSTOM_KEY=keep\n`;
    const next = upsertEnvContent(initial, {
      SITE_URL: 'https://client.example\ninjected',
      PUBLIC_TURNSTILE_SITE_KEY: '0x4AAAAAA',
    });
    expect(next).toContain('# Comment');
    expect(next).toContain('CUSTOM_KEY=keep');
    expect(next).toContain('SITE_URL=https://client.example injected');
    expect(next).toContain('PUBLIC_TURNSTILE_SITE_KEY=0x4AAAAAA');
  });

  it('injects per-locale .woff2 preload links into RTL and LTR built HTML pages', async () => {
    const {
      resolveLocaleFontPreloadFiles,
      injectFontPreloadsIntoDist,
    } = await import('../../../scripts/lib/brand-fonts.mjs');
    const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'font-preload-test-'));
    try {
      fs.mkdirSync(path.join(tmpOut, '_astro'), { recursive: true });
      fs.mkdirSync(path.join(tmpOut, 'fa'), { recursive: true });
      fs.writeFileSync(path.join(tmpOut, '_astro', 'vazirmatn-arabic-wght-normal.abc.woff2'), '');
      fs.writeFileSync(path.join(tmpOut, '_astro', 'vazirmatn-latin-wght-normal.def.woff2'), '');
      fs.writeFileSync(path.join(tmpOut, '_astro', 'manrope-latin-wght-normal.ghi.woff2'), '');

      const presets = {
        typographyPresets: {
          system: { script: 'latin', packages: [] },
          manrope: { script: 'latin', packages: ['@fontsource-variable/manrope'] },
          vazirmatn: { script: 'arabic', packages: ['@fontsource-variable/vazirmatn'] },
        },
      };

      const localeCfg = {
        defaultLocale: 'en',
        locales: ['en', 'fa'],
        metadata: {
          en: { dir: 'ltr', htmlLang: 'en', typography: { bodyPreset: 'system' } },
          fa: { dir: 'rtl', htmlLang: 'fa', typography: { bodyPreset: 'vazirmatn' } },
        },
      };

      const selection = resolveLocaleFontPreloadFiles(
        fs.readdirSync(path.join(tmpOut, '_astro')),
        presets,
        localeCfg
      );
      expect(selection).toEqual({
        en: [],
        fa: ['vazirmatn-arabic-wght-normal.abc.woff2'],
      });

      fs.writeFileSync(
        path.join(tmpOut, 'index.html'),
        '<!doctype html><html lang="en" dir="ltr"><head><link rel="stylesheet" href="/a.css"></head></html>'
      );
      fs.writeFileSync(
        path.join(tmpOut, 'fa', 'index.html'),
        '<!doctype html><html lang="fa" dir="rtl"><head><link rel="stylesheet" href="/a.css"></head></html>'
      );

      const updated = injectFontPreloadsIntoDist(tmpOut, presets, localeCfg);
      expect(updated).toBe(1);
      expect(fs.readFileSync(path.join(tmpOut, 'index.html'), 'utf-8')).not.toContain('rel="preload"');
      expect(fs.readFileSync(path.join(tmpOut, 'fa', 'index.html'), 'utf-8')).toContain(
        '<link rel="preload" as="font" type="font/woff2" href="/_astro/vazirmatn-arabic-wght-normal.abc.woff2" crossorigin>'
      );
    } finally {
      fs.rmSync(tmpOut, { recursive: true, force: true });
    }
  });
});

describe('site-init.mjs LocalBusiness/Geo flags & site-reset.mjs --clean-aistudio', () => {
  let sandboxDir = '';

  beforeEach(() => {
    sandboxDir = fs.mkdtempSync(path.join(os.tmpdir(), 'astro-site-init-cli-'));
    fs.copyFileSync(path.join(process.cwd(), 'package.json'), path.join(sandboxDir, 'package.json'));
    fs.copyFileSync(path.join(process.cwd(), 'app.config.json'), path.join(sandboxDir, 'app.config.json'));
    fs.copyFileSync(path.join(process.cwd(), '.pages.yml'), path.join(sandboxDir, '.pages.yml'));
    fs.mkdirSync(path.join(sandboxDir, 'src', 'libs', 'config'), { recursive: true });
    fs.copyFileSync(
      path.join(process.cwd(), 'src', 'libs', 'config', 'theme-presets.json'),
      path.join(sandboxDir, 'src', 'libs', 'config', 'theme-presets.json')
    );
    fs.cpSync(path.join(process.cwd(), 'client'), path.join(sandboxDir, 'client'), { recursive: true });
    for (const loc of ['en', 'fa']) {
      const msgPath = path.join(sandboxDir, 'client', 'messages', `${loc}.json`);
      if (!fs.existsSync(msgPath)) {
        fs.mkdirSync(path.dirname(msgPath), { recursive: true });
        fs.writeFileSync(msgPath, '{}\n', 'utf-8');
      }
    }
    fs.writeFileSync(
      path.join(sandboxDir, 'client', 'locales.json'),
      JSON.stringify(
        {
          defaultLocale: 'en',
          locales: ['en', 'fa'],
          metadata: {
            en: {
              dir: 'ltr',
              htmlLang: 'en',
              name: 'English',
              calendar: 'gregorian',
              typography: { bodyPreset: 'system', letterSpacing: 'natural', lineHeight: 1.6 },
            },
            fa: {
              dir: 'rtl',
              htmlLang: 'fa',
              name: 'فارسی',
              calendar: 'jalali',
              typography: { bodyPreset: 'vazirmatn', letterSpacing: 'zero', lineHeight: 1.75 },
            },
          },
        },
        null,
        2
      ),
      'utf-8'
    );
    fs.cpSync(path.join(process.cwd(), 'messages'), path.join(sandboxDir, 'messages'), { recursive: true });
    fs.cpSync(path.join(process.cwd(), 'scripts'), path.join(sandboxDir, 'scripts'), { recursive: true });
    const nmSrc = path.join(process.cwd(), 'node_modules');
    const nmDest = path.join(sandboxDir, 'node_modules');
    if (fs.existsSync(nmSrc) && !fs.existsSync(nmDest)) {
      fs.symlinkSync(nmSrc, nmDest, 'dir');
    }
  });

  afterEach(() => {
    fs.rmSync(sandboxDir, { recursive: true, force: true });
  });

  it('persists sparse LocalBusiness & Geo flags in client/config.json and rejects invalid inputs', async () => {
    const { execFileSync } = await import('node:child_process');
    const scriptPath = path.join(sandboxDir, 'scripts', 'site-init.mjs');

    execFileSync(
      process.execPath,
      [
        scriptPath,
        '--name=Tehran Dental',
        '--business-type=MedicalBusiness',
        '--legal-name=Tehran Dental Clinic',
        '--phone=+98-21-55551234',
        '--whatsapp=+989121234567',
        '--business-telegram=tehrandental',
        '--address=Valiasr St, No. 120',
        '--city=Tehran',
        '--country=IR',
        '--working-hours=Sat-Thu 09:00-19:00',
        '--map-url=https://maps.google.com/?q=35.6892,51.3890',
        '--geo=35.6892,51.3890',
        '--skip-assets',
        '--yes',
      ],
      { cwd: sandboxDir, stdio: 'pipe' }
    );

    const saved = JSON.parse(fs.readFileSync(path.join(sandboxDir, 'client', 'config.json'), 'utf-8'));
    expect(saved.business).toEqual({
      type: 'MedicalBusiness',
      legalName: 'Tehran Dental Clinic',
      phone: '+98-21-55551234',
      whatsapp: '+989121234567',
      telegram: 'tehrandental',
      address: 'Valiasr St, No. 120',
      city: 'Tehran',
      country: 'IR',
      workingHours: 'Sat-Thu 09:00-19:00',
      mapEmbedUrl: 'https://maps.google.com/?q=35.6892,51.3890',
      geo: { lat: 35.6892, lng: 51.389 },
    });

    expect(() =>
      execFileSync(
        process.execPath,
        [scriptPath, '--business-type=InvalidType', '--skip-assets', '--yes'],
        { cwd: sandboxDir, stdio: 'pipe' }
      )
    ).toThrow();

    expect(() =>
      execFileSync(
        process.execPath,
        [scriptPath, '--geo=95.0,51.0', '--skip-assets', '--yes'],
        { cwd: sandboxDir, stdio: 'pipe' }
      )
    ).toThrow();

    expect(() =>
      execFileSync(
        process.execPath,
        [scriptPath, '--map-url=javascript:alert(1)', '--skip-assets', '--yes'],
        { cwd: sandboxDir, stdio: 'pipe' }
      )
    ).toThrow();
  }, 20000);

  it('removes dev-only public/assets/aistudio only when --clean-aistudio is passed to site-reset.mjs', async () => {
    const { execFileSync } = await import('node:child_process');
    const aistudioDir = path.join(sandboxDir, 'public', 'assets', 'aistudio');
    fs.mkdirSync(aistudioDir, { recursive: true });
    fs.writeFileSync(path.join(aistudioDir, 'note.md'), '# dev note\n', 'utf-8');

    const resetPath = path.join(sandboxDir, 'scripts', 'site-reset.mjs');
    execFileSync(process.execPath, [resetPath, '--yes'], { cwd: sandboxDir, stdio: 'pipe' });
    expect(fs.existsSync(aistudioDir)).toBe(true);

    execFileSync(process.execPath, [resetPath, '--yes', '--clean-aistudio'], {
      cwd: sandboxDir,
      stdio: 'pipe',
    });
    expect(fs.existsSync(aistudioDir)).toBe(false);
  });

  it('supports --noindex on new:page, new:post, content:status, and validates spec.business in site-apply.mjs', async () => {
    const { execFileSync } = await import('node:child_process');
    const { validateSiteSpec } = await import('../../../scripts/lib/site-apply.mjs');

    expect(
      validateSiteSpec(
        { business: { type: 'InvalidOrg', geo: { lat: 95, lng: 200 }, mapEmbedUrl: 'ftp://bad' } },
        { rootDir: sandboxDir }
      ).length
    ).toBe(3);

    expect(
      validateSiteSpec(
        {
          business: {
            type: 'LocalBusiness',
            geo: { lat: 35.6892, lng: 51.389 },
            mapEmbedUrl: 'https://maps.google.com/?q=35.6892,51.3890',
          },
          pages: { promo: { title: 'Promo', noindex: true } },
        },
        { rootDir: sandboxDir }
      )
    ).toEqual([]);

    fs.mkdirSync(path.join(sandboxDir, 'src', 'content', 'pages'), { recursive: true });
    fs.mkdirSync(path.join(sandboxDir, 'src', 'content', 'blog'), { recursive: true });

    execFileSync(
      process.execPath,
      [
        path.join(sandboxDir, 'scripts', 'new-page.mjs'),
        'vip-offer',
        '--title=VIP Offer',
        '--slug:fa=پیشنهاد-ویژه',
        '--noindex',
        '--skip-nav',
      ],
      { cwd: sandboxDir, stdio: 'pipe' }
    );
    const pageEn = fs.readFileSync(
      path.join(sandboxDir, 'src', 'content', 'pages', 'vip-offer', 'en.mdx'),
      'utf-8'
    );
    expect(pageEn).toContain('noindex: true');

    execFileSync(
      process.execPath,
      [
        path.join(sandboxDir, 'scripts', 'new-page.mjs'),
        'vip-offer',
        '--update',
        '--no-noindex',
        '--skip-nav',
      ],
      { cwd: sandboxDir, stdio: 'pipe' }
    );
    expect(
      fs.readFileSync(
        path.join(sandboxDir, 'src', 'content', 'pages', 'vip-offer', 'en.mdx'),
        'utf-8'
      )
    ).not.toContain('noindex:');

    execFileSync(
      process.execPath,
      [
        path.join(sandboxDir, 'scripts', 'new-post.mjs'),
        'internal-release',
        '--title=Internal Release',
        '--slug:fa=انتشار-داخلی',
        '--noindex',
      ],
      { cwd: sandboxDir, stdio: 'pipe' }
    );

    const statusOut = execFileSync(
      process.execPath,
      [path.join(sandboxDir, 'scripts', 'content-status.mjs'), '--json'],
      { cwd: sandboxDir, encoding: 'utf-8' }
    );
    const statusJson = JSON.parse(statusOut);
    const postEntry = statusJson.entries.find(
      (e: { type: string; group: string }) => e.type === 'blog' && e.group === 'internal-release'
    );
    expect(postEntry?.locales?.en?.noindex).toBe(true);

    const statusText = execFileSync(
      process.execPath,
      [path.join(sandboxDir, 'scripts', 'content-status.mjs')],
      { cwd: sandboxDir, encoding: 'utf-8' }
    );
    expect(statusText).toContain('noindex');
  }, 20000);

  it('generates HANDOFF-REPORT.md, catches STAGING_NOINDEX & missing custom OG fonts in doctor.mjs, and validates new spec fields in site-apply.mjs', async () => {
    const { execFileSync } = await import('node:child_process');
    const { validateSiteSpec } = await import('../../../scripts/lib/site-apply.mjs');
    const { buildHandoffReport } = await import('../../../scripts/handoff-report.mjs');

    fs.mkdirSync(path.join(sandboxDir, 'src', 'assets', 'fonts'), { recursive: true });
    fs.writeFileSync(path.join(sandboxDir, 'src', 'assets', 'fonts', 'brand.ttf'), 'dummy');
    fs.mkdirSync(path.join(sandboxDir, 'src', 'content', 'pages', 'home'), { recursive: true });
    fs.writeFileSync(
      path.join(sandboxDir, 'src', 'content', 'pages', 'home', 'en.mdx'),
      '---\ntitle: "Home"\nslug: "home"\ndescription: "Main landing"\ndraft: false\nnoindex: true\n---\n\nHi.\n'
    );
    fs.mkdirSync(path.join(sandboxDir, 'docs', 'deploy'), { recursive: true });
    fs.writeFileSync(path.join(sandboxDir, 'docs', 'deploy', 'telegram-worker.js'), '// worker\n');

    expect(
      validateSiteSpec(
        {
          site: { robotsPolicy: 'allow-all' },
          brand: { ogFontPath: '../../etc/passwd' },
          locale: {
            typography: {
              fa: { bodyPreset: 'vazirmatn', ogFontPath: 'src/assets/fonts/missing.ttf' },
            },
          },
        },
        { rootDir: sandboxDir }
      ).length
    ).toBe(3);

    expect(
      validateSiteSpec(
        {
          site: { robotsPolicy: 'staging-noindex' },
          brand: { ogFontPath: 'src/assets/fonts/brand.ttf' },
        },
        { rootDir: sandboxDir }
      )
    ).toEqual([]);

    const report = buildHandoffReport(sandboxDir, {
      env: { SITE_URL: 'https://client.example', STAGING_NOINDEX: 'true' },
    });
    expect(report.summary.siteUrl).toBe('https://client.example');
    expect(report.summary.stagingNoindex).toBe(true);
    expect(report.summary.noindexCount).toBe(1);
    expect(typeof report.summary.newsletterMode).toBe('string');
    expect(report.summary.recommendedCsp).toContain("default-src 'self'");
    expect(report.summary.blockers.some((b: string) => b.includes('Staging'))).toBe(true);
    expect(report.markdown).toContain('# Client Handoff Report');
    expect(report.markdown).toContain('https://client.example');
    expect(report.markdown).toContain('telegram-worker.js');
    expect(report.markdown).toContain('Suggested CSP for `public/_headers`');

    // Doctor reports blocking error in --handoff when STAGING_NOINDEX=true or locale typography.ogFontPath is missing
    const localesCfgPath = path.join(sandboxDir, 'client', 'locales.json');
    const localesCfg = JSON.parse(fs.readFileSync(localesCfgPath, 'utf-8'));
    localesCfg.metadata.fa.typography = {
      ...(localesCfg.metadata.fa.typography || { bodyPreset: 'vazirmatn' }),
      ogFontPath: 'src/assets/fonts/nonexistent.woff2',
    };
    fs.writeFileSync(localesCfgPath, JSON.stringify(localesCfg, null, 2));

    let handoffDoctor: { ok?: boolean; findings?: Array<{ level: string; title: string }> } = {};
    try {
      execFileSync(process.execPath, [path.join(sandboxDir, 'scripts', 'doctor.mjs'), '--handoff', '--json'], {
        cwd: sandboxDir,
        encoding: 'utf-8',
        env: { ...process.env, STAGING_NOINDEX: 'true', SITE_URL: 'https://client.example' },
      });
    } catch (err: any) {
      handoffDoctor = JSON.parse(err.stdout || '{}');
    }
    expect(handoffDoctor.ok).toBe(false);
    expect(
      handoffDoctor.findings?.some((f) => f.level === 'error' && f.title.includes('Staging noindex'))
    ).toBe(true);
    expect(
      handoffDoctor.findings?.some((f) => f.level === 'error' && f.title.includes('ogFontPath'))
    ).toBe(true);
  }, 20000);

  it('extracts placeholders from strings and Inlang variant arrays, uses locale-specific content:new slugs, and preserves page sections/custom fields in add-language', async () => {
    const { execFileSync } = await import('node:child_process');

    expect(extractMessagePlaceholders('Hello {name}, {count, number}')).toEqual(['count', 'name']);
    expect(
      extractMessagePlaceholders([
        {
          declarations: ['input count', 'local countPlural = count: plural'],
          selectors: ['countPlural'],
          match: {
            'countPlural=one': '{count} {unit}',
            'countPlural=*': '{count} {unit}s',
          },
        },
      ])
    ).toEqual(['count', 'unit']);

    // Configure schema-driven gallery collection in sandbox config
    const cfgPath = path.join(sandboxDir, 'client', 'config.json');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    cfg.content = {
      types: {
        gallery: {
          enabled: true,
          base: 'gallery',
          schemaDriven: true,
          fields: [
            { name: 'medium', type: 'enum', options: ['oil', 'digital'], required: true },
            { name: 'featured', type: 'boolean', required: true },
          ],
        },
      },
    };
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));

    // content-new creates <group>-<locale> fallback slug for non-default locales + default custom fields
    execFileSync(
      process.execPath,
      [path.join(sandboxDir, 'scripts', 'content-new.mjs'), 'gallery', 'sunset', '--title=Sunset', '--no-image'],
      { cwd: sandboxDir, stdio: 'pipe' }
    );
    const galleryEn = parsePageFm(
      fs.readFileSync(path.join(sandboxDir, 'src', 'content', 'gallery', 'sunset', 'en.mdx'), 'utf-8')
    ) as { data: Record<string, any> };
    const galleryFa = parsePageFm(
      fs.readFileSync(path.join(sandboxDir, 'src', 'content', 'gallery', 'sunset', 'fa.mdx'), 'utf-8')
    ) as { data: Record<string, any> };
    expect(galleryEn.data.slug).toBe('sunset');
    expect(galleryFa.data.slug).toBe('sunset-fa');
    expect(galleryEn.data.medium).toBe('oil');
    expect(galleryEn.data.featured).toBe(false);

    // Prepare page with sections and project with project fields, then run add-language --with-content
    const pageDir = path.join(sandboxDir, 'src', 'content', 'pages', 'landing');
    fs.mkdirSync(pageDir, { recursive: true });
    fs.writeFileSync(
      path.join(pageDir, 'en.mdx'),
      stringifyPageFm(
        {
          title: 'Landing',
          slug: 'landing',
          template: 'landing',
          sections: [{ block: 'CtaBanner', props: { title: 'Hello' } }],
          draft: false,
        },
        '\nBody.\n'
      )
    );
    const projectDir = path.join(sandboxDir, 'src', 'content', 'projects', 'atlas');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(
      path.join(projectDir, 'en.mdx'),
      stringifyPageFm(
        {
          title: 'Atlas',
          slug: 'atlas',
          client: 'Acme',
          year: 2026,
          stack: ['Astro'],
          draft: false,
        },
        '\nProject.\n'
      )
    );

    execFileSync(
      process.execPath,
      [path.join(sandboxDir, 'scripts', 'add-language.mjs'), 'de', '--from=en', '--with-content'],
      { cwd: sandboxDir, stdio: 'pipe' }
    );

    const landingDe = parsePageFm(fs.readFileSync(path.join(pageDir, 'de.mdx'), 'utf-8')) as {
      data: Record<string, any>;
    };
    const projectDe = parsePageFm(fs.readFileSync(path.join(projectDir, 'de.mdx'), 'utf-8')) as {
      data: Record<string, any>;
    };
    const galleryDe = parsePageFm(
      fs.readFileSync(path.join(sandboxDir, 'src', 'content', 'gallery', 'sunset', 'de.mdx'), 'utf-8')
    ) as { data: Record<string, any> };

    expect(landingDe.data.sections).toEqual([{ block: 'CtaBanner', props: { title: 'Hello' } }]);
    expect(landingDe.data.template).toBe('landing');
    expect(projectDe.data.client).toBe('Acme');
    expect(projectDe.data.year).toBe(2026);
    expect(projectDe.data.stack).toEqual(['Astro']);
    expect(galleryDe.data.medium).toBe('oil');
    expect(galleryDe.data.featured).toBe(false);

    const syncedPagesYml = fs.readFileSync(path.join(sandboxDir, '.pages.yml'), 'utf-8');
    expect(syncedPagesYml).toContain('label: German (de)');
  }, 20000);

  it('validates top-banner-runtime.mjs sync/dismiss SSOT and site-reset.mjs hook resets', async () => {
    const {
      syncTopBannersPrepaint,
      TOP_BANNER_PREPAINT_INLINE_SCRIPT,
    } = await import('../../../scripts/lib/top-banner-runtime.mjs');

    expect(TOP_BANNER_PREPAINT_INLINE_SCRIPT).toContain('data-site-top-banner');

    const makeFakeBanner = (attrs: Record<string, string>) => ({
      hidden: false,
      getAttribute: (key: string) => (key in attrs ? attrs[key] : null),
    });

    const expired = makeFakeBanner({
      'data-starts-at': '2025-01-01',
      'data-ends-at': '2025-02-01',
      'data-dismissible': 'false',
    });
    const future = makeFakeBanner({
      'data-starts-at': '2027-01-01',
      'data-dismissible': 'true',
    });
    const active = makeFakeBanner({
      'data-starts-at': '2026-06-01',
      'data-ends-at': '2026-06-30',
      'data-dismissible': 'false',
    });

    const mockRoot = {
      querySelectorAll: () => [expired, future, active],
    } as unknown as ParentNode;

    syncTopBannersPrepaint(mockRoot, Date.parse('2026-06-15T12:00:00Z'));
    expect(expired.hidden).toBe(true);
    expect(future.hidden).toBe(true);
    expect(active.hidden).toBe(false);

    // Verify site-reset.mjs restores clean client hooks after modification,
    // preserves hooks/styles under --keep-client-code, and cleans navigation on --clean-starter unless --keep-nav is passed
    const { execFileSync } = await import('node:child_process');
    fs.cpSync(path.join(process.cwd(), 'starter-kit'), path.join(sandboxDir, 'starter-kit'), { recursive: true });
    fs.cpSync(path.join(process.cwd(), 'src', 'content', 'pages', 'home'), path.join(sandboxDir, 'src', 'content', 'pages', 'home'), { recursive: true });
    const customHook = path.join(sandboxDir, 'client', 'LayoutHooks.astro');
    const customStyles = path.join(sandboxDir, 'client', 'styles.css');
    const customNav = path.join(sandboxDir, 'client', 'navigation.ts');

    fs.writeFileSync(customHook, '---\n---\n<div>Keep hook</div>\n', 'utf-8');
    fs.writeFileSync(customStyles, '/* Keep CSS */\n', 'utf-8');
    fs.writeFileSync(customNav, '// Custom nav marker\nexport const CLIENT_PAGE_ITEMS = [];\nexport function getClientPrimaryExtras() { return []; }\nexport function getClientFooterColumns() { return []; }\nexport function getClientLegalNavigation() { return []; }\n', 'utf-8');

    execFileSync(
      process.execPath,
      [path.join(sandboxDir, 'scripts', 'site-reset.mjs'), '--yes', '--clean-starter', '--keep-nav', '--keep-client-code'],
      { cwd: sandboxDir, stdio: 'pipe' }
    );
    expect(fs.readFileSync(customHook, 'utf-8')).toContain('Keep hook');
    expect(fs.readFileSync(customStyles, 'utf-8')).toContain('Keep CSS');
    expect(fs.readFileSync(customNav, 'utf-8')).toContain('Custom nav marker');

    execFileSync(
      process.execPath,
      [path.join(sandboxDir, 'scripts', 'site-reset.mjs'), '--yes', '--clean-starter'],
      { cwd: sandboxDir, stdio: 'pipe' }
    );
    expect(fs.readFileSync(customHook, 'utf-8')).not.toContain('Keep hook');
    expect(fs.readFileSync(customNav, 'utf-8')).not.toContain('Custom nav marker');
  }, 25000);

  it('inspects commercial font @font-face setup, flags missing assets in doctor.mjs, and enforces extended site-apply.mjs bounds', async () => {
    const { execFileSync } = await import('node:child_process');
    const { inspectCommercialFontSetup } = await import('../../../scripts/lib/brand-fonts.mjs');
    const { validateSiteSpec } = await import('../../../scripts/lib/site-apply.mjs');

    // 1. Open-source built-in presets pass without local @font-face checks
    expect(inspectCommercialFontSetup(sandboxDir, 'vazirmatn')).toEqual({
      isCommercial: false,
      preset: 'vazirmatn',
      label: '',
      hasFontFace: true,
      missingFiles: [],
      ok: true,
    });

    // 2. Default commented scaffolding in client/styles.css warns when commercial preset is selected
    const commentedCheck = inspectCommercialFontSetup(sandboxDir, 'iransans');
    expect(commentedCheck.isCommercial).toBe(true);
    expect(commentedCheck.hasFontFace).toBe(false);
    expect(commentedCheck.ok).toBe(false);

    // 3. Uncommented @font-face without font file detects missing local asset path
    const stylesPath = path.join(sandboxDir, 'client', 'styles.css');
    fs.writeFileSync(
      stylesPath,
      `@font-face {\n  font-family: 'IRANSansX';\n  src: url('/fonts/IRANSansXVF.woff2') format('woff2');\n  font-display: swap;\n}\n`,
      'utf-8'
    );
    const missingAssetCheck = inspectCommercialFontSetup(sandboxDir, 'iransans');
    expect(missingAssetCheck.hasFontFace).toBe(true);
    expect(missingAssetCheck.missingFiles).toEqual(['/fonts/IRANSansXVF.woff2']);
    expect(missingAssetCheck.ok).toBe(false);

    // doctor.mjs --json flags the missing local commercial font file as an error via client/locales.json
    const locCfgPath = path.join(sandboxDir, 'client', 'locales.json');
    const locCfg = JSON.parse(fs.readFileSync(locCfgPath, 'utf-8'));
    locCfg.metadata.fa.typography = {
      ...(locCfg.metadata.fa.typography || {}),
      bodyPreset: 'iransans',
    };
    fs.writeFileSync(locCfgPath, JSON.stringify(locCfg, null, 2));

    let doctorRes: { ok?: boolean; findings?: Array<{ level: string; title: string }> } = {};
    try {
      execFileSync(process.execPath, [path.join(sandboxDir, 'scripts', 'doctor.mjs'), '--json'], {
        cwd: sandboxDir,
        encoding: 'utf-8',
      });
    } catch (err: any) {
      doctorRes = JSON.parse(err.stdout || '{}');
    }
    expect(doctorRes.ok).toBe(false);
    expect(
      doctorRes.findings?.some((f) => f.level === 'error' && f.title.includes('IRANSansX'))
    ).toBe(true);

    // 4. Placing the referenced .woff2 file inside public/fonts/ passes both inspector and doctor
    fs.mkdirSync(path.join(sandboxDir, 'public', 'fonts'), { recursive: true });
    fs.writeFileSync(path.join(sandboxDir, 'public', 'fonts', 'IRANSansXVF.woff2'), 'dummy-woff2');
    const okCheck = inspectCommercialFontSetup(sandboxDir, 'iransans');
    expect(okCheck.ok).toBe(true);
    expect(okCheck.missingFiles).toEqual([]);

    // 5. validateSiteSpec enforces bounds on cookies, api, navbar, motion, topBanner, and quickContact
    const invalidErrors = validateSiteSpec(
      {
        cookies: { expirationDays: 999, consentVersion: 0 },
        api: { provider: 'unknown', timeoutMs: 200 },
        ui: {
          navbar: { initialTopOffset: -5 },
          motion: { revealDurationMs: 50, smoothScrollLerp: 1.5 },
          topBanner: {
            heightPx: 10,
            dismissMode: 'never',
            startsAt: '2026-05-10',
            endsAt: '2026-05-01',
            items: [{ id: 'bad', ctaHref: 'javascript:alert(1)' }],
          },
          quickContact: { channels: ['phone', 'icq'] },
        },
      },
      { rootDir: sandboxDir }
    );
    expect(invalidErrors.length).toBeGreaterThanOrEqual(8);
    expect(invalidErrors.some((e: string) => e.includes('cookies.expirationDays'))).toBe(true);
    expect(invalidErrors.some((e: string) => e.includes('api.timeoutMs'))).toBe(true);
    expect(invalidErrors.some((e: string) => e.includes('ui.motion.revealDurationMs'))).toBe(true);
    expect(invalidErrors.some((e: string) => e.includes('ui.topBanner.heightPx'))).toBe(true);
    expect(invalidErrors.some((e: string) => e.includes('ui.quickContact.channels'))).toBe(true);
  }, 20000);

  it('backs up client hooks/config in site-reset.mjs --backup and enforces strict asset/email/demo checks + CI output in doctor.mjs', async () => {
    const { execFileSync } = await import('node:child_process');

    // 1. site-reset.mjs --yes --backup saves client files before resetting
    const customHook = path.join(sandboxDir, 'client', 'LayoutHooks.astro');
    const customStyles = path.join(sandboxDir, 'client', 'styles.css');
    fs.writeFileSync(customHook, '---\n---\n<!-- agency-custom-hook -->\n', 'utf-8');
    fs.writeFileSync(customStyles, '/* agency-custom-css */\n', 'utf-8');

    execFileSync(process.execPath, [path.join(sandboxDir, 'scripts', 'site-reset.mjs'), '--yes', '--backup'], {
      cwd: sandboxDir,
      stdio: 'pipe',
    });

    const backupRoot = path.join(sandboxDir, '.backup');
    expect(fs.existsSync(backupRoot)).toBe(true);
    const dirs = fs.readdirSync(backupRoot);
    expect(dirs.length).toBeGreaterThanOrEqual(1);
    const latestBackup = path.join(backupRoot, dirs.sort().at(-1)!);
    expect(fs.readFileSync(path.join(latestBackup, 'client', 'LayoutHooks.astro'), 'utf-8')).toContain(
      'agency-custom-hook'
    );
    expect(fs.readFileSync(path.join(latestBackup, 'client', 'styles.css'), 'utf-8')).toContain(
      'agency-custom-css'
    );
    expect(fs.existsSync(path.join(latestBackup, 'backup-manifest.json'))).toBe(true);
    expect(fs.readFileSync(customHook, 'utf-8')).not.toContain('agency-custom-hook');

    // 2. doctor.mjs --strict flags starter favicon/og-default.png, empty contactEmail, demo forms, and test endpoints
    fs.mkdirSync(path.join(sandboxDir, 'public'), { recursive: true });
    fs.mkdirSync(path.join(sandboxDir, 'src', 'assets'), { recursive: true });
    fs.copyFileSync(
      path.join(process.cwd(), 'public', 'favicon.svg'),
      path.join(sandboxDir, 'public', 'favicon.svg')
    );
    fs.copyFileSync(
      path.join(process.cwd(), 'src', 'assets', 'og-default.png'),
      path.join(sandboxDir, 'src', 'assets', 'og-default.png')
    );

    const demoPageDir = path.join(sandboxDir, 'src', 'content', 'pages', 'sandbox-form');
    fs.mkdirSync(demoPageDir, { recursive: true });
    fs.writeFileSync(
      path.join(demoPageDir, 'en.mdx'),
      `---\ntitle: Sandbox Form\nslug: sandbox-form\ndraft: false\n---\n\n<AuthFormCard preview mode="login" />\n`,
      'utf-8'
    );

    const cfgPath = path.join(sandboxDir, 'client', 'config.json');
    fs.writeFileSync(
      cfgPath,
      JSON.stringify({ api: { baseUrl: 'https://httpbin.org/post' } }, null, 2),
      'utf-8'
    );

    let strictJson: {
      ok?: boolean;
      strict?: boolean;
      findings?: Array<{ level: string; title: string }>;
    } = {};
    try {
      execFileSync(process.execPath, [path.join(sandboxDir, 'scripts', 'doctor.mjs'), '--strict', '--json'], {
        cwd: sandboxDir,
        encoding: 'utf-8',
      });
    } catch (err: any) {
      strictJson = JSON.parse(err.stdout || '{}');
    }

    expect(strictJson.ok).toBe(false);
    expect(strictJson.strict).toBe(true);
    const errorTitles = (strictJson.findings || [])
      .filter((f) => f.level === 'error')
      .map((f) => f.title);
    expect(errorTitles.some((t) => t.includes('favicon.svg'))).toBe(true);
    expect(errorTitles.some((t) => t.includes('og-default.png'))).toBe(true);
    expect(errorTitles.some((t) => t.includes('site.contactEmail'))).toBe(true);
    expect(errorTitles.some((t) => t.includes('httpbin.org'))).toBe(true);
    expect(errorTitles.some((t) => t.includes('demo/test form'))).toBe(true);

    // 3. --ci emits GitHub workflow annotations (::error title=client:doctor::...)
    let ciStdout = '';
    try {
      execFileSync(process.execPath, [path.join(sandboxDir, 'scripts', 'doctor.mjs'), '--strict', '--ci'], {
        cwd: sandboxDir,
        encoding: 'utf-8',
      });
    } catch (err: any) {
      ciStdout = err.stdout || '';
    }
    expect(ciStdout).toContain('::error title=client:doctor::');
  }, 20000);

  it('adds page to client/config.json navigation with new-page --add-to-nav and prunes it on remove-page --force', async () => {
    const { execFileSync } = await import('node:child_process');

    const cfgPath = path.join(sandboxDir, 'client', 'config.json');
    fs.writeFileSync(
      cfgPath,
      JSON.stringify(
        {
          ui: {
            navigation: {
              menus: [
                {
                  id: 'main-nav',
                  displayMode: 'dropdown',
                  items: [{ group: 'home' }],
                },
              ],
              slots: { header: 'main-nav' },
            },
          },
        },
        null,
        2
      ),
      'utf-8'
    );

    // Rejects invalid combination --add-to-nav + --skip-nav
    expect(() =>
      execFileSync(
        process.execPath,
        [path.join(sandboxDir, 'scripts', 'new-page.mjs'), 'offers', '--title=Offers', '--add-to-nav', '--skip-nav'],
        { cwd: sandboxDir, stdio: 'pipe' }
      )
    ).toThrow();

    // Scaffolds page and registers it in client/config.json ui.navigation.pages + active header menu
    execFileSync(
      process.execPath,
      [
        path.join(sandboxDir, 'scripts', 'new-page.mjs'),
        'offers',
        '--title=Offers',
        '--slug:fa=پیشنهادها',
        '--add-to-nav',
        '--nav-icon=star',
        '--publish',
      ],
      { cwd: sandboxDir, stdio: 'pipe' }
    );

    const cfgAfterAdd = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    expect(cfgAfterAdd.ui.navigation.pages).toContainEqual({ group: 'offers', icon: 'star' });
    const mainMenuAfterAdd = cfgAfterAdd.ui.navigation.menus.find((m: { id: string }) => m.id === 'main-nav');
    expect(mainMenuAfterAdd.items.some((i: { group?: string }) => i.group === 'offers')).toBe(true);

    // Full page removal prunes { group: 'offers' } from client/config.json and nav_offers from client/messages
    execFileSync(
      process.execPath,
      [path.join(sandboxDir, 'scripts', 'remove-page.mjs'), 'offers', '--force'],
      { cwd: sandboxDir, stdio: 'pipe' }
    );

    const cfgAfterRemove = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    expect((cfgAfterRemove.ui?.navigation?.pages || []).some((p: { group?: string }) => p.group === 'offers')).toBe(false);
    const mainMenuAfterRemove = cfgAfterRemove.ui.navigation.menus.find((m: { id: string }) => m.id === 'main-nav');
    expect(mainMenuAfterRemove.items.some((i: { group?: string }) => i.group === 'offers')).toBe(false);
    const enClientMsgs = JSON.parse(fs.readFileSync(path.join(sandboxDir, 'client', 'messages', 'en.json'), 'utf-8'));
    expect(enClientMsgs.nav_offers).toBeUndefined();
  }, 45000);

  it('warns on active client/cms.json overrides in site-init.mjs and resets them with --clear-cms', () => {
    const cmsPath = path.join(sandboxDir, 'client', 'cms.json');
    fs.writeFileSync(
      cmsPath,
      JSON.stringify({ site: { contactEmail: 'cms-shadow@example.com' } }, null, 2),
      'utf-8'
    );

    const warnRes = spawnSync(
      process.execPath,
      [
        path.join(sandboxDir, 'scripts', 'site-init.mjs'),
        '--name=Init Warn Brand',
        '--short-name=InitWarn',
        '--desc=Clean description',
        '--email=dev@example.com',
        '--preset=indigo',
        '--font=system',
        '--locale-font=fa:vazirmatn',
        '--og-mode=branded',
        '--blog=true',
        '--skip-assets',
        '--yes',
      ],
      { cwd: sandboxDir, encoding: 'utf-8' }
    );
    expect(warnRes.status).toBe(0);
    expect(warnRes.stderr).toContain('client/cms.json');
    expect(warnRes.stderr).toContain('--clear-cms');
    expect(JSON.parse(fs.readFileSync(cmsPath, 'utf-8')).site.contactEmail).toBe('cms-shadow@example.com');

    const clearedOut = execFileSync(
      process.execPath,
      [
        path.join(sandboxDir, 'scripts', 'site-init.mjs'),
        '--name=Init Clear Brand',
        '--short-name=InitClear',
        '--desc=Clean description',
        '--email=dev@example.com',
        '--preset=indigo',
        '--font=system',
        '--locale-font=fa:vazirmatn',
        '--og-mode=branded',
        '--blog=true',
        '--skip-assets',
        '--clear-cms',
        '--yes',
      ],
      { cwd: sandboxDir, encoding: 'utf-8' }
    );
    expect(clearedOut).toContain('Cleared');
    expect(JSON.parse(fs.readFileSync(cmsPath, 'utf-8'))).toEqual({});
  }, 20000);

  it('supports --flush-top / --no-flush-top and --template / --no-template flags in new-page.mjs', () => {
    execFileSync(
      process.execPath,
      [
        path.join(sandboxDir, 'scripts', 'new-page.mjs'),
        'campaign',
        '--title=Campaign',
        '--hero=none',
        '--container=canvas',
        '--flush-top',
        '--template=home',
        '--skip-nav',
        '--image=none',
      ],
      { cwd: sandboxDir, stdio: 'pipe' }
    );

    const createdEn = parsePageFm(
      fs.readFileSync(path.join(sandboxDir, 'src', 'content', 'pages', 'campaign', 'en.mdx'), 'utf-8')
    ) as { data: Record<string, unknown> };
    expect(createdEn.data.hero).toBe('none');
    expect(createdEn.data.container).toBe('canvas');
    expect(createdEn.data.flushTop).toBe(true);
    expect(createdEn.data.template).toBe('home');

    execFileSync(
      process.execPath,
      [
        path.join(sandboxDir, 'scripts', 'new-page.mjs'),
        'campaign',
        '--update',
        '--no-flush-top',
        '--no-template',
        '--skip-nav',
      ],
      { cwd: sandboxDir, stdio: 'pipe' }
    );

    const updatedEn = parsePageFm(
      fs.readFileSync(path.join(sandboxDir, 'src', 'content', 'pages', 'campaign', 'en.mdx'), 'utf-8')
    ) as { data: Record<string, unknown> };
    expect(updatedEn.data.flushTop).toBeUndefined();
    expect(updatedEn.data.template).toBeUndefined();
  }, 20000);

  it('supports --no-banner-mobile / --banner-mobile=false flags in site-init.mjs and site-apply.mjs', () => {
    execFileSync(
      process.execPath,
      [
        path.join(sandboxDir, 'scripts', 'site-init.mjs'),
        '--name=Mobile Banner Brand',
        '--short-name=MobBanner',
        '--desc=Clean mobile banner test',
        '--email=dev@example.com',
        '--preset=indigo',
        '--font=system',
        '--locale-font=fa:vazirmatn',
        '--og-mode=branded',
        '--top-banner=true',
        '--no-banner-mobile',
        '--skip-assets',
        '--yes',
      ],
      { cwd: sandboxDir, stdio: 'pipe' }
    );

    const clientAfterInit = JSON.parse(
      fs.readFileSync(path.join(sandboxDir, 'client', 'config.json'), 'utf-8')
    );
    expect(clientAfterInit.ui?.topBanner?.enabled).toBe(true);
    expect(clientAfterInit.ui?.topBanner?.showMobile).toBe(false);

    const specPath = path.join(sandboxDir, 'banner-spec.json');
    fs.writeFileSync(
      specPath,
      JSON.stringify({
        site: { name: 'Apply Mobile Banner' },
        ui: { topBanner: { enabled: true, showDesktop: true, showMobile: true } },
      }),
      'utf-8'
    );
    execFileSync(
      process.execPath,
      [
        path.join(sandboxDir, 'scripts', 'site-apply.mjs'),
        `--spec=${specPath}`,
        '--banner-mobile=false',
        '--skip-assets',
      ],
      { cwd: sandboxDir, stdio: 'pipe' }
    );
    const clientAfterApply = JSON.parse(
      fs.readFileSync(path.join(sandboxDir, 'client', 'config.json'), 'utf-8')
    );
    expect(clientAfterApply.ui?.topBanner?.enabled).toBe(true);
    expect(clientAfterApply.ui?.topBanner?.showMobile).toBe(false);
  }, 20000);

  it('groups missing downloadable document links in doctor.mjs & link-check.mjs and isolates public/assets/aistudio/', async () => {
    const {
      findMissingPublicDownloads,
      partitionBrokenLinks,
      formatGroupedMissingDownloads,
    } = await import('../../../scripts/lib/download-links.mjs');

    // Pure helper grouping test
    const partitioned = partitionBrokenLinks([
      { page: '/about/', link: '/docs/brochure.pdf', target: '/docs/brochure.pdf' },
      { page: '/pricing/', link: '/docs/brochure.pdf?v=2', target: '/docs/brochure.pdf' },
      { page: '/about/', link: '/missing-page/', target: '/missing-page/' },
    ]);
    expect(partitioned.otherBroken).toHaveLength(1);
    expect(partitioned.missingDownloads).toHaveLength(1);
    expect(partitioned.missingDownloads[0]).toMatchObject({
      target: '/docs/brochure.pdf',
      expectedPath: 'public/docs/brochure.pdf',
      pages: ['/about/', '/pricing/'],
    });
    expect(formatGroupedMissingDownloads(partitioned.missingDownloads)[0]).toContain(
      'public/docs/brochure.pdf'
    );

    // Scratch folder public/assets/aistudio/ is isolated (ok, not warn)
    const aistudioDir = path.join(sandboxDir, 'public', 'assets', 'aistudio');
    fs.mkdirSync(aistudioDir, { recursive: true });
    fs.writeFileSync(path.join(aistudioDir, 'notes.md'), '# dev scratch\n', 'utf-8');

    // Minimal valid home page + another page referencing the same missing PDF
    const homeDir = path.join(sandboxDir, 'src', 'content', 'pages', 'home');
    const docsPageDir = path.join(sandboxDir, 'src', 'content', 'pages', 'guide');
    fs.mkdirSync(homeDir, { recursive: true });
    fs.mkdirSync(docsPageDir, { recursive: true });
    fs.writeFileSync(
      path.join(homeDir, 'en.mdx'),
      '---\ntitle: "Home"\nslug: "home"\ndescription: "Main"\ndraft: false\n---\n\n[Download PDF](/docs/missing-brochure.pdf)\n'
    );
    fs.writeFileSync(
      path.join(docsPageDir, 'en.mdx'),
      '---\ntitle: "Guide"\nslug: "guide"\ndescription: "Guide"\ndraft: false\n---\n\n[Brochure](/docs/missing-brochure.pdf)\n'
    );

    const missing = findMissingPublicDownloads(sandboxDir);
    expect(missing).toHaveLength(1);
    expect(missing[0].expectedPath).toBe('public/docs/missing-brochure.pdf');
    expect(missing[0].sources).toEqual(['pages/guide/en', 'pages/home/en']);

    const docRes = spawnSync(
      process.execPath,
      [path.join(sandboxDir, 'scripts', 'doctor.mjs'), '--json'],
      { cwd: sandboxDir, encoding: 'utf-8' }
    );
    expect(docRes.status).toBe(1);
    const docReport = JSON.parse(docRes.stdout);
    const pdfFindings = docReport.findings.filter(
      (f: { level: string; title: string }) =>
        f.level === 'error' && f.title.includes('missing downloadable file(s)')
    );
    expect(pdfFindings).toHaveLength(1);
    expect(pdfFindings[0].title).toContain('public/docs/missing-brochure.pdf');
    expect(
      docReport.findings.some(
        (f: { level: string; title: string }) =>
          f.title.includes('public/assets/aistudio') && f.level === 'ok'
      )
    ).toBe(true);
    expect(
      docReport.findings.some(
        (f: { level: string; title: string }) =>
          f.title.includes('public/assets/aistudio') && f.level === 'warn'
      )
    ).toBe(false);

    // link-check.mjs groups multiple pages linking the same missing PDF
    const fakeDist = path.join(sandboxDir, 'fake-dist');
    fs.mkdirSync(path.join(fakeDist, 'about'), { recursive: true });
    fs.writeFileSync(
      path.join(fakeDist, 'index.html'),
      '<a href="/docs/missing-brochure.pdf">PDF 1</a>'
    );
    fs.writeFileSync(
      path.join(fakeDist, 'about', 'index.html'),
      '<a href="/docs/missing-brochure.pdf">PDF 2</a>'
    );
    const lcRes = spawnSync(
      process.execPath,
      [path.join(sandboxDir, 'scripts', 'link-check.mjs'), '--dir=fake-dist'],
      { cwd: sandboxDir, encoding: 'utf-8' }
    );
    expect(lcRes.status).toBe(1);
    expect(lcRes.stderr).toContain('1 missing downloadable file(s) expected in public/:');
    expect(lcRes.stderr).toContain('public/docs/missing-brochure.pdf');
    expect(lcRes.stderr).toContain('/, /about/');
  }, 20000);

  it('exits non-fatally in qa-browser.mjs when Chromium is missing unless --strict is passed', () => {
    const fakeDist = path.join(sandboxDir, 'dist');
    fs.mkdirSync(fakeDist, { recursive: true });
    fs.writeFileSync(path.join(fakeDist, 'index.html'), '<!doctype html><html><body>ok</body></html>');

    const nonFatal = spawnSync(
      process.execPath,
      [path.join(sandboxDir, 'scripts', 'qa-browser.mjs'), '--quick'],
      {
        cwd: sandboxDir,
        encoding: 'utf-8',
        env: { ...process.env, QA_DISABLE_BROWSER_FALLBACK: '1' },
      }
    );
    expect(nonFatal.status).toBe(0);
    expect(nonFatal.stderr).toContain('Skipping browser QA');

    const strictRun = spawnSync(
      process.execPath,
      [path.join(sandboxDir, 'scripts', 'qa-browser.mjs'), '--quick', '--strict'],
      {
        cwd: sandboxDir,
        encoding: 'utf-8',
        env: { ...process.env, QA_DISABLE_BROWSER_FALLBACK: '1' },
      }
    );
    expect(strictRun.status).toBe(1);
    expect(strictRun.stderr).toContain('Failed to launch Playwright Chromium');
  }, 20000);
});

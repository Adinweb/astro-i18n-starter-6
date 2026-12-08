#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readLocaleConfig } from './lib/locales.mjs';
import { readMergedConfig } from './lib/config.mjs';
import { readMergedMessages } from './lib/merge-messages.mjs';
import { contentStub, postStub } from './lib/content-stub.mjs';
import { inspectClientTemplateRegistrations } from './lib/client-templates.mjs';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import {
  isAllowedPublicImageRelPath,
  isDisallowedPublicImageRef,
  PUBLIC_IMAGE_EXTENSIONS,
} from './lib/image-reference.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.resolve(rootDir, 'dist');
const appConfig = readMergedConfig(rootDir);

const args = process.argv.slice(2);
const isQuiet = args.includes('--quiet');
const wantsJson = args.includes('--json');

if (!isQuiet && !wantsJson) {
  console.log('🧪 Starting Smoke Test Suite over dist/ ...\n');
}

if (!fs.existsSync(distDir)) {
  const err = 'dist/ directory not found! Run "npm run build" first.';
  if (wantsJson) {
    console.log(JSON.stringify({ ok: false, checks: 0, passed: 0, failures: [err] }, null, 2));
  } else {
    console.error(`❌ ${err}`);
  }
  process.exit(1);
}

let failed = false;
let checks = 0;
const failures = [];

function assert(condition, message) {
  checks += 1;
  if (!condition) {
    failures.push(message);
    if (!wantsJson) console.error(`❌ FAILED: ${message}`);
    failed = true;
  } else if (!isQuiet && !wantsJson) {
    console.log(`✅ PASSED: ${message}`);
  }
}

function readHtml(relativePath) {
  const filePath = path.join(distDir, relativePath);
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf-8') : null;
}

function count(html, pattern) {
  return [...html.matchAll(pattern)].length;
}

function readContentEntryMeta(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf-8');
  const parsed = parseFrontmatter(raw);
  const data = parsed.data && typeof parsed.data === 'object' ? parsed.data : {};
  const slug = typeof data.slug === 'string' ? data.slug.trim() : '';
  return {
    raw,
    data,
    body: parsed.body || '',
    slug: slug || null,
    isDraft: data.draft === true,
    template: typeof data.template === 'string' ? data.template.trim() : '',
  };
}

function findFirstPublishedGroup(collectionRoot, locale) {
  if (!fs.existsSync(collectionRoot)) return null;
  const dirs = fs
    .readdirSync(collectionRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const dir of dirs) {
    for (const ext of ['mdx', 'md']) {
      const candidate = path.join(collectionRoot, dir.name, `${locale}.${ext}`);
      const meta = readContentEntryMeta(candidate);
      if (meta && !meta.isDraft && meta.slug) {
        return { group: dir.name, ...meta };
      }
    }
  }
  return null;
}

function hasMarkdownTocHeadings(body) {
  const withoutCode = String(body || '').replace(/```[\s\S]*?```/g, '');
  return /^#{2,3}\s+\S/m.test(withoutCode);
}

/**
 * The attributes of the document element.
 *
 * The `lang` and `dir` of a page are read from the `<html>` tag itself. A
 * substring search over the whole document would also match the `dir="ltr"` of
 * the loading bar, which every page carries, and would then pass on every
 * page — including a page whose `dir` is wrong.
 */
function htmlAttributes(html) {
  const tag = html.match(/<html\b([^>]*)>/i);
  if (!tag) return null;
  const attributes = {};
  for (const attr of tag[1].matchAll(/([a-zA-Z][a-zA-Z0-9-]*)\s*=\s*"([^"]*)"/g)) {
    attributes[attr[1].toLowerCase()] = attr[2];
  }
  return attributes;
}

/**
 * Locales and direction metadata are read directly from `client/locales.json` (SSOT).
 */
const localeConfig = readLocaleConfig(rootDir);
const LOCALES = localeConfig.locales;
const DEFAULT_LOCALE = localeConfig.defaultLocale || 'en';
const LOCALE_METADATA = localeConfig.metadata;
const LOCALE_DIRECTIONS = Object.fromEntries(
  Object.entries(LOCALE_METADATA).map(([locale, meta]) => [locale, meta.dir])
);

const dirFor = (locale) => LOCALE_DIRECTIONS[locale] ?? 'ltr';
const htmlLangFor = (locale) => LOCALE_METADATA[locale]?.htmlLang ?? locale;
const nonDefaultLocales = LOCALES.filter((locale) => locale !== DEFAULT_LOCALE);
const testLocale = nonDefaultLocales.includes('fa') ? 'fa' : nonDefaultLocales[0];

const clientTemplateRegs = inspectClientTemplateRegistrations(rootDir);
const hasCustomBlogIndexTemplate = clientTemplateRegs.collectionKeys.has('blog:index');
const hasCustomBlogEntryTemplate =
  clientTemplateRegs.collectionKeys.has('blog:entry') ||
  clientTemplateRegs.collectionKeys.has('blog');

const showThemeToggle = appConfig.ui?.showThemeToggle !== false;
const showSearch = appConfig.ui?.showSearch !== false;

const contentTypes = appConfig.content?.types ?? {};
const blogType = contentTypes.blog ?? {};
const blogEnabled = blogType.enabled !== false;
const blogBase = blogType.base || 'blog';
const blogIndex = blogEnabled && blogType.index !== false;
const blogPaginated = blogIndex && blogType.paginated !== false;
const blogFeed = blogEnabled && blogType.feed === true;

/** Published (non-draft) posts of one locale, counted from the content source. */
function countPublishedPosts(locale) {
  const blogRootDir = path.join(rootDir, 'src', 'content', 'blog');
  if (!fs.existsSync(blogRootDir)) return 0;

  let total = 0;
  for (const group of fs.readdirSync(blogRootDir, { withFileTypes: true })) {
    if (!group.isDirectory()) continue;

    const file = path.join(blogRootDir, group.name, `${locale}.mdx`);
    if (!fs.existsSync(file)) continue;

    const raw = fs.readFileSync(file, 'utf-8');
    const frontmatter = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (frontmatter && /^\s*draft:\s*true\s*$/m.test(frontmatter[1])) continue;

    total += 1;
  }
  return total;
}

const totalPublishedPosts = LOCALES.reduce((sum, locale) => sum + countPublishedPosts(locale), 0);

// A locale without a direction is a configuration error, not a default: the
// direction checks below would silently pass on a page whose `dir` is wrong.
for (const locale of LOCALES) {
  assert(
    LOCALE_DIRECTIONS[locale] === 'ltr' || LOCALE_DIRECTIONS[locale] === 'rtl',
    `Locale "${locale}" declares a direction in client/locales.json`
  );
}

// ---------------------------------------------------------------------------
// 1. Default locale renders prefix-less at the root with the right lang/dir
// ---------------------------------------------------------------------------
const rootHtml = readHtml('index.html');
assert(rootHtml !== null, 'Root index.html exists');
if (rootHtml) {
  const rootAttributes = htmlAttributes(rootHtml);
  const expectedRootLang = htmlLangFor(DEFAULT_LOCALE);
  assert(
    Boolean(
      rootAttributes &&
        rootAttributes.lang === expectedRootLang &&
        rootAttributes.dir === dirFor(DEFAULT_LOCALE)
    ),
    `Root renders the default locale (<html lang="${expectedRootLang}" dir="${dirFor(DEFAULT_LOCALE)}">)`
  );
  assert(
    count(rootHtml, /<h1[\s>]/g) === 1,
    `Root page has exactly one <h1> (found ${count(rootHtml, /<h1[\s>]/g)})`
  );
  assert(
    !rootHtml.includes(`href="/${DEFAULT_LOCALE}/`) &&
      !rootHtml.includes(`href="/${DEFAULT_LOCALE}"`),
    'Default locale links are prefix-less'
  );
  const canonical = rootHtml.match(/<link[^>]+rel="canonical"[^>]*href="([^"]+)"/i);
  assert(
    Boolean(canonical && canonical[1].endsWith('/') && /^https?:\/\//.test(canonical[1])),
    `Canonical link is absolute with a trailing slash: ${canonical ? canonical[1] : 'none'}`
  );
  const ogImage = rootHtml.match(/<meta[^>]+property="og:image"[^>]*content="([^"]+)"/i);
  assert(
    Boolean(ogImage && /^https?:\/\//.test(ogImage[1])),
    'Open Graph image is an absolute URL'
  );

  assert(
    rootHtml.includes('application/ld+json'),
    'Root emits JSON-LD structured data'
  );
  if (blogFeed) {
    assert(
      rootHtml.includes('application/atom+xml'),
      'Root advertises the Atom feed'
    );
  } else {
    assert(
      !rootHtml.includes('application/atom+xml'),
      'Root omits Atom feed link when blog feed is disabled'
    );
  }
  assert(
    rootHtml.includes('name="color-scheme" content="light dark"'),
    'Root declares light/dark color-scheme'
  );
  if (showThemeToggle) {
    assert(
      rootHtml.includes('data-theme-toggle'),
      'Root renders the theme toggle control when ui.showThemeToggle is enabled'
    );
  } else {
    assert(
      !rootHtml.includes('data-theme-toggle'),
      'Root omits the theme toggle control when ui.showThemeToggle is disabled'
    );
  }
}

// ---------------------------------------------------------------------------
// 2. Non-default locale pages keep their prefix, language, and direction
// ---------------------------------------------------------------------------
if (testLocale) {
  const html = readHtml(path.join(testLocale, 'index.html'));
  assert(html !== null, `/${testLocale}/index.html exists`);
  if (html) {
    const attributes = htmlAttributes(html);
    const expectedTestLang = htmlLangFor(testLocale);
    assert(
      Boolean(
        attributes &&
          attributes.lang === expectedTestLang &&
          attributes.dir === dirFor(testLocale)
      ),
      `/${testLocale}/ renders <html lang="${expectedTestLang}" dir="${dirFor(testLocale)}">`
    );
    assert(count(html, /<h1[\s>]/g) === 1, `/${testLocale}/ has exactly one <h1>`);
    const atomLink = html.match(
      /<link[^>]+type="application\/atom\+xml"[^>]*href="([^"]+)"/i
    );
    if (blogFeed) {
      assert(
        Boolean(atomLink && atomLink[1].endsWith(`/rss/${testLocale}.xml`)),
        `/${testLocale}/ advertises its localized Atom feed (/rss/${testLocale}.xml)`
      );
    } else {
      assert(
        atomLink === null,
        `/${testLocale}/ omits Atom feed link when blog feed is disabled`
      );
    }
  }

  if (blogIndex) {
    const blogIndexHtml = readHtml(path.join(testLocale, blogBase, 'index.html'));
    assert(blogIndexHtml !== null, `/${testLocale}/${blogBase}/index.html exists`);
    if (blogIndexHtml) {
      assert(
        blogIndexHtml.includes('"@type":"BreadcrumbList"') ||
          blogIndexHtml.includes('"@type": "BreadcrumbList"'),
        `/${testLocale}/${blogBase}/ emits BreadcrumbList JSON-LD`
      );
    }
  }
}

if (LOCALES.includes('fa') && blogIndex && !hasCustomBlogIndexTemplate) {
  const faBlogRelative =
    DEFAULT_LOCALE === 'fa'
      ? path.join(blogBase, 'index.html')
      : path.join('fa', blogBase, 'index.html');
  const faBlogHtml = readHtml(faBlogRelative);
  if (faBlogHtml) {
    assert(
      /[۰-۹]/.test(faBlogHtml),
      'Persian blog index renders native Persian numerals in dates and counters'
    );
  }
}

if (LOCALES.includes('ar')) {
  const arHtml =
    DEFAULT_LOCALE === 'ar' ? rootHtml : readHtml(path.join('ar', 'index.html'));
  assert(arHtml !== null, `${DEFAULT_LOCALE === 'ar' ? '/' : '/ar/'}index.html exists`);
  if (arHtml) {
    const attributes = htmlAttributes(arHtml);
    assert(
      Boolean(attributes && attributes.lang === htmlLangFor('ar') && attributes.dir === 'rtl'),
      'Arabic renders with RTL'
    );
  }
}

// ---------------------------------------------------------------------------
// 3. Localized article slugs resolve to real built pages
// ---------------------------------------------------------------------------
let blogArticleHtml = null;
let blogArticlePath = null;
let blogArticleMeta = null;
const blogRoot = path.join(rootDir, 'src', 'content', 'blog');
if (blogEnabled && fs.existsSync(blogRoot) && testLocale) {
  blogArticleMeta = findFirstPublishedGroup(blogRoot, testLocale);
  if (blogArticleMeta?.slug) {
    const relative = path.join(testLocale, blogBase, blogArticleMeta.slug, 'index.html');
    blogArticleHtml = readHtml(relative);
    blogArticlePath = relative;
    assert(blogArticleHtml !== null, `Localized article exists: ${relative}`);
  }
}

if (blogArticleHtml && blogArticleMeta) {
  const canonical = blogArticleHtml.match(
    /<link[^>]+rel="canonical"[^>]*href="([^"]+)"/i
  );
  assert(
    Boolean(canonical && canonical[1].includes(`/${testLocale}/`)),
    'Article canonical includes the locale prefix'
  );
  assert(
    count(blogArticleHtml, /<h1[\s>]/g) === 1,
    `Article has exactly one <h1> (${blogArticlePath})`
  );
  const ogType = blogArticleHtml.match(/<meta[^>]+property="og:type"[^>]*content="([^"]+)"/i);
  assert(Boolean(ogType && ogType[1] === 'article'), 'Article OG type is "article"');
  assert(
    blogArticleHtml.includes('"@type":"BlogPosting"') ||
      blogArticleHtml.includes('"@type": "BlogPosting"'),
    'Article emits BlogPosting JSON-LD'
  );
  assert(
    blogArticleHtml.includes('"@type":"BreadcrumbList"') ||
      blogArticleHtml.includes('"@type": "BreadcrumbList"'),
    'Article emits BreadcrumbList JSON-LD'
  );
  assert(
    blogArticleHtml.includes('property="article:modified_time"'),
    'Article emits OpenGraph article:modified_time'
  );

  const usesCustomBlogArticleTemplate =
    hasCustomBlogEntryTemplate ||
    Boolean(
      blogArticleMeta.template &&
        clientTemplateRegs.collectionKeys.has(blogArticleMeta.template)
    );
  if (!usesCustomBlogArticleTemplate) {
    const localePostCount = countPublishedPosts(testLocale);
    if (localePostCount > 1) {
      assert(
        blogArticleHtml.includes('data-post-nav'),
        'Article renders chronological newer/older post navigation'
      );
      if (appConfig.blog?.showRelatedPosts !== false) {
        assert(
          blogArticleHtml.includes('data-related-posts'),
          'Article renders related articles section'
        );
      }
    }
    if (
      appConfig.blog?.showTableOfContents !== false &&
      hasMarkdownTocHeadings(blogArticleMeta.body)
    ) {
      assert(
        blogArticleHtml.includes('data-toc'),
        'Structured article renders Table of Contents'
      );
    }
  }
}

// ---------------------------------------------------------------------------
// 4. Hreflang coverage on the home page
// ---------------------------------------------------------------------------
if (rootHtml) {
  const langs = [...rootHtml.matchAll(/<link[^>]+rel="alternate"[^>]+hreflang="([^"]+)"/gi)].map(
    (match) => match[1]
  );
  const expected = LOCALES.length + 1;
  assert(
    langs.length === expected,
    `Hreflang count is ${expected} (found ${langs.length}: ${langs.join(', ')})`
  );
  for (const locale of LOCALES) {
    const expectedLang = htmlLangFor(locale);
    assert(langs.includes(expectedLang), `Hreflang includes "${expectedLang}"`);
  }
  assert(langs.includes('x-default'), 'Hreflang includes "x-default"');
}

// ---------------------------------------------------------------------------
// 5. Static endpoints and generated assets
// ---------------------------------------------------------------------------
assert(fs.existsSync(path.join(distDir, 'sitemap.xml')), 'dist/sitemap.xml exists');
const sitemap = readHtml('sitemap.xml');
if (sitemap) {
  assert(
    sitemap.includes('hreflang="x-default"'),
    'Sitemap emits x-default alternates'
  );
  for (const locale of LOCALES) {
    const expectedLang = htmlLangFor(locale);
    assert(
      sitemap.includes(`hreflang="${expectedLang}"`),
      `Sitemap includes hreflang="${expectedLang}"`
    );
  }
  if (totalPublishedPosts > 0) {
    assert(sitemap.includes('<lastmod>'), 'Sitemap includes lastmod timestamps');
    if (blogIndex) {
      assert(
        new RegExp(`<loc>[^<]*\\/${blogBase}\\/<\\/loc>[\\s\\S]*?<lastmod>[^<]+<\\/lastmod>[\\s\\S]*?<\\/url>`).test(
          sitemap
        ),
        'Sitemap emits lastmod timestamps for blog index routes'
      );
    }
  } else {
    assert(
      sitemap.includes('<urlset') && sitemap.includes('<url>'),
      'Sitemap emits valid URL entries when no dated entries exist'
    );
  }
}

assert(fs.existsSync(path.join(distDir, 'llms.txt')), 'dist/llms.txt exists');
const llmsTxt = readHtml('llms.txt');
const defaultLocaleMessages = readMergedMessages(DEFAULT_LOCALE, rootDir);
const localizedMessageSiteName =
  typeof defaultLocaleMessages?.site_name === 'string' ? defaultLocaleMessages.site_name.trim() : '';
const resolvedDefaultSiteName =
  appConfig.site.localizedNames?.[DEFAULT_LOCALE]?.trim() ||
  (appConfig.site.name.trim() === 'Astro i18n Starter' && localizedMessageSiteName
    ? localizedMessageSiteName
    : appConfig.site.name);
if (llmsTxt) {
  assert(
    llmsTxt.includes(`# ${resolvedDefaultSiteName}`) && llmsTxt.includes('Sitemap:'),
    'dist/llms.txt includes the site heading and sitemap reference'
  );
}

const configuredRedirects = Array.isArray(appConfig.redirects) ? appConfig.redirects : [];
if (configuredRedirects.length > 0) {
  assert(fs.existsSync(path.join(distDir, '_redirects')), 'dist/_redirects exists when redirects are configured');
  assert(
    fs.existsSync(path.join(rootDir, 'deploy', 'nginx-redirects.conf')),
    'deploy/nginx-redirects.conf exists outside dist/ when redirects are configured'
  );
  assert(
    fs.existsSync(path.join(rootDir, 'deploy', '.htaccess-redirects')),
    'deploy/.htaccess-redirects exists outside dist/ when redirects are configured'
  );
}

if (blogFeed) {
  assert(fs.existsSync(path.join(distDir, 'rss.xml')), 'dist/rss.xml exists');
  const rss = readHtml('rss.xml');
  if (rss) {
    const defaultPostCount = countPublishedPosts(DEFAULT_LOCALE);
    assert(
      rss.includes('<feed') && (defaultPostCount === 0 || rss.includes('<entry')),
      defaultPostCount > 0
        ? 'RSS feed contains entries'
        : 'RSS feed builds valid empty Atom feed when no default-locale posts exist'
    );
    assert(
      rss.includes(`xml:lang="${htmlLangFor(DEFAULT_LOCALE)}"`),
      `Default RSS feed declares xml:lang="${htmlLangFor(DEFAULT_LOCALE)}"`
    );
    assert(
      nonDefaultLocales.every((loc) => !rss.includes(`/${loc}/${blogBase}/`)),
      'Default RSS feed contains only default-locale entries'
    );
  }

  for (const locale of nonDefaultLocales) {
    const localeFeedPath = path.join('rss', `${locale}.xml`);
    assert(
      fs.existsSync(path.join(distDir, localeFeedPath)),
      `dist/rss/${locale}.xml exists`
    );
    const localeRss = readHtml(localeFeedPath);
    if (localeRss) {
      assert(
        localeRss.includes('<feed') && localeRss.includes(`xml:lang="${htmlLangFor(locale)}"`),
        `dist/rss/${locale}.xml declares xml:lang="${htmlLangFor(locale)}"`
      );
      assert(
        !localeRss.includes(`hreflang="${htmlLangFor(DEFAULT_LOCALE)}"`),
        `dist/rss/${locale}.xml contains only "${locale}" entries`
      );
    }
  }
} else {
  assert(
    !fs.existsSync(path.join(distDir, 'rss.xml')),
    'dist/rss.xml is omitted when blog feed is disabled'
  );
  for (const locale of nonDefaultLocales) {
    assert(
      !fs.existsSync(path.join(distDir, 'rss', `${locale}.xml`)),
      `dist/rss/${locale}.xml is omitted when blog feed is disabled`
    );
  }
}

assert(fs.existsSync(path.join(distDir, 'site.webmanifest')), 'dist/site.webmanifest exists');
const manifest = readHtml('site.webmanifest');
if (manifest) {
  try {
    const data = JSON.parse(manifest);
    assert(
      data.name === resolvedDefaultSiteName,
      'Manifest name matches merged site config'
    );
    assert(
      data.short_name === appConfig.site.shortName,
      'Manifest short_name matches merged site config'
    );
    assert(
      data.theme_color === appConfig.brand.themeColor,
      'Manifest theme_color matches merged site config'
    );
    assert(
      data.background_color === appConfig.brand.backgroundColor,
      'Manifest background_color matches merged site config'
    );
    assert(
      data.lang === (LOCALE_METADATA[DEFAULT_LOCALE]?.htmlLang ?? DEFAULT_LOCALE) &&
        data.dir === dirFor(DEFAULT_LOCALE),
      `Manifest declares default locale lang="${DEFAULT_LOCALE}" and dir="${dirFor(DEFAULT_LOCALE)}"`
    );
    const expectedManifestIconCount = appConfig.brand.icons.reduce((sum, icon) => {
      const tokens = String(icon.purpose || 'any')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      return sum + (tokens.length > 0 ? new Set(tokens).size : 1);
    }, 0);
    assert(
      Array.isArray(data.icons) && data.icons.length === expectedManifestIconCount,
      'Manifest icons match merged site config'
    );
    assert(
      Array.isArray(data.icons) &&
        data.icons.every((entry) => typeof entry.purpose === 'string' && entry.purpose.length > 0 && !/\s/.test(entry.purpose)),
      'Manifest icon entries each use a single purpose token'
    );
    assert(
      appConfig.brand.icons.every((icon) =>
        data.icons.some(
          (entry) => entry.src === `/${icon.file}` && entry.sizes === `${icon.size}x${icon.size}`
        )
      ),
      'Manifest icon files and sizes match merged site config'
    );
  } catch {
    assert(false, 'Manifest is valid JSON');
  }
}

const appleTouchIconFile =
  typeof appConfig.brand.appleTouchIcon === 'string'
    ? appConfig.brand.appleTouchIcon.trim()
    : appConfig.brand.appleTouchIcon.file;

assert(
  !appConfig.site?.socialImage?.path ||
    /^https?:\/\//i.test(appConfig.site.socialImage.path) ||
    /^\/?src\/assets\//i.test(appConfig.site.socialImage.path),
  `site.socialImage.path targets src/assets/ ("${appConfig.site?.socialImage?.path || ''}")`
);

const brandAssets = [
  appleTouchIconFile,
  ...appConfig.brand.icons.map((icon) => icon.file),
];
for (const asset of brandAssets) {
  assert(fs.existsSync(path.join(distDir, asset)), `dist/${asset} exists`);
}

// Enforce Phase 4 public/* whitelist over built dist/: outside dist/_astro/, dist/og/, and
// dist/icons.svg, only whitelisted root favicon/PWA icon images may be emitted.
const disallowedDistImages = [];
const walkDistImages = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = path.relative(distDir, abs).split(path.sep).join('/');
    if (entry.isDirectory()) {
      if (rel === '_astro' || rel === 'og' || rel === 'pagefind') continue;
      walkDistImages(abs);
    } else if (entry.isFile()) {
      if (rel.toLowerCase() === 'icons.svg') continue;
      const ext = path.extname(entry.name).slice(1).toLowerCase();
      if (!PUBLIC_IMAGE_EXTENSIONS.has(ext)) continue;
      if (!isAllowedPublicImageRelPath(rel)) {
        disallowedDistImages.push(rel);
      }
    }
  }
};
walkDistImages(distDir);
assert(
  disallowedDistImages.length === 0,
  `dist/ contains no non-whitelisted static images outside _astro/ and og/${disallowedDistImages.length ? ` (found: ${disallowedDistImages.slice(0, 5).join(', ')})` : ''}`
);

assert(fs.existsSync(path.join(distDir, '404.html')), 'dist/404.html exists');
const notFound = readHtml('404.html');
if (notFound) {
  assert(notFound.includes('name="robots"'), '404 page is noindex');
  assert(count(notFound, /<h1[\s>]/g) === 1, '404 page has exactly one <h1>');

  // The 404 has no artwork, so it uses the site-wide card. Its declared
  // dimensions must describe the generated PNG: a stale or resized
  // `src/assets/og-default.png` would otherwise ship a lying og:image card.
  const card = notFound.match(
    /<meta[^>]+property="og:image"[^>]*content="([^"]+)"/i
  );
  const cardWidth = notFound.match(
    /<meta[^>]+property="og:image:width"[^>]*content="(\d+)"/i
  );
  const cardHeight = notFound.match(
    /<meta[^>]+property="og:image:height"[^>]*content="(\d+)"/i
  );
  assert(
    Boolean(card && cardWidth && cardHeight),
    'Default social card declares an absolute URL and its dimensions'
  );

  if (card && cardWidth && cardHeight) {
    const imagePath = decodeURIComponent(new URL(card[1]).pathname).replace(/^\/+/, '');
    const imageFile = path.join(distDir, imagePath);
    const exists = fs.existsSync(imageFile);
    assert(exists, `Default social card exists in dist: ${imagePath}`);
    if (exists) {
      const png = fs.readFileSync(imageFile);
      const isPng = png.length > 24 && png.toString('ascii', 1, 4) === 'PNG';
      assert(isPng, 'Default social card is a PNG');
      if (isPng) {
        const actualWidth = png.readUInt32BE(16);
        const actualHeight = png.readUInt32BE(20);
        assert(
          Number(cardWidth[1]) === actualWidth && Number(cardHeight[1]) === actualHeight,
          `Default social card dimensions match the file (${actualWidth}x${actualHeight})`
        );
      }
    }
  }
}

// Verify branded social card mode renders dedicated 1200x630 PNGs in dist/og/
if (appConfig.brand?.socialCardMode === 'branded') {
  for (const [label, pageHtml] of [
    ['Root page', rootHtml],
    ...(testLocale ? [[`/${testLocale}/ page`, readHtml(path.join(testLocale, 'index.html'))]] : []),
  ]) {
    if (!pageHtml) continue;
    const ogMatch = pageHtml.match(/<meta[^>]+property="og:image"[^>]*content="([^"]+)"/i);
    assert(
      Boolean(ogMatch && new URL(ogMatch[1]).pathname.startsWith('/og/')),
      `${label} emits branded /og/*.png social card`
    );
    if (ogMatch) {
      const relOg = decodeURIComponent(new URL(ogMatch[1]).pathname).replace(/^\/+/, '');
      const ogFile = path.join(distDir, relOg);
      const exists = fs.existsSync(ogFile);
      assert(exists, `${label} branded OG file exists in dist: ${relOg}`);
      if (exists) {
        const png = fs.readFileSync(ogFile);
        const isPng = png.length > 24 && png.toString('ascii', 1, 4) === 'PNG';
        assert(
          isPng && png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630,
          `${label} branded OG card is a 1200x630 PNG`
        );
      }
    }
  }
}

// Verify language switcher renders iff more than one locale is active and UI toggle allows it
if (rootHtml) {
  const expectsSwitcher = LOCALES.length > 1 && appConfig.ui?.showLanguageSwitcher !== false;
  const hasSwitcher =
    rootHtml.includes('data-language-switcher') ||
    rootHtml.includes('data-drawer-language-section') ||
    rootHtml.includes('data-drawer-lang-link');
  assert(
    hasSwitcher === expectsSwitcher,
    `Language switcher is ${expectsSwitcher ? 'rendered' : 'hidden'} for ${LOCALES.length} active locale(s)`
  );
}

// Icons reference the generated Tabler SVG sprite (`/icons.svg`) using
// `currentColor` so light and dark themes share cached symbols without inline path bloat.
const homeHtml = readHtml('index.html');
const iconsSpriteSvg = readHtml('icons.svg');
assert(
  iconsSpriteSvg !== null &&
    iconsSpriteSvg.includes('<symbol id="tabler-') &&
    iconsSpriteSvg.includes('currentColor') &&
    !/\b(?:stroke|fill)=["'](?:#|black|white)/i.test(iconsSpriteSvg),
  'dist/icons.svg SVG sprite exists with theme-adaptive currentColor symbols'
);
assert(
  homeHtml !== null &&
    count(homeHtml, /class="tabler-icon tabler-icon-/g) > 0 &&
    count(homeHtml, /<use\b[^>]*href="\/icons\.svg(?:\?v=[a-f0-9]+)?#tabler-/g) > 0,
  'Icons render via SVG sprite <use href="/icons.svg...#tabler-..."> references'
);
const hasCustomHeaderOrDrawerTemplate =
  clientTemplateRegs.layoutKeys.has('header') ||
  clientTemplateRegs.layoutKeys.has('mobileDrawer');
if (showThemeToggle && !hasCustomHeaderOrDrawerTemplate) {
  assert(
    homeHtml !== null &&
      homeHtml.includes('tabler-icon-moon') &&
      homeHtml.includes('tabler-icon-sun') &&
      iconsSpriteSvg !== null &&
      iconsSpriteSvg.includes('id="tabler-moon"') &&
      iconsSpriteSvg.includes('id="tabler-sun"'),
    'Theme toggle icons (moon/sun) are present in the built home page and SVG sprite'
  );
}

const pagefindDir = path.join(distDir, 'pagefind');
assert(fs.existsSync(pagefindDir), 'dist/pagefind/ exists');
if (fs.existsSync(pagefindDir)) {
  assert(
    fs.existsSync(path.join(pagefindDir, 'pagefind.js')),
    'dist/pagefind/pagefind.js exists'
  );
}

const astroAssetsDir = path.join(distDir, '_astro');
const clientBundles = fs.existsSync(astroAssetsDir)
  ? fs
      .readdirSync(astroAssetsDir)
      .filter((name) => name.endsWith('.js'))
      .map((name) => fs.readFileSync(path.join(astroAssetsDir, name), 'utf-8'))
  : [];
if (showSearch) {
  const pagefindReferenced =
    Boolean(rootHtml && rootHtml.includes('/pagefind/pagefind.js')) ||
    clientBundles.some((code) => code.includes('/pagefind/pagefind.js'));
  assert(
    pagefindReferenced,
    'Client search script retains /pagefind/pagefind.js in production build'
  );
}

const searchIndex = readHtml(path.join('api', 'search-dev.json'));
assert(searchIndex !== null, 'Fallback search index exists');
if (searchIndex) {
  try {
    const items = JSON.parse(searchIndex);
    assert(Array.isArray(items) && items.length > 0, 'Fallback search index contains items');
    assert(
      items.every((item) => typeof item.url === 'string' && item.url.endsWith('/')),
      'Fallback search index URLs use canonical trailing slashes'
    );
  } catch {
    assert(false, 'Fallback search index is valid JSON');
  }
}

const blogCatalog = readHtml(path.join('api', 'blog-posts.json'));
assert(blogCatalog !== null, 'Static blog catalog (dist/api/blog-posts.json) exists');
if (blogCatalog) {
  try {
    const items = JSON.parse(blogCatalog);
    if (blogEnabled) {
      assert(
        Array.isArray(items) && (totalPublishedPosts === 0 ? items.length === 0 : items.length > 0),
        totalPublishedPosts > 0
          ? 'Static blog catalog contains published post entries'
          : 'Static blog catalog is valid empty array when no posts exist'
      );
      assert(
        items.every(
          (item) =>
            LOCALES.includes(item.locale) &&
            typeof item.href === 'string' &&
            item.href.endsWith('/')
        ),
        'Static blog catalog entries have valid locales and canonical trailing slashes'
      );
    } else {
      assert(
        Array.isArray(items) && items.length === 0,
        'Static blog catalog is empty when blog is disabled'
      );
    }
  } catch {
    assert(false, 'Static blog catalog is valid JSON');
  }
}

for (const locale of LOCALES) {
  const localeCatalogRaw = readHtml(path.join('api', 'blog-posts', `${locale}.json`));
  if (!blogEnabled) {
    assert(
      localeCatalogRaw === null,
      `Per-locale blog catalog (${locale}.json) is omitted when blog is disabled`
    );
    continue;
  }
  assert(
    localeCatalogRaw !== null,
    `Per-locale blog catalog (dist/api/blog-posts/${locale}.json) exists`
  );
  if (localeCatalogRaw) {
    try {
      const items = JSON.parse(localeCatalogRaw);
      assert(
        Array.isArray(items) &&
          items.every(
            (item) =>
              item.locale === locale &&
              typeof item.href === 'string' &&
              item.href.endsWith('/')
          ),
        `Per-locale blog catalog (${locale}.json) contains only "${locale}" canonical entries`
      );
    } catch {
      assert(false, `Per-locale blog catalog (${locale}.json) is valid JSON`);
    }
  }
}

// Verify enabled non-blog indexed collections (e.g. projects)
for (const [typeKey, typeCfg] of Object.entries(contentTypes)) {
  if (typeKey === 'pages' || typeKey === 'blog') continue;
  if (typeCfg.enabled === false || typeCfg.index === false) continue;

  const base = typeCfg.base || typeKey;
  const indexHtml = readHtml(path.join(base, 'index.html'));
  assert(indexHtml !== null, `Collection index exists: /${base}/index.html`);
  if (indexHtml) {
    assert(
      (indexHtml.includes('"@type":"CollectionPage"') ||
        indexHtml.includes('"@type": "CollectionPage"')) &&
        (indexHtml.includes('"@type":"BreadcrumbList"') ||
          indexHtml.includes('"@type": "BreadcrumbList"')),
      `/${base}/ emits CollectionPage and BreadcrumbList JSON-LD`
    );
  }

  for (const locale of LOCALES) {
    const catalogRaw = readHtml(path.join('api', 'collections', typeKey, `${locale}.json`));
    assert(
      catalogRaw !== null,
      `Per-locale collection catalog (dist/api/collections/${typeKey}/${locale}.json) exists`
    );
  }

  const typeRoot = path.join(rootDir, 'src', 'content', typeKey);
  if (fs.existsSync(typeRoot)) {
    const sampleMeta = findFirstPublishedGroup(typeRoot, DEFAULT_LOCALE);
    if (sampleMeta?.slug) {
      const entryHtml = readHtml(path.join(base, sampleMeta.slug, 'index.html'));
      assert(
        entryHtml !== null,
        `Collection entry exists: /${base}/${sampleMeta.slug}/index.html`
      );
      if (entryHtml) {
        const dlBlocks = entryHtml.match(/<dl\b[^>]*>[\s\S]*?<\/dl>/gi) ?? [];
        assert(
          dlBlocks.every((block) => !/<a\b[^>]*href=/i.test(block)),
          `/${base}/${sampleMeta.slug}/ keeps <dl> free of direct <a> children`
        );
      }
    }
  }
}

assert(
  !fs.existsSync(path.join(distDir, 'assets', 'aistudio')),
  'Production dist/ omits dev-only public/assets/aistudio artifacts'
);
assert(
  !fs.existsSync(path.join(distDir, '__studio')),
  'Production dist/ omits dev-only /__studio artifacts'
);
assert(
  fs.existsSync(path.join(distDir, '_headers')) &&
    fs.existsSync(path.join(rootDir, 'deploy', 'nginx-headers.conf')) &&
    fs.existsSync(path.join(rootDir, 'deploy', '.htaccess-headers')),
  'Production security & cache headers exist (dist/_headers, deploy/nginx-headers.conf, deploy/.htaccess-headers)'
);
assert(
  clientBundles.every((code) => !code.includes('/__studio') && !code.includes('data-insp-path')),
  'Client JS bundles contain zero dev-studio or code-inspector artifacts'
);

const pagesRoot = path.join(rootDir, 'src', 'content', 'pages');
function readDefaultLocalePage(groupName) {
  for (const ext of ['mdx', 'md']) {
    const filePath = path.join(pagesRoot, groupName, `${DEFAULT_LOCALE}.${ext}`);
    const meta = readContentEntryMeta(filePath);
    if (meta && !meta.isDraft && meta.slug) {
      return {
        group: groupName,
        meta,
        html: readHtml(path.join(meta.slug, 'index.html')),
      };
    }
  }
  return null;
}

const aboutEntry = readDefaultLocalePage('about');
if (
  aboutEntry?.html &&
  (rootHtml?.includes('#privacy') ||
    rootHtml?.includes('#terms') ||
    aboutEntry.meta.raw.includes('id="privacy"'))
) {
  assert(
    aboutEntry.html.includes('id="privacy"') && aboutEntry.html.includes('id="terms"'),
    'About page renders #privacy and #terms legal anchors'
  );
}

const contactFormPages = ['contact', 'pricing']
  .map((group) => readDefaultLocalePage(group))
  .filter(
    (entry) =>
      entry?.html &&
      (/\b(?:ContactForm|ContactSplitSection)\b/.test(entry.meta.raw) ||
        entry.meta.raw.includes('id="contact-inquiry"'))
  );
if (contactFormPages.length > 0) {
  assert(
    contactFormPages.some(({ html }) => html.includes('data-contact-form')),
    `Contact inquiry form (data-contact-form) renders cleanly on published page(s): ${contactFormPages.map((e) => e.group).join(', ')}`
  );
}

// ---------------------------------------------------------------------------
// 6. Every page has one H1 and no placeholder copy leaked into the build
// ---------------------------------------------------------------------------
function collectHtmlFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '_astro' || entry.name === 'pagefind') continue;
      files.push(...collectHtmlFiles(fullPath));
    } else if (entry.name.endsWith('.html')) {
      files.push(fullPath);
    }
  }
  return files;
}

const builtHtmlFiles = collectHtmlFiles(distDir);
const duplicateHeadingPages = [];
const placeholderPages = [];
const untranspiledInlineScriptPages = [];
const devLeakPages = [];
const disallowedRootImgPages = [];
const inlineTsGenericPattern =
  /\.\s*(?:querySelector|querySelectorAll|getElementById|closest)\s*<\s*[A-Z]\w*\s*>\s*\(/;
const devLeakPattern = /data-insp-path|astro-dev-toolbar|\/__studio\//i;

// `new:page --publish` can publish a body that is still the localized
// "content coming soon" sentence. It is not a `[TODO: …]` marker, so it needs
// its own guard: the scaffold strings are the SSOT of that copy.
const scaffoldCopy = [
  ...LOCALES.map((locale) => contentStub(locale)),
  ...LOCALES.map((locale) => postStub(locale)),
];

for (const file of builtHtmlFiles) {
  const html = fs.readFileSync(file, 'utf-8');
  const relative = path.relative(distDir, file);
  if (count(html, /<h1[\s>]/g) !== 1) duplicateHeadingPages.push(relative);
  if (html.includes('[TODO') || scaffoldCopy.some((copy) => html.includes(copy))) {
    placeholderPages.push(relative);
  }
  if (devLeakPattern.test(html)) {
    devLeakPages.push(relative);
  }

  for (const imgMatch of html.matchAll(/<img\b[^>]*?\bsrc=["']([^"']+)["']/gi)) {
    const src = String(imgMatch[1] ?? '').trim();
    if (isDisallowedPublicImageRef(src)) {
      disallowedRootImgPages.push(`${relative} (${src})`);
      break;
    }
  }

  for (const scriptMatch of html.matchAll(
    /<script\b(?![^>]*\btype=["']application\/ld\+json["'])[^>]*>([\s\S]*?)<\/script>/gi
  )) {
    if (inlineTsGenericPattern.test(scriptMatch[1])) {
      untranspiledInlineScriptPages.push(relative);
      break;
    }
  }
}

assert(
  duplicateHeadingPages.length === 0,
  `Every built page has exactly one <h1>${duplicateHeadingPages.length ? ` (offenders: ${duplicateHeadingPages.join(', ')})` : ''}`
);
assert(
  placeholderPages.length === 0,
  `No placeholder or scaffold-stub copy is published${placeholderPages.length ? ` (offenders: ${placeholderPages.join(', ')})` : ''}`
);
assert(
  untranspiledInlineScriptPages.length === 0,
  `No built page contains untranspiled TypeScript generics in inline <script> tags${untranspiledInlineScriptPages.length ? ` (offenders: ${untranspiledInlineScriptPages.join(', ')})` : ''}`
);
assert(
  devLeakPages.length === 0,
  `No built page contains dev-only inspector, toolbar, or studio artifacts${devLeakPages.length ? ` (offenders: ${devLeakPages.join(', ')})` : ''}`
);
assert(
  disallowedRootImgPages.length === 0,
  `No built page renders <img src="/..."> outside /_astro/ or whitelisted icons${disallowedRootImgPages.length ? ` (offenders: ${disallowedRootImgPages.slice(0, 5).join(', ')})` : ''}`
);

// ---------------------------------------------------------------------------
// 7. Blog pagination: generated page routes, pager markup and rel=prev/next
// ---------------------------------------------------------------------------
const postsPerPage = appConfig.blog.postsPerPage;

/** The public URL of one page of a locale's blog index. */
function expectedBlogPath(locale, page) {
  const prefix = locale === DEFAULT_LOCALE ? '' : `/${locale}`;
  return page === 1 ? `${prefix}/${blogBase}/` : `${prefix}/${blogBase}/page/${page}/`;
}

/** The file of one page of a locale's blog index inside dist/. */
function builtBlogPath(locale, page) {
  const segments =
    locale === DEFAULT_LOCALE
      ? [blogBase]
      : [locale, blogBase];
  if (page > 1) segments.push('page', String(page));
  return path.join(...segments, 'index.html');
}

if (blogPaginated && postsPerPage > 0) {
  for (const locale of LOCALES) {
    const total = countPublishedPosts(locale);
    const expectedPages = Math.max(1, Math.ceil(total / postsPerPage));

    for (let page = 1; page <= expectedPages; page += 1) {
      const relative = builtBlogPath(locale, page);
      const html = readHtml(relative);
      assert(html !== null, `Blog page ${page} of "${locale}" exists: ${relative}`);
      if (!html) continue;

      const prev = html.match(/<link[^>]+rel="prev"[^>]*href="([^"]+)"/i);
      const next = html.match(/<link[^>]+rel="next"[^>]*href="([^"]+)"/i);

      if (page === 1) {
        assert(prev === null, `Blog page 1 of "${locale}" has no rel="prev"`);
      } else {
        assert(
          Boolean(prev && prev[1].endsWith(expectedBlogPath(locale, page - 1))),
          `Blog page ${page} of "${locale}" points back to page ${page - 1}`
        );
      }

      if (page === expectedPages) {
        assert(next === null, `Last blog page of "${locale}" has no rel="next"`);
      } else {
        assert(
          Boolean(next && next[1].endsWith(expectedBlogPath(locale, page + 1))),
          `Blog page ${page} of "${locale}" points forward to page ${page + 1}`
        );
      }

      const hasPager = /\sdata-blog-pagination(?=[\s>])/.test(html);
      assert(
        hasPager === (expectedPages > 1),
        `Blog page ${page} of "${locale}" ${
          hasPager ? 'renders' : 'omits'
        } the pager (${expectedPages} page(s))`
      );

      // The attribute is matched in attribute position, so the occurrences in
      // the scoped stylesheet and in the inlined script are not counted.
      const cards = count(html, /\sdata-post-card(?=[\s>])/g);
      assert(
        cards <= postsPerPage,
        `Blog page ${page} of "${locale}" renders at most ${postsPerPage} cards (${cards})`
      );

      // Verify reciprocal hreflang on every paginated blog index page.
      const selfCanonical = html.match(/<link[^>]+rel="canonical"[^>]*href="([^"]+)"/i)?.[1];
      const altTags = [
        ...html.matchAll(
          /<link[^>]+rel="alternate"[^>]+hreflang="([^"]+)"[^>]+href="([^"]+)"/gi
        ),
      ];
      let reciprocalOk = Boolean(selfCanonical);
      for (const [, altLang, altHref] of altTags) {
        if (altLang === 'x-default') continue;
        const targetPath = new URL(altHref).pathname.replace(/^\/+|\/+$/g, '');
        const targetHtml = readHtml(path.join(targetPath, 'index.html'));
        if (
          !targetHtml ||
          !selfCanonical ||
          !targetHtml.includes(`hreflang="${htmlLangFor(locale)}" href="${selfCanonical}"`)
        ) {
          reciprocalOk = false;
          break;
        }
      }
      assert(
        reciprocalOk,
        `Blog page ${page} of "${locale}" emits strictly reciprocal hreflang links`
      );
    }

    assert(
      readHtml(builtBlogPath(locale, expectedPages + 1)) === null,
      `No blog page ${expectedPages + 1} exists for "${locale}"`
    );
  }
}

if (wantsJson) {
  console.log(
    JSON.stringify(
      {
        ok: !failed,
        checks,
        passed: checks - failures.length,
        failures,
      },
      null,
      2
    )
  );
  process.exit(failed ? 1 : 0);
}

if (!isQuiet) console.log('\n----------------------------------------');
if (failed) {
  console.error(`❌ Smoke test suite failed (${checks} checks).`);
  process.exit(1);
}
console.log(`🎉 All ${checks} smoke checks passed!`);

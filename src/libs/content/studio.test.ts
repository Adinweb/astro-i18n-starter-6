import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createStudioHandler } from '../../../scripts/lib/studio-api.mjs';
import { buildAllowListedCommand } from '../../../scripts/lib/studio/handlers-ops.mjs';
import { findUnsafeSvgReason, isSafeSvg } from '../../../scripts/lib/svg-sanitize.mjs';

const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..');

function copyDirRecursive(src: string, dest: string) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function createSandbox(tmpRoot: string) {
  fs.copyFileSync(path.join(repoRoot, 'app.config.json'), path.join(tmpRoot, 'app.config.json'));
  fs.copyFileSync(path.join(repoRoot, '.pages.yml'), path.join(tmpRoot, '.pages.yml'));
  fs.copyFileSync(path.join(repoRoot, 'package.json'), path.join(tmpRoot, 'package.json'));
  if (fs.existsSync(path.join(repoRoot, 'metadata.json'))) {
    fs.copyFileSync(path.join(repoRoot, 'metadata.json'), path.join(tmpRoot, 'metadata.json'));
  }

  const nmSrc = path.join(repoRoot, 'node_modules');
  const nmDest = path.join(tmpRoot, 'node_modules');
  if (fs.existsSync(nmSrc) && !fs.existsSync(nmDest)) {
    fs.symlinkSync(nmSrc, nmDest, 'dir');
  }

  copyDirRecursive(path.join(repoRoot, 'client'), path.join(tmpRoot, 'client'));
  // Ensure sandbox client/messages & client/navigation.ts match its synthetic ['en', 'fa'] locales regardless of live repo locales
  fs.writeFileSync(
    path.join(tmpRoot, 'client', 'navigation.ts'),
    'export const CLIENT_NAVIGATION_OVERRIDES = {};\n',
    'utf-8'
  );
  const sandboxClientMsgsDir = path.join(tmpRoot, 'client', 'messages');
  fs.rmSync(sandboxClientMsgsDir, { recursive: true, force: true });
  fs.mkdirSync(sandboxClientMsgsDir, { recursive: true });
  for (const loc of ['en', 'fa']) {
    fs.writeFileSync(path.join(sandboxClientMsgsDir, `${loc}.json`), '{}\n', 'utf-8');
  }
  fs.writeFileSync(
    path.join(tmpRoot, 'client', 'locales.json'),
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
  copyDirRecursive(path.join(repoRoot, 'messages'), path.join(tmpRoot, 'messages'));
  const sandboxHomeDir = path.join(tmpRoot, 'src/content/pages/home');
  fs.mkdirSync(sandboxHomeDir, { recursive: true });
  fs.writeFileSync(
    path.join(sandboxHomeDir, 'en.mdx'),
    '---\ntitle: "Home"\nslug: ""\ndescription: "Sandbox home page"\nhero: "none"\ncontainer: "canvas"\ndraft: false\n---\n\nSandbox home content.\n',
    'utf-8'
  );
  fs.writeFileSync(
    path.join(sandboxHomeDir, 'fa.mdx'),
    '---\ntitle: "خانه"\nslug: ""\ndescription: "صفحه اصلی آزمایشی"\nhero: "none"\ncontainer: "canvas"\ndraft: false\n---\n\nمحتوای آزمایشی.\n',
    'utf-8'
  );
  if (fs.existsSync(path.join(repoRoot, 'src/assets/content/pages/home'))) {
    copyDirRecursive(
      path.join(repoRoot, 'src/assets/content/pages/home'),
      path.join(tmpRoot, 'src/assets/content/pages/home')
    );
  }
  const sandboxBlogDir = path.join(tmpRoot, 'src/content/blog/sample-post');
  fs.mkdirSync(sandboxBlogDir, { recursive: true });
  fs.writeFileSync(
    path.join(sandboxBlogDir, 'en.mdx'),
    '---\ntitle: "Sample Post"\nslug: "sample-post"\ndescription: "Sandbox blog post"\npublishedAt: 2026-01-15\ndraft: false\n---\n\nSample post body.\n',
    'utf-8'
  );
  fs.writeFileSync(
    path.join(sandboxBlogDir, 'fa.mdx'),
    '---\ntitle: "پست نمونه"\nslug: "sample-post"\ndescription: "پست وبلاگ آزمایشی"\npublishedAt: 2026-01-15\ndraft: false\n---\n\nمتن نمونه.\n',
    'utf-8'
  );
  if (fs.existsSync(path.join(repoRoot, 'src/assets/content/blog'))) {
    copyDirRecursive(
      path.join(repoRoot, 'src/assets/content/blog'),
      path.join(tmpRoot, 'src/assets/content/blog')
    );
  }
  fs.mkdirSync(path.join(tmpRoot, 'src/components'), { recursive: true });
  copyDirRecursive(path.join(repoRoot, 'src/components'), path.join(tmpRoot, 'src/components'));
  copyDirRecursive(path.join(repoRoot, 'scripts'), path.join(tmpRoot, 'scripts'));
}

async function invokeStudio(
  handler: ReturnType<typeof createStudioHandler>,
  {
    method = 'GET',
    url = '/',
    originalUrl,
    headers: reqHeaders,
    body,
  }: {
    method?: string;
    url?: string;
    originalUrl?: string;
    headers?: Record<string, string>;
    body?: unknown;
  }
) {
  const req = new EventEmitter() as EventEmitter & {
    method: string;
    url: string;
    originalUrl?: string;
    headers?: Record<string, string>;
    destroy: () => void;
  };
  req.method = method;
  req.url = url;
  if (originalUrl !== undefined) req.originalUrl = originalUrl;
  if (reqHeaders !== undefined) req.headers = reqHeaders;
  req.destroy = () => {};

  const headers: Record<string, string> = {};
  let rawBody = '';
  const res = {
    statusCode: 200,
    setHeader(name: string, val: string) {
      headers[name.toLowerCase()] = val;
    },
    end(chunk = '') {
      rawBody += chunk;
    },
  };

  const pending = handler(req as never, res as never);
  queueMicrotask(() => {
    if (body !== undefined) {
      const text = typeof body === 'string' ? body : JSON.stringify(body);
      req.emit('data', Buffer.from(text, 'utf-8'));
    }
    req.emit('end');
  });
  await pending;

  return {
    status: res.statusCode,
    headers,
    text: rawBody,
    json: headers['content-type']?.includes('application/json') ? JSON.parse(rawBody) : null,
  };
}

describe('Dev Studio API & UI (studio-api.mjs / studio-ui.mjs)', () => {
  let tmpRoot: string;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-gui-'));
    createSandbox(tmpRoot);
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('redirects /__studio (preserving query) to /__studio/ and serves bilingual Studio HTML UI', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const redir = await invokeStudio(handler, {
      method: 'GET',
      url: '/?tab=cms',
      originalUrl: '/__studio?tab=cms',
    });
    expect(redir.status).toBe(302);
    expect(redir.headers.location).toBe('/__studio/?tab=cms');

    const html = await invokeStudio(handler, {
      method: 'GET',
      url: '/',
      originalUrl: '/__studio/',
    });
    expect(html.status).toBe(200);
    expect(html.headers['content-type']).toContain('text/html');
    expect(html.text).toContain('Astro Starter Studio');
    expect(html.text).toContain('api/site-apply');
    expect(html.text).toContain('api/content-type-save');
    expect(html.text).toContain('api/cms-save');
    expect(html.text).toContain('api/project-meta');
  });

  it('returns enriched workspace state with projectMeta, pagesYml, messages, 34 blocks, and collections', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });
    const res = await invokeStudio(handler, { method: 'GET', url: '/api/state' });

    expect(res.status).toBe(200);
    expect(res.json.ok).toBe(true);
    expect(res.json.sectionBlocks).toHaveLength(34);
    expect(res.json.blueprints.catalog).toBeDefined();
    expect(res.json.locales.locales).toEqual(['en', 'fa']);
    expect(res.json.projectMeta.packageJson.name).toBeDefined();
    expect(res.json.coreAndClientConfig).toBeDefined();
    expect(res.json.pagesYml.exists).toBe(true);
    expect(res.json.messages.coreByLocale.en).toBeDefined();
    expect(res.json.pages.some((p: { group: string }) => p.group === 'home')).toBe(true);
  });

  it('updates package.json, metadata.json, and allowlisted .env keys while rejecting unsafe URLs or names', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const okRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/project-meta',
      body: {
        packageJson: {
          name: 'acme-client-web',
          version: '2.1.0',
          description: 'Acme Corp multilingual site',
          author: 'Studio Agency',
        },
        metadataJson: {
          name: 'Acme Client Portal',
          description: 'Portal description',
        },
        env: {
          SITE_URL: 'https://acme.example.com',
          PUBLIC_CONTACT_API_URL: '/api/contact',
          SECRET_BYPASS_TEST: 'should-not-write',
        },
      },
    });
    expect(okRes.status).toBe(200);
    expect(okRes.json.updatedFiles).toEqual(['package.json', 'metadata.json', '.env']);

    const pkg = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'package.json'), 'utf-8'));
    expect(pkg.name).toBe('acme-client-web');
    expect(pkg.version).toBe('2.1.0');

    const envRaw = fs.readFileSync(path.join(tmpRoot, '.env'), 'utf-8');
    expect(envRaw).toContain('SITE_URL=https://acme.example.com');
    expect(envRaw).toContain('PUBLIC_CONTACT_API_URL=/api/contact');
    expect(envRaw).not.toContain('SECRET_BYPASS_TEST');

    const badPkg = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/project-meta',
      body: { packageJson: { name: 'Invalid UpperCase Name!' } },
    });
    expect(badPkg.status).toBe(400);

    const badEnv = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/project-meta',
      body: { env: { SITE_URL: 'javascript:alert(1)' } },
    });
    expect(badEnv.status).toBe(400);
  });

  it('keeps client/config.json and client/cms.json strictly isolated and validates flat business fields', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const cmsRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      body: {
        cms: {
          business: { legalName: 'CMS Only Legal Co', phone: '+98211234567' },
          ui: { topBanner: { enabled: true, messageByLocale: { en: 'CMS Promo' } } },
        },
      },
    });
    expect(cmsRes.status).toBe(200);
    expect(cmsRes.json.cmsOverrides.business.legalName).toBe('CMS Only Legal Co');

    const cfgRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          site: { name: 'Studio Verified Brand' },
          ui: { ctaPage: 'contact' },
          analytics: { ga4Id: 'G-TEST123456' },
        },
      },
    });
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.json.clientOverrides.site.name).toBe('Studio Verified Brand');
    // Must NOT leak cmsOverrides into client/config.json!
    expect(cfgRes.json.clientOverrides.business?.legalName).toBeUndefined();

    const badBiz = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: { patch: { business: { address: { streetAddress: 'Nested object not allowed' } } } },
    });
    expect(badBiz.status).toBe(400);

    const resetCms = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      body: { reset: true },
    });
    expect(resetCms.status).toBe(200);
    expect(resetCms.json.cmsOverrides).toEqual({});
  });

  it('creates, syncs to .pages.yml, and deletes custom schema-driven content types cleanly', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const createRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-type-save',
      body: {
        key: 'services',
        base: 'services',
        enabled: true,
        index: true,
        paginated: true,
        perPage: 6,
        labels: { en: 'Services', fa: 'خدمات' },
        card: { layout: 'grid', aspectRatio: 'video', badgeField: 'tier', badgeLimit: 2 },
        fields: [
          {
            name: 'tier',
            type: 'enum',
            options: ['starter', 'pro', 'enterprise'],
            required: true,
            showOnCard: 'badge',
            filter: { enabled: true, mode: 'single', param: 'tier' },
          },
        ],
      },
    });
    expect(createRes.status).toBe(200);
    expect(createRes.json.typeConfig.schemaDriven).toBe(true);
    expect(fs.existsSync(path.join(tmpRoot, 'src/content/services'))).toBe(true);
    const pagesYml = fs.readFileSync(path.join(tmpRoot, '.pages.yml'), 'utf-8');
    expect(pagesYml).toContain('name: services');

    const delRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-type-delete',
      body: { key: 'services', deleteFiles: true },
    });
    expect(delRes.status).toBe(200);
    expect(fs.existsSync(path.join(tmpRoot, 'src/content/services'))).toBe(false);
  }, 25000);

  it('reads, creates, and updates localized MDX entries via /api/content-entry', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // Create missing locale entry suggestion
    const getMissing = await invokeStudio(handler, {
      method: 'GET',
      url: '/api/content-entry?collection=pages&group=home&locale=de',
    });
    expect(getMissing.status).toBe(200);
    expect(getMissing.json.exists).toBe(false);
    expect(getMissing.json.frontmatter.slug).toBe('');

    // Save updated English home MDX
    const saveRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-entry',
      body: {
        collection: 'pages',
        group: 'home',
        locale: 'en',
        frontmatter: {
          title: 'Updated Home Title',
          slug: '',
          draft: false,
          hero: 'none',
          container: 'canvas',
        },
        body: '## Studio Updated Content\n\nClean static MDX.',
      },
    });
    expect(saveRes.status).toBe(200);
    const savedRaw = fs.readFileSync(path.join(tmpRoot, 'src/content/pages/home/en.mdx'), 'utf-8');
    expect(savedRaw).toContain('Updated Home Title');
    expect(savedRaw).toContain('## Studio Updated Content');

    const secRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/page-sections',
      body: {
        group: 'home',
        locale: 'en',
        hero: 'none',
        container: 'canvas',
        flushTop: true,
        sections: [{ block: 'LandingHeroSplit', props: { titleLead: 'Studio Built' } }],
      },
    });
    expect(secRes.status).toBe(200);
    expect(secRes.json.data.sections).toHaveLength(1);
    expect(secRes.json.data.sections[0].block).toBe('LandingHeroSplit');

    // Reject path traversal
    const badPath = await invokeStudio(handler, {
      method: 'GET',
      url: '/api/content-entry?collection=pages&group=../secret&locale=en',
    });
    expect(badPath.status).toBe(400);
  });

  it('updates locale metadata, compiles translation dictionary updates, and runs fixed i18n:add CLI', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const lmRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/locale-meta',
      body: { locale: 'fa', name: 'فارسی (ایران)', dir: 'rtl', htmlLang: 'fa-IR' },
    });
    expect(lmRes.status).toBe(200);
    expect(lmRes.json.meta.htmlLang).toBe('fa-IR');

    const cliAdd = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/run-cli',
      body: {
        action: 'i18n:add',
        payload: { category: 'custom', key: 'banner_note', translations: { en: 'Hello', fa: 'سلام' } },
      },
    });
    expect(cliAdd.status).toBe(200);

    const msgSave = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/messages-save',
      body: {
        updatesByLocale: { en: { custom_banner_note: 'Updated Hello' } },
      },
    });
    expect(msgSave.status).toBe(200);
    const enClient = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client/messages/en.json'), 'utf-8'));
    expect(enClient.custom_banner_note).toBe('Updated Hello');

    const addLangSpec = buildAllowListedCommand(
      'i18n:add-lang',
      {
        code: 'ar',
        name: 'العربية',
        dir: 'rtl',
        htmlLang: 'ar-SA',
        bodyPreset: 'noto-arabic',
        letterSpacing: 'zero',
        lineHeight: 1.8,
      },
      tmpRoot
    );
    expect('args' in addLangSpec).toBe(true);
    if ('args' in addLangSpec) {
      expect(addLangSpec.args).toContain('--html-lang=ar-SA');
      expect(addLangSpec.args).toContain('--body-font=noto-arabic');
      expect(addLangSpec.args).toContain('--letter-spacing=zero');
      expect(addLangSpec.args).toContain('--line-height=1.8');
    }
  }, 60000);

  it('uploads safe SVG logos, rejects SVG XSS scripts, and rejects disallowed CLI/traversal actions', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const svgB64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>').toString('base64');
    const logoRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/upload-logo',
      body: { variant: 'light', dataUrl: `data:image/svg+xml;base64,${svgB64}` },
    });
    expect(logoRes.status).toBe(200);
    expect(logoRes.json.assetPath).toBe('src/assets/brand/logo.svg');
    expect(logoRes.json.publicPath).toBe('src/assets/brand/logo.svg');
    expect(fs.existsSync(path.join(tmpRoot, 'src/assets/brand/logo.svg'))).toBe(true);

    const previewRes = await invokeStudio(handler, {
      method: 'GET',
      url: '/api/asset-preview?path=' + encodeURIComponent('src/assets/brand/logo.svg'),
    });
    expect(previewRes.status).toBe(200);

    const xssSvgB64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64');
    const badSvgRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/upload-logo',
      body: { variant: 'light', dataUrl: `data:image/svg+xml;base64,${xssSvgB64}` },
    });
    expect(badSvgRes.status).toBe(400);

    const badAction = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/run-cli',
      body: { action: 'rm -rf /' },
    });
    expect(badAction.status).toBe(400);
    expect(badAction.json.ok).toBe(false);

    const badKey = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/run-cli',
      body: { action: 'new:page', payload: { group: '../escape' } },
    });
    expect(badKey.status).toBe(400);
    expect(badKey.json.ok).toBe(false);
  });

  it('supports site:apply dry-run and full execution through /api/site-apply', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });
    const spec = {
      blueprint: 'catalog',
      site: { name: 'Bazar Tech', description: 'Modern hardware shop' },
      brand: { preset: 'amber' },
      pages: {
        about: {
          publish: true,
          nav: { icon: 'info' },
          locales: {
            en: { title: 'About Us', slug: 'about', draft: false },
            fa: { title: 'درباره ما', slug: 'درباره-ما', draft: false },
          },
        },
      },
    };

    const dry = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/site-apply',
      body: { spec, dryRun: true, skipAssets: true },
    });
    expect(dry.status).toBe(200);
    expect(dry.json.dryRun).toBe(true);
    expect(fs.existsSync(path.join(tmpRoot, 'src/content/pages/about/en.mdx'))).toBe(false);

    const applied = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/site-apply',
      body: { spec, dryRun: false, skipAssets: true },
    });
    expect(applied.status).toBe(200);
    expect(applied.json.ok).toBe(true);
    expect(fs.existsSync(path.join(tmpRoot, 'src/content/pages/about/en.mdx'))).toBe(true);
    expect(fs.existsSync(path.join(tmpRoot, 'src/content/products'))).toBe(true);
  }, 20000);

  it('serves syntactically valid Studio JS using spec.locale and spec.ui.homeSections', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });
    const html = await invokeStudio(handler, {
      method: 'GET',
      url: '/',
      originalUrl: '/__studio/',
    });
    expect(html.status).toBe(200);
    const match = html.text.match(/<script>([\s\S]*?)<\/script>/);
    expect(match).not.toBeNull();
    expect(() => new Function(match![1])).not.toThrow();
    const wizFn = match![1].slice(
      match![1].indexOf('function buildWizardSpec()'),
      match![1].indexOf('function updateChrome()')
    );
    expect(wizFn).toContain('locale: {');
    expect(wizFn).not.toContain('locales: {');
    expect(wizFn).toContain('nextUi.homeSections = wizardDraft.homeSections');
    expect(wizFn).toContain('spec.brand.radiusPreset');
    expect(wizFn).toContain('spec.brand.strictBrandColor');
    expect(wizFn).toContain('nextUi.headerVariant');
    expect(wizFn).toContain('nextUi.motionPreset');
    expect(match![1]).toContain("'content:new'");
  });

  it('forwards --slug:<locale> cleanly in new:page, new:post, and content:new and populates schema defaults', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const pageRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/run-cli',
      body: {
        action: 'new:page',
        payload: { group: 'careers', title: 'Careers', slug: 'join-us', locale: 'en', publish: true },
      },
    });
    expect(pageRes.status).toBe(200);
    const careersEn = fs.readFileSync(path.join(tmpRoot, 'src/content/pages/careers/en.mdx'), 'utf-8');
    expect(careersEn).toMatch(/slug:\s*["']?join-us["']?/);

    const postRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/run-cli',
      body: {
        action: 'new:post',
        payload: { group: 'launch-note', title: 'Launch', slug: 'custom-launch', locale: 'en', publish: true },
      },
    });
    expect(postRes.status).toBe(200);
    const postEn = fs.readFileSync(path.join(tmpRoot, 'src/content/blog/launch-note/en.mdx'), 'utf-8');
    expect(postEn).toMatch(/slug:\s*["']?custom-launch["']?/);

    const ctRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-type-save',
      body: {
        key: 'catalogs',
        base: 'catalogs',
        enabled: true,
        index: true,
        fields: [
          { name: 'tier', type: 'enum', options: ['basic', 'pro'], default: 'pro', required: true },
          { name: 'seats', type: 'number', default: '25', required: true },
          { name: 'featured', type: 'boolean', default: 'true', required: false },
        ],
      },
    });
    expect(ctRes.status).toBe(200);
    expect(ctRes.json.typeConfig.fields[1].default).toBe(25);
    expect(ctRes.json.typeConfig.fields[2].default).toBe(true);

    const entryCli = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/run-cli',
      body: {
        action: 'content:new',
        payload: {
          type: 'catalogs',
          group: 'enterprise-pack',
          title: 'Enterprise Pack',
          slug: 'enterprise-slug',
          desc: 'Custom package description',
          locale: 'en',
          publish: true,
        },
      },
    });
    expect(entryCli.status).toBe(200);
    const catEn = fs.readFileSync(path.join(tmpRoot, 'src/content/catalogs/enterprise-pack/en.mdx'), 'utf-8');
    expect(catEn).toMatch(/slug:\s*["']?enterprise-slug["']?/);
    expect(catEn).toMatch(/tier:\s*["']?pro["']?/);

    const missingDe = await invokeStudio(handler, {
      method: 'GET',
      url: '/api/content-entry?collection=catalogs&group=enterprise-pack&locale=de',
    });
    expect(missingDe.status).toBe(200);
    expect(missingDe.json.exists).toBe(false);
    expect(missingDe.json.frontmatter.tier).toBe('pro');
    expect(missingDe.json.frontmatter.seats).toBe(25);
  }, 30000);

  it('cleans empty optional navigation/banner fields and coerces CMS redirect/banner numeric types', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const cfgRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          site: { authors: { ali: { name: 'Ali' } } },
          ui: {
            navigation: {
              pages: [{ group: 'about', icon: '' }],
              footerColumns: [{ key: 'links', items: [{ group: '', href: '/custom/', label: 'Custom' }] }],
            },
            topBanner: {
              enabled: true,
              id: 'promo-1',
              icon: '',
              startsAt: '',
              endsAt: '',
              dismissTtlDays: '',
              dismissVersion: 2,
            },
          },
          redirects: [{ from: '/old-a', to: '/about/', status: '302' }],
        },
      },
    });
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.json.clientOverrides.ui.navigation.pages[0].icon).toBeUndefined();
    expect(cfgRes.json.clientOverrides.ui.navigation.footerColumns[0].items[0].group).toBeUndefined();
    expect(cfgRes.json.clientOverrides.redirects[0].status).toBe(302);

    const badAuthor = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: { patch: { site: { authors: { emptyAuth: { name: '' } } } } },
    });
    expect(badAuthor.status).toBe(400);

    const cmsRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      body: {
        cms: {
          business: { geo: { lat: '35.6892', lng: '51.3890' } },
          ui: { topBanner: { enabled: false, dismissTtlDays: '14', dismissVersion: '3' } },
          redirects: [{ from: '/legacy', to: '/', status: '301' }],
        },
      },
    });
    expect(cmsRes.status).toBe(200);
    expect(cmsRes.json.cmsOverrides.ui.topBanner.enabled).toBe(false);
    expect(cmsRes.json.cmsOverrides.ui.topBanner.dismissTtlDays).toBe(14);
    expect(cmsRes.json.cmsOverrides.ui.topBanner.dismissVersion).toBe(3);
    expect(cmsRes.json.cmsOverrides.business.geo).toEqual({ lat: 35.6892, lng: 51.389 });
    expect(cmsRes.json.cmsOverrides.redirects[0].status).toBe(301);

    const partialCmsGeo = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      body: { cms: { business: { geo: { lat: '35.6892', lng: '' } } } },
    });
    expect(partialCmsGeo.status).toBe(400);

    const blankCmsGeo = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      body: { cms: { business: { geo: { lat: '', lng: '' } } } },
    });
    expect(blankCmsGeo.status).toBe(200);
    expect(blankCmsGeo.json.cmsOverrides.business?.geo).toBeUndefined();
  });

  it('supports replace:true deletion in config-save while preserving content.types and enforcing strict schema rules', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // Seed a content type + two authors + localized names first
    await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-type-save',
      body: {
        key: 'services',
        base: 'services',
        enabled: true,
        index: true,
        fields: [{ name: 'price', type: 'number', min: 10, max: 500, required: true }],
      },
    });
    const seeded = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          site: {
            localizedNames: { en: 'Acme EN', de: 'Acme DE' },
            authors: { a1: { name: 'Alice' }, a2: { name: 'Bob' } },
          },
        },
      },
    });
    expect(seeded.status).toBe(200);

    // Replace config without author a2 and without empty localizedName de, omitting content -> preserves content.types!
    const replaced = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        replace: true,
        patch: {
          brand: {
            themeColor: '#123456',
            backgroundColor: '#ffffff',
            socialCardMode: 'default',
          },
          site: {
            localizedNames: { en: 'Acme EN', de: '' },
            authors: { a1: { name: 'Alice' } },
          },
        },
      },
    });
    expect(replaced.status).toBe(200);
    expect(replaced.json.clientOverrides.site.authors.a2).toBeUndefined();
    expect(replaced.json.clientOverrides.site.localizedNames?.de).toBeUndefined();
    expect(replaced.json.clientOverrides.brand.socialCardMode).toBe('default');
    expect(replaced.json.clientOverrides.content?.types?.services).toBeDefined();

    // Reject invalid config values matching src/libs/config/app.ts
    const badConfigs = [
      { brand: { themeColor: '' } },
      { brand: { backgroundColor: 'not-hex' } },
      { brand: { socialCardMode: 'invalid-mode' } },
      { ui: { navbar: { initialTopOffset: 999 } } },
      { ui: { motion: { revealDurationMs: 50 } } },
      { business: { geo: { lat: 120, lng: 50 } } },
      { business: { geo: { lat: 35.7, lng: '' } } },
      { business: { geo: { lat: '', lng: 51.4 } } },
      { ui: { topBanner: { startsAt: '2026-05-01T00:00:00Z', endsAt: '2026-04-01T00:00:00Z' } } },
      { ui: { topBanner: { items: [{ id: 'p', ctaHref: 'javascript:alert(1)' }] } } },
      { ui: { quickContact: { channels: ['telegram', 'icq'] } } },
      { api: { redirects: { contact: 'javascript:alert(1)' } } },
      { social: { github: 'notaurl' } },
    ];
    for (const patch of badConfigs) {
      const res = await invokeStudio(handler, {
        method: 'POST',
        url: '/api/config-save',
        body: { patch },
      });
      expect(res.status).toBe(400);
    }

    // Saving schema defaults / cleared optional fields must not leak keys into sparse client/config.json
    const sparseClean = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        replace: true,
        patch: {
          site: {
            robotsPolicy: 'index',
            localizedNames: { en: '' },
            authors: {},
          },
          brand: {
            ogFontPath: '',
          },
          ui: {
            topBanner: {
              dismissMode: 'session',
              dismissVersion: 1,
            },
            quickContact: {
              enabled: true,
              mobileOnly: true,
              channels: ['phone', 'whatsapp', 'telegram'],
            },
          },
          analytics: {
            ga4Id: '',
            plausibleSrc: 'https://plausible.io/js/script.js',
            consentMode: false,
            requireConsent: true,
            allowCookielessWithoutBanner: false,
          },
          api: {
            redirects: { contact: '', newsletter: '' },
          },
        },
      },
    });
    expect(sparseClean.status).toBe(200);
    expect(sparseClean.json.clientOverrides.site).toBeUndefined();
    expect(sparseClean.json.clientOverrides.brand).toBeUndefined();
    expect(sparseClean.json.clientOverrides.ui).toBeUndefined();
    expect(sparseClean.json.clientOverrides.analytics).toBeUndefined();
    expect(sparseClean.json.clientOverrides.api).toBeUndefined();
  }, 20_000);

  it('enforces custom field bounds/options on content-type-save and content-entry', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const badCt = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-type-save',
      body: {
        key: 'badtype',
        base: 'badtype',
        fields: [{ name: 'score', type: 'number', min: 100, max: 10 }],
      },
    });
    expect(badCt.status).toBe(400);

    const badEnum = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-type-save',
      body: {
        key: 'badtype',
        base: 'badtype',
        fields: [{ name: 'tier', type: 'enum', options: ['a', 'b'], default: 'c' }],
      },
    });
    expect(badEnum.status).toBe(400);

    const goodCt = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-type-save',
      body: {
        key: 'offers',
        base: 'offers',
        enabled: true,
        index: true,
        card: { layout: 'grid', badgeLimit: 2 },
        search: { enabled: true, fields: ['title'], placeholder: { en: 'Search offers...' } },
        fields: [
          {
            name: 'discount',
            type: 'number',
            min: 0,
            max: 100,
            required: true,
            filter: { enabled: true, mode: 'multi', labels: { en: 'Discount' }, allLabel: { en: 'All' } },
          },
          { name: 'deadline', type: 'date', required: false },
          { name: 'externalUrl', type: 'url', required: false },
        ],
      },
    });
    expect(goodCt.status).toBe(200);
    expect(goodCt.json.typeConfig.fields[0].min).toBe(0);
    expect(goodCt.json.typeConfig.fields[0].max).toBe(100);
    expect(goodCt.json.typeConfig.search.placeholder.en).toBe('Search offers...');

    // Missing required custom field
    const missingReq = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-entry',
      body: {
        collection: 'offers',
        group: 'spring-sale',
        locale: 'en',
        frontmatter: { title: 'Spring Sale', slug: 'spring-sale', draft: false },
        body: 'Details',
      },
    });
    expect(missingReq.status).toBe(400);

    // Out-of-bounds number field
    const outOfRange = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-entry',
      body: {
        collection: 'offers',
        group: 'spring-sale',
        locale: 'en',
        frontmatter: { title: 'Spring Sale', slug: 'spring-sale', discount: 150 },
        body: 'Details',
      },
    });
    expect(outOfRange.status).toBe(400);

    // Invalid URL & invalid date
    const badDate = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-entry',
      body: {
        collection: 'offers',
        group: 'spring-sale',
        locale: 'en',
        frontmatter: { title: 'Spring Sale', slug: 'spring-sale', discount: 0, deadline: 'not-a-date' },
        body: 'Details',
      },
    });
    expect(badDate.status).toBe(400);

    // Valid numeric 0 passes required + min:0 check
    const validZero = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-entry',
      body: {
        collection: 'offers',
        group: 'spring-sale',
        locale: 'en',
        frontmatter: {
          title: 'Spring Sale',
          slug: 'spring-sale',
          discount: 0,
          deadline: '2026-12-31',
          externalUrl: 'https://example.com/offer',
        },
        body: 'Details',
      },
    });
    expect(validZero.status).toBe(200);
  }, 20_000);

  it('serves updated Studio UI with valid JS, accurate palette swatches, block surfaces, and replace:true', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });
    const stateRes = await invokeStudio(handler, { method: 'GET', url: '/api/state' });
    expect(stateRes.status).toBe(200);
    expect(Array.isArray(stateRes.json.registeredTemplates)).toBe(true);
    expect(stateRes.json.sectionBlocks.some((b: any) => b.name === 'FaqAccordion' && Array.isArray(b.props))).toBe(true);

    const html = await invokeStudio(handler, { method: 'GET', url: '/', originalUrl: '/__studio/' });
    expect(html.status).toBe(200);
    const script = html.text.match(/<script>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('p.primary');
    expect(script).not.toContain('p.themeColor');
    expect(script).toContain('replace: true');
    expect(script).toContain('skipAssets: Boolean(wizardDraft.skipAssets)');
    expect(script).toContain('registeredTemplates');
    expect(script).toContain("['default', 'surface', 'subtle']");
    expect(html.text).toContain('ui-health-badge');
    expect(script).toContain('api/health');
    expect(script).toContain('requireConsent');
  });

  it('computes live workspace health diagnostics via GET /api/health', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });
    const healthRes = await invokeStudio(handler, { method: 'GET', url: '/api/health' });
    expect(healthRes.status).toBe(200);
    expect(healthRes.json.ok).toBe(true);
    expect(['ok', 'warn', 'error']).toContain(healthRes.json.status);
    expect(healthRes.json.summary).toBeDefined();
    expect(typeof healthRes.json.summary.errors).toBe('number');
    expect(typeof healthRes.json.summary.warnings).toBe('number');
    expect(typeof healthRes.json.summary.passed).toBe('number');
    expect(Array.isArray(healthRes.json.checks)).toBe(true);
    expect(healthRes.json.checks.length).toBeGreaterThan(0);
    expect(
      healthRes.json.checks.every(
        (c: { level: string; message: string; tab: string }) =>
          ['ok', 'warn', 'error'].includes(c.level) && typeof c.message === 'string' && typeof c.tab === 'string'
      )
    ).toBe(true);
    expect(healthRes.json.checks.some((c: { tab: string }) => c.tab === 'i18n')).toBe(true);
  });

  it('supports tree menus with unique IDs, dropdown/list display modes, slots, and transient cleanup in Studio API & UI', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const stateRes = await invokeStudio(handler, { method: 'GET', url: '/api/state' });
    expect(stateRes.status).toBe(200);
    expect(Array.isArray(stateRes.json.availableIcons)).toBe(true);
    expect(stateRes.json.availableIcons).toContain('home');

    const html = await invokeStudio(handler, { method: 'GET', url: '/', originalUrl: '/__studio/' });
    expect(html.status).toBe(200);
    const script = html.text.match(/<script>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('resolveMenuNodeRef');
    expect(script).toContain('ui.navigation.menus');
    expect(script).toContain('ui.navigation.slots');
    expect(script).toContain('headerDisplayMode');
    expect(script).toContain('drawerDisplayMode');
    expect(script).toContain('footerDisplayMode');
    expect(script).toContain('data-slot-footer-mode');
    expect(script).toContain('data-menu-copy-mode');
    expect(script).toContain('<NavMenu menuId=');

    const saveRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: {
            navigation: {
              menus: [
                {
                  id: 'main-nav',
                  title: 'Main Nav',
                  titles: { en: 'Main Nav', fa: 'منوی اصلی' },
                  displayMode: 'dropdown',
                  items: [
                    { group: 'home', icon: 'home', _targetType: 'group' },
                    {
                      id: 'products',
                      label: 'Products',
                      _targetType: 'branch',
                      childrenDisplay: 'list',
                      children: [
                        {
                          href: '/blog/',
                          label: 'Blog Updates',
                          _targetType: 'href',
                          childrenDisplay: 'inherit',
                        },
                      ],
                    },
                  ],
                },
                {
                  id: 'company-nav',
                  title: 'Company Nav',
                  displayMode: 'list',
                  items: [{ group: 'about' }],
                },
              ],
              slots: {
                header: 'main-nav',
                headerDisplayMode: 'dropdown',
                drawer: 'main-nav',
                drawerDisplayMode: 'list',
                footer: [
                  { id: 'main-nav', displayMode: 'list' },
                  { id: 'company-nav', displayMode: 'inherit' },
                ],
                footerMode: 'replace',
                footerDisplayMode: 'inherit',
              },
            },
          },
        },
      },
    });
    expect(saveRes.status).toBe(200);
    const savedMenus = saveRes.json.clientOverrides.ui.navigation.menus;
    expect(savedMenus).toHaveLength(2);
    expect(savedMenus[0].id).toBe('main-nav');
    expect(savedMenus[0].items[0]._targetType).toBeUndefined();
    expect(savedMenus[0].items[1].childrenDisplay).toBe('list');
    expect(savedMenus[0].items[1].children[0].childrenDisplay).toBeUndefined();
    expect(saveRes.json.clientOverrides.ui.navigation.slots).toEqual({
      header: 'main-nav',
      headerDisplayMode: 'dropdown',
      drawer: 'main-nav',
      drawerDisplayMode: 'list',
      footer: [{ id: 'main-nav', displayMode: 'list' }, 'company-nav'],
      footerMode: 'replace',
    });

    // Reject invalid slot displayMode
    const badSlotMode = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: {
            navigation: {
              slots: {
                headerDisplayMode: 'mega-grid',
              },
            },
          },
        },
      },
    });
    expect(badSlotMode.status).toBe(400);

    // Reject duplicate menu IDs
    const dupRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: {
            navigation: {
              menus: [
                { id: 'dup-id', items: [{ group: 'home' }] },
                { id: 'dup-id', items: [{ href: '/about/' }] },
              ],
            },
          },
        },
      },
    });
    expect(dupRes.status).toBe(400);

    // Reject unsafe protocol href in nested child
    const unsafeRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: {
            navigation: {
              menus: [
                {
                  id: 'xss-test',
                  items: [{ id: 'root', label: 'Root', children: [{ href: 'javascript:alert(1)' }] }],
                },
              ],
            },
          },
        },
      },
    });
    expect(unsafeRes.status).toBe(400);
  });

  it('lists assets, serves confined asset previews safely, and sanitizes uploaded assets', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // Upload a tiny 1x1 PNG
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const uploadPng = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/upload-asset',
      body: { filename: 'Hero Banner!.png', dataUrl: `data:image/png;base64,${pngBase64}` },
    });
    expect(uploadPng.status).toBe(200);
    expect(uploadPng.json.assetPath).toBe('src/assets/uploads/hero-banner.png');
    expect(uploadPng.json.publicPath).toBe('src/assets/uploads/hero-banner.png');
    expect(fs.existsSync(path.join(tmpRoot, 'src/assets/uploads/hero-banner.png'))).toBe(true);

    // Upload safe SVG
    const svgClean = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>').toString('base64');
    const uploadSvg = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/upload-asset',
      body: { filename: 'badge.svg', dataUrl: `data:image/svg+xml;base64,${svgClean}` },
    });
    expect(uploadSvg.status).toBe(200);
    expect(uploadSvg.json.assetPath).toBe('src/assets/uploads/badge.svg');
    expect(uploadSvg.json.publicPath).toBe('src/assets/uploads/badge.svg');

    // Reject malicious SVG with <script>
    const svgXss = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64');
    const badSvg = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/upload-asset',
      body: { filename: 'evil.svg', dataUrl: `data:image/svg+xml;base64,${svgXss}` },
    });
    expect(badSvg.status).toBe(400);

    // List assets
    const listRes = await invokeStudio(handler, { method: 'GET', url: '/api/assets' });
    expect(listRes.status).toBe(200);
    expect(listRes.json.assets.some((a: { path: string }) => a.path === 'src/assets/uploads/hero-banner.png')).toBe(true);
    expect(listRes.json.assets.some((a: { path: string }) => a.path === 'src/assets/uploads/badge.svg')).toBe(true);

    // Preview SVG & PNG
    const prevSvg = await invokeStudio(handler, {
      method: 'GET',
      url: '/api/asset-preview?path=src%2Fassets%2Fuploads%2Fbadge.svg',
    });
    expect(prevSvg.status).toBe(200);
    expect(prevSvg.text).toContain('<circle');

    // Reject path traversal
    const traversal = await invokeStudio(handler, {
      method: 'GET',
      url: '/api/asset-preview?path=%2F..%2Fpackage.json',
    });
    expect(traversal.status).toBe(400);
  });

  it('exports/imports portable client bundles and exposes upgraded Studio UI tools cleanly', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const expRes = await invokeStudio(handler, { method: 'GET', url: '/api/client-bundle' });
    expect(expRes.status).toBe(200);
    expect(expRes.json.bundle.locales).toBeDefined();
    expect(expRes.json.bundle.config).toBeDefined();
    expect(expRes.json.bundle.cms).toBeDefined();
    expect(expRes.json.bundle.messages).toBeDefined();

    const importedBundle = {
      ...expRes.json.bundle,
      config: {
        ...expRes.json.bundle.config,
        site: { ...(expRes.json.bundle.config.site || {}), shortName: 'BundleBrand' },
      },
      cms: {
        ...expRes.json.bundle.cms,
        business: { ...((expRes.json.bundle.cms || {}).business || {}), phone: '+1-555-0199' },
      },
      messages: {
        ...expRes.json.bundle.messages,
        en: {
          ...(expRes.json.bundle.messages.en || {}),
          custom_bundle_key: 'Imported Text',
          items_count: [
            {
              declarations: ['input n'],
              selectors: ['n'],
              match: { 'n=one': '1 item', 'n=*': '{n} items' },
            },
          ],
        },
      },
    };
    const impRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/client-bundle',
      body: { bundle: importedBundle },
    });
    expect(impRes.status).toBe(200);
    expect(impRes.json.ok).toBe(true);

    const stateAfter = await invokeStudio(handler, { method: 'GET', url: '/api/state' });
    expect(stateAfter.json.config.site.shortName).toBe('BundleBrand');
    expect(stateAfter.json.cmsOverrides.business.phone).toBe('+1-555-0199');
    expect(stateAfter.json.messages.clientByLocale.en.custom_bundle_key).toBe('Imported Text');

    // Reject invalid bundle payload
    const badBundle = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/client-bundle',
      body: {
        bundle: {
          locales: { defaultLocale: 'xx', locales: ['en'] },
        },
      },
    });
    expect(badBundle.status).toBe(400);

    // Check upgraded Studio HTML/JS parses and contains new productivity controls
    const html = await invokeStudio(handler, { method: 'GET', url: '/', originalUrl: '/__studio/' });
    expect(html.status).toBe(200);
    expect(html.text).toContain('preview-iframe');
    expect(html.text).toContain('btn-media');
    const script = html.text.match(/<script>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('hasAnyDirty');
    expect(script).toContain('DRAFT_RESETTING_CLI_ACTIONS');
    expect(script).toContain('data-menu-collapse');
    expect(script).toContain('data-pick-icon');
    expect(script).toContain('data-pick-asset');
    expect(script).toContain('menuJson');
    expect(script).toContain('clientBundle');
    expect(script).toContain('toggle-entry-ref');
    expect(script).toContain('toggle-entry-preview');
    expect(script).toContain('data-cli="preflight"');
    expect(script).toContain('X-Studio-Token');
  }, 20_000);

  it('enforces Studio HTTP Origin, Sec-Fetch-Site, Content-Type, CSRF token, aistudio asset exclusion, and deep SVG sanitization', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // Exclude public/assets/aistudio from listed Studio assets
    const aistudioDir = path.join(tmpRoot, 'public', 'assets', 'aistudio');
    fs.mkdirSync(aistudioDir, { recursive: true });
    fs.writeFileSync(path.join(aistudioDir, 'scratch.png'), Buffer.from('fake'));
    const assetsRes = await invokeStudio(handler, { method: 'GET', url: '/api/assets' });
    expect(assetsRes.status).toBe(200);
    expect(
      assetsRes.json.assets.some((a: { path: string }) => a.path.includes('/assets/aistudio/'))
    ).toBe(false);

    // Extract CSRF token from rendered Studio HTML
    const uiRes = await invokeStudio(handler, {
      method: 'GET',
      url: '/',
      originalUrl: '/__studio/',
      headers: { host: 'localhost:3000', 'sec-fetch-site': 'same-origin' },
    });
    expect(uiRes.status).toBe(200);
    const bootMatch = uiRes.text.match(/const BOOT = (\{[^;\n]+\});/);
    expect(bootMatch).not.toBeNull();
    const bootJson = JSON.parse(bootMatch![1]);
    expect(typeof bootJson.csrfToken).toBe('string');
    expect(bootJson.csrfToken.length).toBeGreaterThanOrEqual(32);

    // Reject cross-site Sec-Fetch-Site
    const crossSite = await invokeStudio(handler, {
      method: 'GET',
      url: '/api/state',
      headers: { host: 'localhost:3000', 'sec-fetch-site': 'cross-site' },
    });
    expect(crossSite.status).toBe(403);

    // Reject mismatched Origin
    const badOrigin = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      headers: {
        host: 'localhost:3000',
        origin: 'https://evil.example',
        'content-type': 'application/json',
        'x-studio-token': bootJson.csrfToken,
      },
      body: { reset: true },
    });
    expect(badOrigin.status).toBe(403);

    // Reject non-JSON Content-Type
    const badType = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'content-type': 'text/plain',
        'x-studio-token': bootJson.csrfToken,
      },
      body: { reset: true },
    });
    expect(badType.status).toBe(415);

    // Reject missing/wrong CSRF token
    const badToken = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
        'x-studio-token': 'wrong-token',
      },
      body: { reset: true },
    });
    expect(badToken.status).toBe(403);

    // Accept valid same-origin request with CSRF token + JSON Content-Type
    const validPost = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        'x-studio-token': bootJson.csrfToken,
      },
      body: { reset: true },
    });
    expect(validPost.status).toBe(200);

    // Allow iframe embedding GET /__studio/ from cross-site parent and reverse-proxied X-Forwarded-Host API calls
    const iframeHtml = await invokeStudio(handler, {
      method: 'GET',
      url: '/',
      originalUrl: '/__studio/',
      headers: {
        host: '127.0.0.1:3000',
        'sec-fetch-site': 'cross-site',
        referer: 'https://aistudio.google.com/',
      },
    });
    expect(iframeHtml.status).toBe(200);

    const proxiedPost = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      headers: {
        host: '127.0.0.1:3000',
        'x-forwarded-host': 'preview.example.run.app',
        origin: 'https://preview.example.run.app',
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        'x-studio-token': bootJson.csrfToken,
      },
      body: { reset: true },
    });
    expect(proxiedPost.status).toBe(200);

    // Verify shared SVG sanitizer blocks entity obfuscation, SMIL animate, external <use>, and CSS @import
    expect(isSafeSvg('<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>')).toBe(true);
    expect(
      findUnsafeSvgReason('<svg><a href="j&#x61;vascript:alert(1)"><rect width="10" height="10"/></a></svg>')
    ).toBeTruthy();
    expect(
      findUnsafeSvgReason('<svg><animate attributeName="href" values="javascript:alert(1)"/></svg>')
    ).toBeTruthy();
    expect(
      findUnsafeSvgReason('<svg><use href="https://evil.example/sprite.svg#icon"/></svg>')
    ).toBeTruthy();
    expect(
      isSafeSvg('<svg><defs><circle id="dot" r="2"/></defs><use href="#dot"/></svg>')
    ).toBe(true);
    expect(
      findUnsafeSvgReason('<svg><style>@import url("https://evil.example/a.css");</style></svg>')
    ).toBeTruthy();
  });

  it('supports confined asset deletion under src/assets/uploads, collection templates metadata, and full social health warnings', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // 1. Upload an SVG asset and delete it safely via /api/delete-asset
    const svgBase64 = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/></svg>').toString('base64');
    const upRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/upload-asset',
      body: { filename: 'sample-card.svg', dataUrl: `data:image/svg+xml;base64,${svgBase64}` },
    });
    expect(upRes.status).toBe(200);
    expect(upRes.json.assetPath).toBe('src/assets/uploads/sample-card.svg');
    expect(fs.existsSync(path.join(tmpRoot, 'src/assets/uploads/sample-card.svg'))).toBe(true);

    const badDel = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/delete-asset',
      body: { path: 'src/assets/uploads/../../app.config.json' },
    });
    expect(badDel.status).toBe(400);

    const nonUploadDel = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/delete-asset',
      body: { path: '/og-default.png' },
    });
    expect(nonUploadDel.status).toBe(400);

    const delRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/delete-asset',
      body: { path: 'src/assets/uploads/sample-card.svg' },
    });
    expect(delRes.status).toBe(200);
    expect(delRes.json.deleted).toBe('src/assets/uploads/sample-card.svg');
    expect(fs.existsSync(path.join(tmpRoot, 'src/assets/uploads/sample-card.svg'))).toBe(false);

    // 2. Expose CLIENT_COLLECTION_TEMPLATES keys including collection:entry style keys
    fs.writeFileSync(
      path.join(tmpRoot, 'client/templates/index.ts'),
      `export const CLIENT_PAGE_TEMPLATES = { customLanding: null };\nexport const CLIENT_COLLECTION_TEMPLATES = { 'blog:entry': null, caseStudy: null };\n`,
      'utf-8'
    );
    const stateRes = await invokeStudio(handler, { method: 'GET', url: '/api/state' });
    expect(stateRes.status).toBe(200);
    expect(stateRes.json.registeredTemplates).toEqual(['customLanding']);
    expect(stateRes.json.registeredCollectionTemplates).toEqual(['blog:entry', 'caseStudy']);

    // 3. Flag placeholder social URLs beyond github
    await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          social: {
            github: 'https://github.com/acme-client',
            instagram: 'https://instagram.com',
            telegram: 'https://t.me/',
          },
        },
      },
    });
    const healthRes = await invokeStudio(handler, { method: 'GET', url: '/api/health' });
    expect(healthRes.status).toBe(200);
    const checkMessages = healthRes.json.checks.map((c: { message: string }) => c.message);
    expect(checkMessages.some((msg: string) => msg.includes('social.instagram'))).toBe(true);
    expect(checkMessages.some((msg: string) => msg.includes('social.telegram'))).toBe(true);
    expect(checkMessages.some((msg: string) => msg.includes('social.github'))).toBe(false);
  });

  it('exposes arraySchemas in /api/state, renders valid studio-ui script, flags section/upload/slug health issues, and scopes audit-i18n & doctor checks', async () => {
    const { execFileSync } = await import('node:child_process');
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // 1. /api/state exposes AST-extracted arraySchemas
    const stateRes = await invokeStudio(handler, { method: 'GET', url: '/api/state' });
    expect(stateRes.status).toBe(200);
    const faqBlock = stateRes.json.sectionBlocks.find((b: { name: string }) => b.name === 'FaqAccordion');
    const pricingBlock = stateRes.json.sectionBlocks.find((b: { name: string }) => b.name === 'PricingSection');
    const teamBlock = stateRes.json.sectionBlocks.find((b: { name: string }) => b.name === 'TeamSection');
    expect(faqBlock?.arraySchemas?.items?.kind).toBe('object[]');
    expect(pricingBlock?.arraySchemas?.tiers?.fields?.some((f: { name: string }) => f.name === 'cta')).toBe(true);
    expect(teamBlock?.arraySchemas?.members?.fields?.find((f: { name: string }) => f.name === 'avatar')?.isImage).toBe(true);

    // 2. Studio HTML renders syntactically valid inline <script> with repeater, toolbar, preview & wizard health strip
    const uiRes = await invokeStudio(handler, { method: 'GET', url: '/' });
    expect(uiRes.status).toBe(200);
    const html = uiRes.text || '';
    const scriptMatches = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)];
    expect(scriptMatches.length).toBeGreaterThanOrEqual(1);
    for (const m of scriptMatches) {
      expect(() => new Function(m[1])).not.toThrow();
    }
    expect(html).toContain('secItem:');
    expect(html).toContain('data-sec-arr-add');
    expect(html).toContain('parentModal');
    expect(html).toContain('data-preview-url');
    expect(html).toContain('data-mdx-fmt');
    expect(html).toContain('entry:mdx-body');
    expect(html).toContain('wiz-health-strip');

    // 3. Health diagnostics catch broken parallaxImage, unoptimized public/uploads raster, and placeholder slug
    await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: {
            homeSections: [
              { block: 'ParallaxSection', props: { title: 'Hero', parallaxImage: '/missing-parallax.jpg' } },
            ],
          },
        },
      },
    });
    fs.mkdirSync(path.join(tmpRoot, 'public/uploads'), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, 'public/uploads/heavy-banner.png'), 'png-bytes');
    const sampleBlogDir = path.join(tmpRoot, 'src/content/blog/demo-placeholder');
    fs.mkdirSync(sampleBlogDir, { recursive: true });
    fs.writeFileSync(
      path.join(sampleBlogDir, 'en.mdx'),
      `---\ntitle: "Demo Post"\nslug: "demo-placeholder-en"\ndescription: "Desc"\npublishedAt: 2026-06-01\ndraft: false\nsections:\n  - block: TeamSection\n    props:\n      members:\n        - name: "Sara"\n          avatar: "./missing-avatar.jpg"\n---\n\nBody.\n`,
      'utf-8'
    );

    const healthRes = await invokeStudio(handler, { method: 'GET', url: '/api/health' });
    expect(healthRes.status).toBe(200);
    const checks = healthRes.json.checks as Array<{ message: string; level: string }>;
    const msgs = checks.map((c) => c.message);
    expect(checks.some((c) => c.message.includes('/missing-parallax.jpg') && c.level === 'error')).toBe(true);
    expect(
      checks.some(
        (c) =>
          (c.message.includes('public/uploads/heavy-banner.png') || c.message.includes('public/uploads/')) &&
          c.level === 'error'
      )
    ).toBe(true);
    expect(msgs.some((m: string) => m.includes('demo-placeholder') || m.toLowerCase().includes('placeholder'))).toBe(true);

    // 4. doctor.mjs --json catches broken section asset in config & frontmatter as hard errors
    let doctorJson: { findings?: Array<{ title: string; level: string }> } = {};
    try {
      const out = execFileSync(process.execPath, [path.join(tmpRoot, 'scripts/doctor.mjs'), '--json'], {
        cwd: tmpRoot,
        encoding: 'utf-8',
      });
      doctorJson = JSON.parse(out);
    } catch (err: any) {
      doctorJson = JSON.parse(err.stdout || '{}');
    }
    const doctorFindings = doctorJson.findings || [];
    expect(doctorFindings.some((f) => f.title.includes('/missing-parallax.jpg') && f.level === 'error')).toBe(true);
    expect(doctorFindings.some((f) => f.title.includes('./missing-avatar.jpg'))).toBe(true);
    expect(
      doctorFindings.some(
        (f) => f.title.includes('public/uploads/') && f.title.includes('src/assets/') && f.level === 'error'
      )
    ).toBe(true);

    // 4b. audit-i18n.mjs --json also fails hard on disallowed public/* images & root-relative refs with src/assets/* suggestion
    let assetAuditJson: { ok?: boolean; errors?: string[] } = {};
    try {
      execFileSync(process.execPath, [path.join(tmpRoot, 'scripts/audit-i18n.mjs'), '--json'], {
        cwd: tmpRoot,
        encoding: 'utf-8',
      });
    } catch (err: any) {
      assetAuditJson = JSON.parse(err.stdout || '{}');
    }
    expect(assetAuditJson.ok).toBe(false);
    expect(
      assetAuditJson.errors?.some(
        (e) => e.includes('public/uploads/heavy-banner.png') && e.includes('src/assets/uploads/heavy-banner.png')
      )
    ).toBe(true);
    expect(assetAuditJson.errors?.some((e) => e.includes('/missing-parallax.jpg'))).toBe(true);

    // Clean up disallowed test image & config before isolating audit-i18n `m.foo()` scoping check
    fs.rmSync(path.join(tmpRoot, 'public/uploads'), { recursive: true, force: true });
    fs.rmSync(sampleBlogDir, { recursive: true, force: true });
    await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: { patch: { ui: { homeSections: [] } } },
    });

    // 5. audit-i18n.mjs ignores local `m.foo()` without `paraglide/messages` import, and catches undefined `m.*()` when imported
    const cleanHelperFile = path.join(tmpRoot, 'src/local-m-var.ts');
    fs.writeFileSync(cleanHelperFile, 'export function f(m: { bogusKey(): string }) { return m.bogusKey(); }\n', 'utf-8');
    const cleanAudit = execFileSync(process.execPath, [path.join(tmpRoot, 'scripts/audit-i18n.mjs'), '--json'], {
      cwd: tmpRoot,
      encoding: 'utf-8',
    });
    const cleanAuditJson = JSON.parse(cleanAudit);
    expect(cleanAuditJson.ok).toBe(true);
    expect(cleanAuditJson.errors.some((e: string) => e.includes('bogusKey'))).toBe(false);

    const realImportFile = path.join(tmpRoot, 'src/real-paraglide.ts');
    fs.writeFileSync(
      realImportFile,
      `import * as msgNs from './paraglide/messages';\nexport const x = msgNs.${'missing_audit_test_key'}({});\n`,
      'utf-8'
    );
    let failAuditJson: { ok?: boolean; errors?: string[] } = {};
    try {
      execFileSync(process.execPath, [path.join(tmpRoot, 'scripts/audit-i18n.mjs'), '--json'], {
        cwd: tmpRoot,
        encoding: 'utf-8',
      });
    } catch (err: any) {
      failAuditJson = JSON.parse(err.stdout || '{}');
    }
    expect(failAuditJson.ok).toBe(false);
    expect(failAuditJson.errors?.some((e) => e.includes('missing_audit_test_key'))).toBe(true);
  }, 20000);

  it('persists and strips per-entry noindex via /api/content-entry and exposes Studio noindex + Jalali helpers', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const saveNoindex = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-entry',
      body: {
        collection: 'pages',
        group: 'campaign-landing',
        locale: 'en',
        frontmatter: {
          title: 'Private Campaign',
          slug: 'campaign-landing',
          description: 'Unindexed campaign page',
          draft: false,
          noindex: true,
        },
        body: '\n# Private Campaign\n\nCampaign body.\n',
      },
    });
    expect(saveNoindex.status).toBe(200);
    const mdxPath = path.join(tmpRoot, 'src/content/pages/campaign-landing/en.mdx');
    expect(fs.readFileSync(mdxPath, 'utf-8')).toContain('noindex: true');

    const stateWithNoindex = await invokeStudio(handler, { method: 'GET', url: '/api/state' });
    expect(stateWithNoindex.status).toBe(200);
    const campGroup = stateWithNoindex.json.pages?.find(
      (g: { group: string }) => g.group === 'campaign-landing'
    );
    expect(campGroup?.locales?.en?.noindex).toBe(true);

    const saveIndexed = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-entry',
      body: {
        collection: 'pages',
        group: 'campaign-landing',
        locale: 'en',
        frontmatter: {
          title: 'Public Campaign',
          slug: 'campaign-landing',
          description: 'Indexed campaign page',
          draft: false,
          noindex: false,
        },
        body: '\n# Public Campaign\n\nCampaign body.\n',
      },
    });
    expect(saveIndexed.status).toBe(200);
    expect(fs.readFileSync(mdxPath, 'utf-8')).not.toContain('noindex:');

    const uiRes = await invokeStudio(handler, { method: 'GET', url: '/' });
    expect(uiRes.status).toBe(200);
    const html = uiRes.text || '';
    expect(html).toContain('data-efm-bool="noindex"');
    expect(html).toContain('info.noindex');
    expect(html).toContain('data-efm-jalali');

    const scriptMatch = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/);
    expect(scriptMatch).toBeTruthy();
    const jalaliBlockMatch = scriptMatch![1].match(
      /function normalizeDateDigits[\s\S]*?function renderJalaliHelperInput/
    );
    expect(jalaliBlockMatch).toBeTruthy();
    const fn = new Function(
      `${jalaliBlockMatch![0].replace(/function renderJalaliHelperInput$/, '')}
      return { isoToJalaliInput, jalaliToIsoDate };`
    );
    const { isoToJalaliInput, jalaliToIsoDate } = fn();
    expect(isoToJalaliInput('2025-03-20')).toBe('1403/12/30');
    expect(jalaliToIsoDate('1403/12/30')).toBe('2025-03-20');
    expect(jalaliToIsoDate('1404/12/30')).toBeNull();
    expect(jalaliToIsoDate('۱۴۰۵/۰۹/۰۶')).toBe('2026-11-27');
    expect(isoToJalaliInput('2026-11-27')).toBe('1405/09/06');
  });

  it('manages STAGING_NOINDEX, custom OG font validation, staging health warnings, and handoff:report in Studio API & UI', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // 1. Validate STAGING_NOINDEX persistence via /api/project-meta
    const envSave = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/project-meta',
      body: { env: { STAGING_NOINDEX: 'true' } },
    });
    expect(envSave.status).toBe(200);
    expect(fs.readFileSync(path.join(tmpRoot, '.env'), 'utf-8')).toContain('STAGING_NOINDEX=true');

    // 2. Validate site.robotsPolicy and brand.ogFontPath in /api/config-save
    const badPolicy = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: { patch: { site: { robotsPolicy: 'disallow-bots' } } },
    });
    expect(badPolicy.status).toBe(400);

    const badFont = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: { patch: { brand: { ogFontPath: 'https://evil.example/font.ttf' } } },
    });
    expect(badFont.status).toBe(400);

    fs.mkdirSync(path.join(tmpRoot, 'src/assets'), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, 'src/assets/brand.woff2'), 'dummy-woff2');

    const goodSave = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          site: { robotsPolicy: 'staging-noindex' },
          brand: { ogFontPath: 'src/assets/brand.woff2' },
        },
      },
    });
    expect(goodSave.status).toBe(200);

    // 3. Health diagnostics report staging mode warning & missing custom OG font file warning
    fs.rmSync(path.join(tmpRoot, 'src/assets/brand.woff2'));
    const healthRes = await invokeStudio(handler, { method: 'GET', url: '/api/health' });
    expect(healthRes.status).toBe(200);
    const checkMessages = healthRes.json.checks.map((c: { message: string }) => c.message);
    expect(checkMessages.some((m: string) => m.includes('Staging'))).toBe(true);
    expect(checkMessages.some((m: string) => m.includes('brand.ogFontPath'))).toBe(true);

    // 4. Studio UI contains controls for STAGING_NOINDEX, site.robotsPolicy, ogFontPath, typography controls, and handoff:report
    const uiRes = await invokeStudio(handler, { method: 'GET', url: '/' });
    expect(uiRes.status).toBe(200);
    const html = uiRes.text || '';
    const script = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(html).toContain('env.STAGING_NOINDEX');
    expect(html).toContain('site.robotsPolicy');
    expect(html).toContain('brand.ogFontPath');
    expect(html).toContain('typography.bodyPreset');
    expect(html).toContain('data-cli="handoff:report"');
    expect(html).toContain('data-cli-stdout="1"');
  });

  it('exposes CMS topBanner parity controls, coerces items[] numbers, and renders localized field label inputs in Studio UI', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const uiRes = await invokeStudio(handler, { method: 'GET', url: '/' });
    expect(uiRes.status).toBe(200);
    const html = uiRes.text || '';
    const script = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(html).toContain('data-cms-optbool="ui.topBanner.external"');
    expect(html).toContain('data-cms-num-opt="ui.topBanner.heightPx"');
    expect(html).toContain('data-cms-list="ui.topBanner.excludePaths"');
    expect(html).toContain('data-cms-json="ui.topBanner.items"');
    expect(html).toContain('data-pick-icon="cms:ui.topBanner.icon"');
    expect(html).toContain('data-cfg-num-opt="business.geo.lat"');
    expect(html).toContain('data-ctf-map=');
    expect(html).toContain('data-ctf-optlabel=');

    const cmsSave = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      body: {
        cms: {
          ui: {
            topBanner: {
              external: true,
              heightPx: '36',
              excludePaths: ['/contact/'],
              items: [
                {
                  id: 'promo-stack',
                  heightPx: '44',
                  dismissTtlDays: '14',
                  dismissVersion: '2',
                  messageByLocale: { en: 'Stacked promo banner' },
                },
              ],
            },
          },
        },
      },
    });
    expect(cmsSave.status).toBe(200);
    expect(cmsSave.json.cmsOverrides.ui.topBanner.external).toBe(true);
    expect(cmsSave.json.cmsOverrides.ui.topBanner.heightPx).toBe(36);
    expect(cmsSave.json.cmsOverrides.ui.topBanner.excludePaths).toEqual(['/contact/']);
    expect(cmsSave.json.cmsOverrides.ui.topBanner.items[0].heightPx).toBe(44);
    expect(cmsSave.json.cmsOverrides.ui.topBanner.items[0].dismissTtlDays).toBe(14);
    expect(cmsSave.json.cmsOverrides.ui.topBanner.items[0].dismissVersion).toBe(2);

    const stateRes = await invokeStudio(handler, { method: 'GET', url: '/api/state' });
    expect(stateRes.status).toBe(200);
    expect(stateRes.json.docsMode.mode).toBe('template-dev');
    expect(Array.isArray(stateRes.json.specExamples)).toBe(true);
    expect(stateRes.json.specExamples.map((e: any) => e.id).sort()).toEqual([
      'agency',
      'corporate',
      'legal',
      'medical',
    ]);
    expect(html).toContain('data-cli="mode:status"');

    const opsMod = await import('../../../scripts/lib/studio/handlers-ops.mjs');
    const modeStatusCmd = opsMod.buildAllowListedCommand('mode:status', {}, tmpRoot) as { cmd: string; args: string[] };
    const modeClientCmd = opsMod.buildAllowListedCommand('mode:client', {}, tmpRoot) as { cmd: string; args: string[] };
    const modeTemplateCmd = opsMod.buildAllowListedCommand('mode:template', {}, tmpRoot) as { cmd: string; args: string[] };
    expect(modeStatusCmd.args).toContain('status');
    expect(modeClientCmd.args).toContain('client');
    expect(modeTemplateCmd.args).toContain('template');
    const preflightCmd = opsMod.buildAllowListedCommand('preflight', {}, tmpRoot) as { chain: { args: string[] }[] };
    expect(preflightCmd.chain.some((s) => s.args.some((a) => a.includes('blocks-catalog.mjs')))).toBe(true);
    expect(preflightCmd.chain.some((s) => s.args.some((a) => a.includes('content-sync.mjs')))).toBe(true);

    // Client-Safe Simple Mode, Section Editor Undo/Redo & Guided Setup Wizard UI
    expect(html).toContain('id="btn-simple-mode"');
    expect(html).toContain('SIMPLE_TABS');
    expect(html).toContain('sectionHistory');
    expect(html).toContain('data-sec-undo="${scope}"');
    expect(html).toContain('data-sec-redo="${scope}"');
    expect(html).toContain('btn.dataset.secUndo');
    expect(html).toContain('btn.dataset.secRedo');
    expect(html).toContain('renderSectionHistoryButtons');
    expect(html).toContain('applySpecToWizardDraft');
    expect(html).toContain('data-wiz-example');
    expect(html).toContain('data-wiz-step');
    expect(html).toContain('data-wiz-import-spec');
    expect(html).toContain('wiz-download-spec');

    // Commercial font health warning in /api/health
    await invokeStudio(handler, {
      method: 'POST',
      url: '/api/locale-meta',
      body: { locale: 'fa', typography: { bodyPreset: 'iransans' } },
    });
    const fontHealth = await invokeStudio(handler, { method: 'GET', url: '/api/health' });
    expect(fontHealth.status).toBe(200);
    expect(
      fontHealth.json.checks.some(
        (c: { level: string; tab: string; message: string }) =>
          c.level === 'warn' && c.tab === 'i18n' && c.message.includes('iransans')
      )
    ).toBe(true);

    // Split-screen preview URL helper must only resolve root '/' when group === 'home'
    const previewFnMatch = script.match(/function buildEntryPreviewUrl[\s\S]*?\n    \}/);
    expect(previewFnMatch).toBeTruthy();
    const buildEntryPreviewUrl = new Function(
      'state',
      `${previewFnMatch![0]}\nreturn buildEntryPreviewUrl;`
    )({
      locales: { defaultLocale: 'en', locales: ['en', 'fa'] },
      contentTypes: [{ key: 'blog', base: 'blog', enabled: true }],
    });
    expect(buildEntryPreviewUrl('pages', 'home', 'en', '')).toBe('/');
    expect(buildEntryPreviewUrl('pages', 'home', 'fa', '')).toBe('/fa/');
    expect(buildEntryPreviewUrl('pages', 'about', 'en', '')).toBe('');
    expect(buildEntryPreviewUrl('pages', 'about', 'fa', 'درباره-ما')).toBe('/fa/درباره-ما/');
  }, 25000);

  it('suggests source page sections for missing translations and preserves [] for array fields with non-empty defaults while rejecting empty required arrays', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // Create a single-locale page with sections
    const pageDir = path.join(tmpRoot, 'src/content/pages/landing-spec');
    fs.mkdirSync(pageDir, { recursive: true });
    fs.writeFileSync(
      path.join(pageDir, 'en.mdx'),
      `---
title: Landing Spec
slug: landing-spec
hero: none
container: canvas
sections:
  - block: CtaBanner
    props:
      heading: Build Faster
---

Hello
`,
      'utf-8'
    );

    const missingFa = await invokeStudio(handler, {
      method: 'GET',
      url: '/api/content-entry?collection=pages&group=landing-spec&locale=fa',
    });
    expect(missingFa.status).toBe(200);
    expect(missingFa.json.exists).toBe(false);
    expect(missingFa.json.frontmatter.sections).toEqual([
      { block: 'CtaBanner', props: { heading: 'Build Faster' } },
    ]);

    // Configure a custom collection with a required array field and an optional array field with a non-empty default
    const cfgSave = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-type-save',
      body: {
        key: 'services',
        base: 'services',
        enabled: true,
        fields: [
          { name: 'highlights', type: 'string[]', required: true },
          { name: 'tags', type: 'taxonomy[]', default: ['featured'] },
        ],
      },
    });
    expect(cfgSave.status).toBe(200);

    const emptyRequiredRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-entry',
      body: {
        collection: 'services',
        group: 'audit',
        locale: 'en',
        frontmatter: {
          title: 'Audit Service',
          slug: 'audit',
          highlights: [],
          tags: [],
        },
        body: 'Body copy',
      },
    });
    expect(emptyRequiredRes.status).toBe(400);

    const validSaveRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-entry',
      body: {
        collection: 'services',
        group: 'audit',
        locale: 'en',
        frontmatter: {
          title: 'Audit Service',
          slug: 'audit',
          highlights: ['Fast delivery'],
          tags: [],
        },
        body: 'Body copy',
      },
    });
    expect(validSaveRes.status).toBe(200);
    expect(validSaveRes.json.frontmatter.tags).toEqual([]);

    // Reserved taxonomy arrays (categories/tags/stack) configured as required must also reject [] even when default: [] is present
    const reqTaxSave = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-type-save',
      body: {
        key: 'services',
        base: 'services',
        enabled: true,
        fields: [
          { name: 'categories', type: 'taxonomy[]', required: true, default: [] },
          { name: 'tags', type: 'taxonomy[]', required: true, default: [] },
          { name: 'description', type: 'string', required: true },
        ],
      },
    });
    expect(reqTaxSave.status).toBe(200);

    const emptyCategoryRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-entry',
      body: {
        collection: 'services',
        group: 'audit',
        locale: 'en',
        frontmatter: {
          title: 'Audit Service',
          slug: 'audit',
          categories: [],
          tags: ['cloud'],
          description: 'Desc',
        },
        body: 'Body copy',
      },
    });
    expect(emptyCategoryRes.status).toBe(400);

    const emptyTagRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-entry',
      body: {
        collection: 'services',
        group: 'audit',
        locale: 'en',
        frontmatter: {
          title: 'Audit Service',
          slug: 'audit',
          categories: ['consulting'],
          tags: [],
          description: 'Desc',
        },
        body: 'Body copy',
      },
    });
    expect(emptyTagRes.status).toBe(400);

    const missingReservedDescRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-entry',
      body: {
        collection: 'services',
        group: 'audit',
        locale: 'en',
        frontmatter: {
          title: 'Audit Service',
          slug: 'audit',
          categories: ['consulting'],
          tags: ['cloud'],
        },
        body: 'Body copy',
      },
    });
    expect(missingReservedDescRes.status).toBe(400);

    const validReservedRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/content-entry',
      body: {
        collection: 'services',
        group: 'audit',
        locale: 'en',
        frontmatter: {
          title: 'Audit Service',
          slug: 'audit',
          categories: ['consulting'],
          tags: ['cloud'],
          description: 'Audit service overview',
        },
        body: 'Body copy',
      },
    });
    expect(validReservedRes.status).toBe(200);

    // Zod schema helper also enforces required: true on reserved fields like categories/tags
    const { buildReservedFieldOverrides } = await import('./zod-schema');
    const fakeImage = (() => ({}) as never) as Parameters<typeof buildReservedFieldOverrides>[1];
    const overrides = buildReservedFieldOverrides(
      [
        { name: 'categories', type: 'taxonomy[]', required: true, default: [] },
        { name: 'tags', type: 'taxonomy[]', required: true },
        { name: 'description', type: 'string', required: true },
      ],
      fakeImage
    );
    expect(() => overrides.categories.parse([])).toThrow();
    expect(overrides.categories.parse(['security'])).toEqual(['security']);
    expect(() => overrides.tags.parse(undefined)).toThrow();
    expect(() => overrides.description.parse('')).toThrow();

    // Studio Config reset must preserve client extension code via keepClientCode: true and support --backup
    const resetSpec = buildAllowListedCommand('site:reset', { keepClientCode: true }, tmpRoot);
    expect('args' in resetSpec && resetSpec.args).toContain('--keep-client-code');
    const resetBackupSpec = buildAllowListedCommand(
      'site:reset',
      { keepClientCode: true, backup: true },
      tmpRoot
    );
    expect('args' in resetBackupSpec && resetBackupSpec.args).toContain('--backup');

    const strictDoctorSpec = buildAllowListedCommand('client:doctor', { strict: true, ci: true }, tmpRoot);
    expect('args' in strictDoctorSpec && strictDoctorSpec.args).toContain('--strict');
    expect('args' in strictDoctorSpec && strictDoctorSpec.args).toContain('--ci');

    const html = await invokeStudio(handler, { method: 'GET', url: '/', originalUrl: '/__studio/' });
    expect(html.text).toContain("runCliAction('site:reset', { keepClientCode: true }, 'site:reset')");
    expect(html.text).toContain("runCliAction('site:reset', { keepClientCode: true, backup: true }, 'site:reset --backup')");
    expect(html.text).toContain('data-cli="client:doctor"');
    expect(html.text).toContain('data-handoff-signoff');
    const uiScript = html.text!.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(uiScript)).not.toThrow();

    // Studio health flags web3forms without accessKey, empty contactEmail, demo forms, and emits handoffChecklist
    const demoPageDir = path.join(tmpRoot, 'src/content/pages/demo-auth-test');
    fs.mkdirSync(demoPageDir, { recursive: true });
    fs.writeFileSync(
      path.join(demoPageDir, 'en.mdx'),
      `---\ntitle: Demo Auth\nslug: demo-auth-test\ndraft: false\n---\n\n<AuthFormCard preview mode="login" />\n`,
      'utf-8'
    );

    await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: { patch: { api: { provider: 'web3forms' } } },
    });
    const healthRes = await invokeStudio(handler, { method: 'GET', url: '/api/health' });
    expect(healthRes.status).toBe(200);
    expect(
      healthRes.json.checks.some(
        (c: { level: string; message: string }) =>
          c.level === 'warn' && c.message.includes('PUBLIC_WEB3FORMS_KEY')
      )
    ).toBe(true);
    expect(
      healthRes.json.checks.some(
        (c: { level: string; message: string }) =>
          c.level === 'warn' && c.message.includes('site.contactEmail')
      )
    ).toBe(true);
    expect(
      healthRes.json.checks.some(
        (c: { level: string; message: string }) =>
          c.level === 'warn' && c.message.includes('demo/test form')
      )
    ).toBe(true);
    expect(Array.isArray(healthRes.json.handoffChecklist)).toBe(true);
    expect(healthRes.json.handoffChecklist.find((x: { id: string }) => x.id === 'contact-email')?.passed).toBe(
      false
    );
    expect(healthRes.json.handoffChecklist.find((x: { id: string }) => x.id === 'demo-forms')?.passed).toBe(
      false
    );
  }, 20000);

  it('emits valid Studio tab/subTab health jump targets and matches formatDocumentTitle in SERP preview', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // Trigger invalidEnvProvider, brokenHomeSectionRefs, and starterTopBanner health findings
    const envPath = path.join(tmpRoot, '.env');
    const prevEnv = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf-8') : '';
    const nextEnv = prevEnv
      .split(/\r?\n/)
      .filter((line) => !line.startsWith('PUBLIC_API_PROVIDER='))
      .concat(['PUBLIC_API_PROVIDER=invalid-provider'])
      .join('\n');
    fs.writeFileSync(envPath, `${nextEnv}\n`, 'utf-8');
    await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: {
            homeSections: [
              { block: 'ParallaxSection', props: { title: 'Hero', parallaxImage: '/missing-jump-check.jpg' } },
            ],
            topBanner: {
              enabled: true,
              items: [{ id: 'promo', enabled: true, message: '' }],
            },
          },
        },
      },
    });

    const healthRes = await invokeStudio(handler, { method: 'GET', url: '/api/health' });
    expect(healthRes.status).toBe(200);

    const validTabs = new Set(['wizard', 'config', 'cms', 'content', 'i18n', 'tools']);
    const validConfigSubTabs = new Set(['site', 'brand', 'ui', 'banner', 'business', 'analytics', 'nav', '']);

    for (const item of [...healthRes.json.checks, ...healthRes.json.handoffChecklist]) {
      expect(validTabs.has(item.tab)).toBe(true);
      if (item.tab === 'config') {
        expect(validConfigSubTabs.has(item.subTab || '')).toBe(true);
      }
    }

    const envCheck = healthRes.json.checks.find((c: { message: string }) =>
      c.message.includes('PUBLIC_API_PROVIDER')
    );
    const homeSecCheck = healthRes.json.checks.find((c: { message: string }) =>
      c.message.includes('ui.homeSections image reference')
    );
    const bannerCheck = healthRes.json.checks.find((c: { message: string }) =>
      c.message.includes('ui.topBanner is enabled with starter fallback text')
    );
    expect(envCheck?.tab).toBe('wizard');
    expect(homeSecCheck?.tab).toBe('config');
    expect(homeSecCheck?.subTab).toBe('ui');
    expect(bannerCheck?.tab).toBe('config');
    expect(bannerCheck?.subTab).toBe('banner');

    // Verify resolveEntrySerpData uses " | " separator and deduplicates matching site names
    const htmlRes = await invokeStudio(handler, { method: 'GET', url: '/' });
    expect(htmlRes.status).toBe(200);
    const script = htmlRes.text!.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    const serpFnMatch = script.match(/function resolveEntrySerpData[\s\S]*?\n    \}/);
    expect(serpFnMatch).toBeTruthy();
    const resolveEntrySerpData = new Function(
      `const state = {};
       function buildEntryPreviewUrl(_c, _g, _l, slug) { return slug ? '/' + slug + '/' : '/'; }
       ${serpFnMatch![0]}
       return resolveEntrySerpData;`
    )();
    const stateObj = {
      projectMeta: { env: { SITE_URL: 'https://client.example' } },
      coreAndClientConfig: { site: { name: 'Acme Studio' } },
    };
    expect(
      resolveEntrySerpData('pages', 'about', 'en', { title: 'About Us', slug: 'about' }, stateObj).title
    ).toBe('About Us | Acme Studio');
    expect(
      resolveEntrySerpData('pages', 'home', 'en', { title: 'Acme Studio', slug: '' }, stateObj).title
    ).toBe('Acme Studio');
    expect(
      resolveEntrySerpData(
        'pages',
        'pricing',
        'en',
        { title: 'Pricing | Acme Studio', slug: 'pricing' },
        stateObj
      ).title
    ).toBe('Pricing | Acme Studio');

    // Verify nested projectMeta.env.vars.SITE_URL (real /api/state shape) & live DOM collection routing
    const buildUrlMatch = script.match(/function buildEntryPreviewUrl[\s\S]*?\n    \}/);
    const updateDomMatch = script.match(/function updateEntrySerpPreviewDom[\s\S]*?\n    \}/);
    expect(buildUrlMatch).toBeTruthy();
    expect(updateDomMatch).toBeTruthy();

    const makeStubEl = () => {
      const classes = new Set<string>();
      return {
        textContent: '',
        classList: {
          toggle(cls: string, force?: boolean) {
            if (force === undefined) {
              if (classes.has(cls)) classes.delete(cls);
              else classes.add(cls);
            } else if (force) {
              classes.add(cls);
            } else {
              classes.delete(cls);
            }
          },
          contains(cls: string) {
            return classes.has(cls);
          },
        },
      };
    };

    const domNodes: Record<string, ReturnType<typeof makeStubEl>> = {
      '[data-serp-preview]': makeStubEl(),
      '[data-serp-url]': makeStubEl(),
      '[data-serp-title]': makeStubEl(),
      '[data-serp-desc]': makeStubEl(),
      '[data-serp-noindex]': makeStubEl(),
      '[data-serp-title-count]': makeStubEl(),
      '[data-serp-desc-count]': makeStubEl(),
    };

    const runSerpDom = new Function(
      'domNodes',
      `const state = {
         locales: { defaultLocale: 'en', locales: ['en', 'fa'] },
         contentTypes: [{ key: 'blog', base: 'blog', enabled: true }],
         projectMeta: { env: { exists: true, vars: { SITE_URL: 'https://live-client.example/' } } },
         coreAndClientConfig: { site: { name: 'Live Client', localizedNames: { fa: 'کلاینت زنده' } } }
       };
       const modalState = {
         type: 'entry',
         data: {
           collection: 'blog',
           group: 'launch-post',
           locale: 'fa',
           frontmatter: {
             title: 'پست آزمایشی',
             slug: 'post-fa',
             description: 'این یک توضیح کامل برای بررسی پیش‌نمایش زنده نتیجه جستجو در استودیو است.',
             noindex: true
           }
         }
       };
       const L = (fa, en) => en;
       const document = {
         getElementById: (id) => id === 'modal-card' ? { querySelector: (sel) => domNodes[sel] || null } : null
       };
       ${buildUrlMatch![0]}
       ${serpFnMatch![0]}
       ${updateDomMatch![0]}
       updateEntrySerpPreviewDom();`
    );
    runSerpDom(domNodes);

    expect(domNodes['[data-serp-url]'].textContent).toBe('https://live-client.example/fa/blog/post-fa/');
    expect(domNodes['[data-serp-title]'].textContent).toBe('پست آزمایشی | کلاینت زنده');
    expect(domNodes['[data-serp-preview]'].classList.contains('is-noindex')).toBe(true);
    expect(domNodes['[data-serp-noindex]'].classList.contains('hidden')).toBe(false);
    expect(domNodes['[data-serp-desc-count]'].classList.contains('ok')).toBe(true);
  });

  it('supports CMS override indicators, quickContact.channels in CMS save, --add-to-nav command forwarding, and media quick assign actions', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // 1. Studio UI compiles cleanly and exposes all 4 new enhancements
    const htmlRes = await invokeStudio(handler, { method: 'GET', url: '/', originalUrl: '/__studio/' });
    expect(htmlRes.status).toBe(200);
    const script = htmlRes.text!.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('cmsOverrideBadge');
    expect(script).toContain('hasCmsOverride');
    expect(script).toContain('listCmsOverridePaths');
    expect(script).toContain('data-jump-tab');
    expect(script).toContain('data-cms-qc-ch');
    expect(script).toContain('cms-qc-ch-inherit');
    expect(script).toContain('new-entry-addnav');
    expect(script).toContain('data-asset-assign');
    expect(script).toContain('studioImgPreviewUrl');
    expect(script).toContain('cfg:site.socialImage.path');
    expect(script).toContain('cfg:brand.logo.light');

    // 2. buildAllowListedCommand forwards --add-to-nav and --nav-icon for new:page
    const cmdWithNav = buildAllowListedCommand(
      'new:page',
      { group: 'offers', title: 'Offers', addToNav: true, navIcon: 'star', publish: true },
      tmpRoot
    ) as { cmd: string; args: string[] };
    expect(cmdWithNav.args).toContain('--add-to-nav');
    expect(cmdWithNav.args).toContain('--nav-icon=star');
    expect(cmdWithNav.args).not.toContain('--skip-nav');

    // 3. POST /api/cms-save persists ui.quickContact.channels and rejects invalid channel values
    const badCms = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      body: {
        cms: {
          ui: { quickContact: { enabled: true, channels: ['phone', 'icq'] } },
        },
      },
    });
    expect(badCms.status).toBe(400);

    const goodCms = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      body: {
        cms: {
          ui: { quickContact: { enabled: true, mobileOnly: false, channels: ['whatsapp', 'telegram'] } },
        },
      },
    });
    expect(goodCms.status).toBe(200);
    expect(goodCms.json.cmsOverrides.ui.quickContact).toEqual({
      enabled: true,
      mobileOnly: false,
      channels: ['whatsapp', 'telegram'],
    });

    // 4. POST /api/config-save accepts src/assets/ paths for site.socialImage.path and brand.logo.*
    const saveAssetsCfg = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          site: {
            socialImage: { path: 'src/assets/hero/hero-0.jpg', width: 1200, height: 630 },
          },
          brand: {
            logo: { light: 'src/assets/brand/logo.svg', showText: true },
          },
        },
      },
    });
    expect(saveAssetsCfg.status).toBe(200);
    expect(saveAssetsCfg.json.clientOverrides.site.socialImage.path).toBe('src/assets/hero/hero-0.jpg');
    expect(saveAssetsCfg.json.clientOverrides.brand.logo.light).toBe('src/assets/brand/logo.svg');
  });

  it('supports clearCms in /api/site-apply, brand.appleTouchIcon/icons validation in /api/config-save, and renders Wizard business & Brand icon controls', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // 1. UI exposes Wizard Step 2 extra business fields, Step 4 clearCms, and Brand PWA icon inputs, with valid JS syntax
    const htmlRes = await invokeStudio(handler, { method: 'GET', url: '/', originalUrl: '/__studio/' });
    expect(htmlRes.status).toBe(200);
    const script = htmlRes.text!.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('business.whatsapp');
    expect(script).toContain('business.telegram');
    expect(script).toContain('business.address');
    expect(script).toContain('business.mapEmbedUrl');
    expect(script).toContain('brand.appleTouchIcon.file');
    expect(script).toContain('cfg-add-icon');
    expect(script).toContain('data-wiz-bool="clearCms"');
    expect(script).toContain('clearCms: Boolean(wizardDraft.clearCms)');

    // 2. /api/config-save validates brand.appleTouchIcon and brand.icons[] and defaults purpose to 'any'
    const badBrandCfg = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          brand: {
            appleTouchIcon: { file: '', size: 180 },
            icons: [],
          },
        },
      },
    });
    expect(badBrandCfg.status).toBe(400);

    const goodBrandCfg = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          brand: {
            appleTouchIcon: { file: 'custom-touch.png', size: '152' },
            icons: [
              { file: 'custom-192.png', size: '192', purpose: '' },
              { file: 'custom-512.png', size: 512, purpose: 'maskable' },
            ],
          },
        },
      },
    });
    expect(goodBrandCfg.status).toBe(200);
    expect(goodBrandCfg.json.clientOverrides.brand.appleTouchIcon).toEqual({
      file: 'custom-touch.png',
      size: 152,
    });
    expect(goodBrandCfg.json.clientOverrides.brand.icons).toEqual([
      { file: 'custom-192.png', size: 192, purpose: 'any' },
      { file: 'custom-512.png', size: 512, purpose: 'maskable' },
    ]);

    // 3. /api/site-apply reports cmsShadowingPaths and honors clearCms: true
    await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      body: { cms: { site: { contactEmail: 'cms@example.com' } } },
    });

    const spec = {
      site: { name: 'Clear CMS Studio Co', contactEmail: 'dev@example.com' },
      brand: { preset: 'indigo' },
    };

    const keptRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/site-apply',
      body: { spec, dryRun: false, skipAssets: true, clearCms: false },
    });
    expect(keptRes.status).toBe(200);
    expect(keptRes.json.cmsCleared).toBe(false);
    expect(keptRes.json.cmsShadowingPaths).toEqual(['site.contactEmail']);

    const clearedRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/site-apply',
      body: { spec, dryRun: false, skipAssets: true, clearCms: true },
    });
    expect(clearedRes.status).toBe(200);
    expect(clearedRes.json.cmsCleared).toBe(true);
    expect(clearedRes.json.cmsShadowingPaths).toEqual([]);
    expect(JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client', 'cms.json'), 'utf-8'))).toEqual({});
  }, 20000);

  it('clears stale baseSpec site/business/logo/api overrides in buildWizardSpec() when fields are emptied', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });
    const htmlRes = await invokeStudio(handler, { method: 'GET', url: '/', originalUrl: '/__studio/' });
    expect(htmlRes.status).toBe(200);
    const script = htmlRes.text!.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)![1];
    const wizFnMatch = script.match(/function buildWizardSpec\(\)[\s\S]*?\n    \}/);
    expect(wizFnMatch).toBeTruthy();

    const makeRun = new Function(
      'wizardDraft',
      `const STARTER_PAGES = [];
       const state = { locales: { defaultLocale: 'en', locales: ['en', 'fa'] }, coreAndClientConfig: { ui: { homeSections: [] } } };
       function deepClone(v) { return JSON.parse(JSON.stringify(v)); }
       ${wizFnMatch![0]}
       return buildWizardSpec();`
    );

    const spec = makeRun({
      baseSpec: {
        site: {
          name: 'Demo',
          localizedNames: { fa: 'دمو' },
          robotsPolicy: 'staging-noindex',
        },
        business: { type: 'LocalBusiness', phone: '+98210000', address: 'Tehran' },
        brand: {
          preset: 'indigo',
          logo: { light: 'src/assets/brand/logo.svg', dark: 'src/assets/brand/logo-dark.svg', showText: true },
        },
        api: {
          provider: 'web3forms',
          baseUrl: 'https://api.example.com',
          accessKey: 'secret-key',
          turnstileSiteKey: 'turnstile-key',
          requirePrivacyConsent: true,
        },
      },
      blueprint: '',
      homeSectionsMode: 'shared',
      site: {
        name: 'Clean Brand',
        shortName: 'Clean',
        description: 'Desc',
        contactEmail: 'hi@example.com',
        author: 'Team',
        robotsPolicy: '',
        localizedNames: { fa: '' },
      },
      business: {
        type: '',
        legalName: '',
        phone: '',
        whatsapp: '',
        telegram: '',
        address: '',
        mapEmbedUrl: '',
        workingHours: '',
        city: '',
        country: '',
      },
      brand: {
        preset: 'emerald',
        primaryColor: '',
        accentColor: '',
        socialCardMode: 'branded',
        defaultTheme: 'system',
        logoLight: '',
        logoDark: '',
      },
      api: {
        provider: 'custom',
        baseUrl: '',
        accessKey: '',
        turnstileSiteKey: '',
        requirePrivacyConsent: false,
      },
      locales: {
        defaultLocale: 'en',
        solo: false,
        allowDraft: false,
        typography: {
          en: { bodyPreset: 'system', lineHeight: 1.6, letterSpacing: 'natural' },
          fa: { bodyPreset: 'vazirmatn', lineHeight: 1.75, letterSpacing: 'zero' },
        },
      },
      selectedPages: new Set(),
      homeSections: [],
    });

    expect(spec.site.localizedNames).toBeUndefined();
    expect(spec.site.robotsPolicy).toBeUndefined();
    expect(spec.business).toBeUndefined();
    expect(spec.brand.logo).toBeUndefined();
    expect(spec.api).toBeUndefined();
  });

  it('enforces SSRF guards in /api/test-webhook, tracks asset usageCount & protected flags in /api/assets, and persists locale calendar & site:reset flags', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // 1. Upload an asset, reference it in an MDX entry, and verify /api/assets usageCount + orphan metadata
    const pngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW0cAAAAASUVORK5CYII=';
    const uploadUsed = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/upload-asset',
      body: { filename: 'used-hero.png', dataUrl: `data:image/png;base64,${pngBase64}` },
    });
    expect(uploadUsed.status).toBe(200);

    const uploadOrphan = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/upload-asset',
      body: { filename: 'orphan-pic.png', dataUrl: `data:image/png;base64,${pngBase64}` },
    });
    expect(uploadOrphan.status).toBe(200);

    const usedPageDir = path.join(tmpRoot, 'src/content/pages/media-ref');
    fs.mkdirSync(usedPageDir, { recursive: true });
    fs.writeFileSync(
      path.join(usedPageDir, 'en.mdx'),
      `---\ntitle: Media Ref\nslug: media-ref\ncoverImage: ${uploadUsed.json.assetPath}\ndraft: false\n---\n\n![Demo](${uploadUsed.json.assetPath})\n`,
      'utf-8'
    );

    const assetsRes = await invokeStudio(handler, { method: 'GET', url: '/api/assets' });
    expect(assetsRes.status).toBe(200);
    const usedItem = assetsRes.json.assets.find(
      (a: { path: string }) => a.path === uploadUsed.json.assetPath
    );
    const orphanItem = assetsRes.json.assets.find(
      (a: { path: string }) => a.path === uploadOrphan.json.assetPath
    );
    expect(usedItem?.usageCount).toBe(1);
    expect(usedItem?.usedBy).toContain('src/content/pages/media-ref/en.mdx');
    expect(usedItem?.protected).toBe(false);
    expect(orphanItem?.usageCount).toBe(0);
    expect(orphanItem?.protected).toBe(false);

    // 2. /api/test-webhook SSRF validation rejects internal/metadata/credentialed/non-http URLs
    const ssrfTargets = [
      'http://127.0.0.1:8080/hook',
      'http://169.254.169.254/latest/meta-data',
      'http://localhost:3000/api/hook',
      'file:///etc/passwd',
      'https://user:secret@example.com/hook',
    ];
    for (const target of ssrfTargets) {
      const res = await invokeStudio(handler, {
        method: 'POST',
        url: '/api/test-webhook',
        body: { url: target, formKey: 'contact' },
      });
      expect(res.status).toBe(400);
    }

    // 3. /api/locale-meta persists valid calendar values and rejects unsupported ones
    const badCal = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/locale-meta',
      body: { locale: 'en', calendar: 'lunar-bogus' },
    });
    expect(badCal.status).toBe(400);

    const goodCal = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/locale-meta',
      body: { locale: 'en', calendar: 'gregorian' },
    });
    expect(goodCal.status).toBe(200);
    expect(goodCal.json.meta.calendar).toBe('gregorian');

    // 4. buildAllowListedCommand forwards --calendar and site:reset --clean-uploads / --clean-messages
    const addLangCmd = buildAllowListedCommand(
      'i18n:add-lang',
      { code: 'ar', calendar: 'islamic-umalqura', dir: 'rtl' },
      tmpRoot
    ) as { cmd: string; args: string[] };
    expect(addLangCmd.args).toContain('--calendar=islamic-umalqura');

    const resetCleanCmd = buildAllowListedCommand(
      'site:reset',
      { cleanStarter: true, cleanUploads: true, cleanMessages: true, keepClientCode: true },
      tmpRoot
    ) as { cmd: string; args: string[] };
    expect(resetCleanCmd.args).toContain('--clean-uploads');
    expect(resetCleanCmd.args).toContain('--clean-messages');

    // 5. Studio UI compiles with WCAG preview, redirect validator, endpoint tester, and orphan filter
    const uiRes = await invokeStudio(handler, { method: 'GET', url: '/', originalUrl: '/__studio/' });
    expect(uiRes.status).toBe(200);
    const html = uiRes.text || '';
    const script = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('renderBrandWcagPreviewHtml');
    expect(script).toContain('analyzeRedirectRules');
    expect(script).toContain('test-webhook');
    expect(script).toContain('assetOrphansOnly');
    expect(script).toContain('brand.logo.byLocale');
  }, 20000);

  it('introspects custom CLIENT_BLOCKS schemas and persists radiusPreset, strictBrandColor, surfaces, headerVariant, and motionPreset', async () => {
    fs.writeFileSync(
      path.join(tmpRoot, 'client', 'blocks', 'CustomHighlight.astro'),
      `---
interface HighlightItem {
  title: string;
  href?: string;
}
interface Props {
  heading?: string;
  compact?: boolean;
  tone?: 'primary' | 'accent';
  items?: HighlightItem[];
}
const { heading = 'Highlights', compact = false, tone = 'primary', items = [] } = Astro.props;
---
<section>{heading}</section>
`,
      'utf-8'
    );
    fs.writeFileSync(
      path.join(tmpRoot, 'client', 'blocks', 'index.ts'),
      `import type { AstroComponentFactory } from 'astro/runtime/server/index.js';
import CustomHighlight from './CustomHighlight.astro';

export const CLIENT_BLOCKS: Record<string, AstroComponentFactory> = {
  CustomHighlight,
};

export const CLIENT_HERO_BLOCKS: Record<string, AstroComponentFactory> = {};
`,
      'utf-8'
    );

    const handler = createStudioHandler({ rootDir: tmpRoot });
    const stateRes = await invokeStudio(handler, { method: 'GET', url: '/api/state' });
    expect(stateRes.status).toBe(200);
    const customMeta = stateRes.json.sectionBlocks.find((b: { name: string }) => b.name === 'CustomHighlight');
    expect(customMeta).toBeDefined();
    expect(customMeta.clientCustom).toBe(true);
    expect(customMeta.props.some((p: { name: string }) => p.name === 'heading')).toBe(true);
    expect(customMeta.props.some((p: { name: string; type: string }) => p.name === 'compact' && p.type === 'boolean')).toBe(true);
    expect(customMeta.arraySchemas.items).toBeDefined();
    expect(customMeta.arraySchemas.items.fields.some((f: { name: string }) => f.name === 'title')).toBe(true);

    const cfgRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          brand: {
            radiusPreset: 'soft',
            strictBrandColor: true,
            surfaces: {
              light: { bg: '#fafaf9', surface: '#ffffff' },
              dark: { bg: '#09090b', heroBase: '#050507' },
            },
          },
          ui: {
            headerVariant: 'bar',
            motionPreset: 'snappy',
          },
        },
      },
    });
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.json.clientOverrides.brand.radiusPreset).toBe('soft');
    expect(cfgRes.json.clientOverrides.brand.strictBrandColor).toBe(true);
    expect(cfgRes.json.clientOverrides.brand.surfaces.light.bg).toBe('#fafaf9');
    expect(cfgRes.json.clientOverrides.ui.headerVariant).toBe('bar');
    expect(cfgRes.json.clientOverrides.ui.motionPreset).toBe('snappy');

    const badCfg = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: { headerVariant: 'sidebar' },
        },
      },
    });
    expect(badCfg.status).toBe(400);
  }, 20000);

  it('reorders locales via /api/locale-order, validates ui.languageSwitcherOrder, and renders Studio switcher/icon controls', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // 1. POST /api/locale-order persists exact permutation of registered locales in client/locales.json
    const reorderRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/locale-order',
      body: { locales: ['fa', 'en'] },
    });
    expect(reorderRes.status).toBe(200);
    expect(reorderRes.json.locales).toEqual(['fa', 'en']);
    const savedLocales = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client', 'locales.json'), 'utf-8'));
    expect(savedLocales.locales).toEqual(['fa', 'en']);

    // Reject missing/extra/duplicate locale lists
    for (const badLocales of [['fa'], ['fa', 'en', 'de'], ['fa', 'fa'], ['fr', 'en']]) {
      const badOrder = await invokeStudio(handler, {
        method: 'POST',
        url: '/api/locale-order',
        body: { locales: badLocales },
      });
      expect(badOrder.status).toBe(400);
    }

    // 2. /api/config-save persists valid ui.languageSwitcherOrder, deduplicates, strips empty arrays, and rejects unsafe codes
    const saveOrderCfg = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: { languageSwitcherOrder: ['fa', 'en', 'fa'] },
        },
      },
    });
    expect(saveOrderCfg.status).toBe(200);
    expect(saveOrderCfg.json.clientOverrides.ui.languageSwitcherOrder).toEqual(['fa', 'en']);

    const clearOrderCfg = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        replace: true,
        patch: {
          ui: { languageSwitcherOrder: [] },
        },
      },
    });
    expect(clearOrderCfg.status).toBe(200);
    expect(clearOrderCfg.json.clientOverrides.ui?.languageSwitcherOrder).toBeUndefined();

    const badOrderCfg = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: { languageSwitcherOrder: ['../bad'] },
        },
      },
    });
    expect(badOrderCfg.status).toBe(400);

    // 3. Studio HTML/JS compiles and exposes languageSwitcherOrder, data-loc-move, and menu icon badge preview
    const htmlRes = await invokeStudio(handler, { method: 'GET', url: '/', originalUrl: '/__studio/' });
    expect(htmlRes.status).toBe(200);
    const script = htmlRes.text!.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('ui.languageSwitcherOrder');
    expect(script).toContain('data-cfg-move-lang');
    expect(script).toContain('cfg-reset-lang-order');
    expect(script).toContain('data-loc-move');
    expect(script).toContain('api/locale-order');
    expect(script).toContain('icon:');
    expect(script).toContain('data-cfg-num="ui.navbar.maxItems"');

    // 4. /api/config-save validates and persists ui.navbar.maxItems (integer 2-20)
    const saveMaxNav = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: { navbar: { maxItems: 7 } },
        },
      },
    });
    expect(saveMaxNav.status).toBe(200);
    expect(saveMaxNav.json.clientOverrides.ui.navbar.maxItems).toBe(7);

    const saveStrMaxNav = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: { navbar: { maxItems: '4' } },
        },
      },
    });
    expect(saveStrMaxNav.status).toBe(200);
    expect(saveStrMaxNav.json.clientOverrides.ui.navbar.maxItems).toBe(4);

    for (const invalidMax of [1, 21, 3.5, '']) {
      const badMaxNav = await invokeStudio(handler, {
        method: 'POST',
        url: '/api/config-save',
        body: {
          patch: {
            ui: { navbar: { maxItems: invalidMax } },
          },
        },
      });
      expect(badMaxNav.status).toBe(400);
    }
  }, 20000);

  it('persists per-device animation/Lenis flags, surfaceStyle, staggerMode, and exposes updated Studio UI controls', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // 1. Validate per-device ui.motion booleans, staggerMode, and ui.surfaceStyle
    const saveRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: {
            surfaceStyle: 'editorial-flat',
            motion: {
              staggerMode: 'wave',
              animationsDesktop: true,
              animationsTablet: false,
              animationsMobile: false,
              smoothScroll: true,
              smoothScrollDesktop: true,
              smoothScrollTablet: false,
              smoothScrollMobile: true,
            },
          },
        },
      },
    });
    expect(saveRes.status).toBe(200);
    expect(saveRes.json.clientOverrides.ui.surfaceStyle).toBe('editorial-flat');
    expect(saveRes.json.clientOverrides.ui.motion).toMatchObject({
      staggerMode: 'wave',
      animationsTablet: false,
      animationsMobile: false,
      smoothScroll: true,
      smoothScrollTablet: false,
      smoothScrollMobile: true,
    });

    // Reject invalid boolean/enum values
    const badRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: {
            motion: {
              animationsMobile: 'no',
            },
          },
        },
      },
    });
    expect(badRes.status).toBe(400);

    // 2. Verify Studio HTML compiles cleanly and exposes all controls + fixed smoothScroll default check
    const htmlRes = await invokeStudio(handler, { method: 'GET', url: '/', originalUrl: '/__studio/' });
    expect(htmlRes.status).toBe(200);
    const script = htmlRes.text!.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('data-cfg="ui.surfaceStyle"');
    expect(script).toContain('data-cfg="ui.motion.staggerMode"');
    expect(script).toContain('data-cfg-bool="ui.motion.animationsDesktop"');
    expect(script).toContain('data-cfg-bool="ui.motion.animationsTablet"');
    expect(script).toContain('data-cfg-bool="ui.motion.animationsMobile"');
    expect(script).toContain('data-cfg-bool="ui.motion.smoothScrollDesktop"');
    expect(script).toContain('data-cfg-bool="ui.motion.smoothScrollTablet"');
    expect(script).toContain('data-cfg-bool="ui.motion.smoothScrollMobile"');
    expect(script).toContain('Boolean(cfg.ui.motion.smoothScroll)');
    expect(script).toContain('jump-switcher-order');
    expect(script).toContain('i18n-clear-switcher-order');
  }, 20000);

  it('persists per-device topBanner visibility flags in Config & CMS and exposes Studio controls', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    const cfgRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: {
            topBanner: {
              showDesktop: true,
              showTablet: false,
              showMobile: false,
              items: [
                {
                  id: 'site-notice',
                  enabled: true,
                  showDesktop: true,
                  showTablet: true,
                  showMobile: false,
                },
              ],
            },
          },
        },
      },
    });
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.json.clientOverrides.ui.topBanner).toMatchObject({
      showTablet: false,
      showMobile: false,
    });
    expect(cfgRes.json.clientOverrides.ui.topBanner.showDesktop).toBeUndefined();
    expect(cfgRes.json.clientOverrides.ui.topBanner.items[0]).toMatchObject({
      id: 'site-notice',
      showMobile: false,
    });

    const badCfgRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/config-save',
      body: {
        patch: {
          ui: {
            topBanner: {
              showMobile: 'nope',
            },
          },
        },
      },
    });
    expect(badCfgRes.status).toBe(400);

    const cmsRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/cms-save',
      body: {
        cms: {
          ui: {
            topBanner: {
              showDesktop: true,
              showTablet: false,
              showMobile: false,
            },
          },
        },
      },
    });
    expect(cmsRes.status).toBe(200);
    expect(cmsRes.json.cmsOverrides.ui.topBanner).toMatchObject({
      showDesktop: true,
      showTablet: false,
      showMobile: false,
    });

    const htmlRes = await invokeStudio(handler, { method: 'GET', url: '/', originalUrl: '/__studio/' });
    expect(htmlRes.status).toBe(200);
    const script = htmlRes.text!.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('data-wiz-bool="ui.topBanner.enabled"');
    expect(script).toContain('data-wiz-bool="ui.topBanner.showMobile"');
    expect(script).toContain('data-cfg-bool="ui.topBanner.showDesktop"');
    expect(script).toContain('data-cfg-bool="ui.topBanner.showTablet"');
    expect(script).toContain('data-cfg-bool="ui.topBanner.showMobile"');
    expect(script).toContain('data-cms-optbool="ui.topBanner.showMobile"');
    expect(script).toContain('data-cms-banner-hide-mobile="1"');
    expect(script).toContain('data-banner-item-act=');
    expect(script).toContain('data-banner-item-bool=');
    expect(script).toContain('ui.topBanner.items.');
  }, 20000);

  it('reads MDX-authored page sections, converts bidirectionally between YAML and clean MDX, and guards custom prose bodies', async () => {
    const mdxPageDir = path.join(tmpRoot, 'src/content/pages/services');
    fs.mkdirSync(mdxPageDir, { recursive: true });
    fs.writeFileSync(
      path.join(mdxPageDir, 'en.mdx'),
      `---
title: "Services"
slug: "services"
hero: "none"
container: "canvas"
draft: false
---

<LandingHeroSplit
  eyebrow="Consulting"
  title="Clean MDX Services"
  image="src/assets/hero/hero-0.jpg"
  imageAlt="Services hero"
/>

<CtaBanner
  surface="hero"
  title="Work With Us"
  primaryCta={{ label: 'Contact', href: '/contact/' }}
/>
`,
      'utf-8'
    );

    const customPageDir = path.join(tmpRoot, 'src/content/pages/editorial');
    fs.mkdirSync(customPageDir, { recursive: true });
    fs.writeFileSync(
      path.join(customPageDir, 'en.mdx'),
      `---
title: "Editorial"
slug: "editorial"
hero: "minimal"
container: "canvas"
draft: false
---

<AboutSplitSection heading="Intro" />

## Custom Manual Prose Section

Hand-crafted editorial copy that must not be silently erased.
`,
      'utf-8'
    );

    const handler = createStudioHandler({ rootDir: tmpRoot });

    // 1. /api/state reads clean MDX sections and detects custom prose bodies
    const listRes = await invokeStudio(handler, {
      method: 'GET',
      url: '/api/state',
    });
    expect(listRes.status).toBe(200);
    const servicesGroup = listRes.json.pages.find((g: any) => g.group === 'services');
    expect(servicesGroup?.locales?.en?.sectionsMode).toBe('mdx');
    expect(servicesGroup?.locales?.en?.hasCustomBody).toBe(false);
    expect(servicesGroup?.locales?.en?.sections.map((s: any) => s.block)).toEqual([
      'LandingHeroSplit',
      'CtaBanner',
    ]);

    const editorialGroup = listRes.json.pages.find((g: any) => g.group === 'editorial');
    expect(editorialGroup?.locales?.en?.hasCustomBody).toBe(true);
    expect(editorialGroup?.locales?.en?.sectionsMode).toBe('hybrid');

    // 2. Converting clean MDX -> YAML moves sections to frontmatter & clears body
    const toYamlRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/page-sections',
      body: {
        group: 'services',
        locale: 'en',
        storageMode: 'yaml',
        sections: servicesGroup.locales.en.sections,
      },
    });
    expect(toYamlRes.status).toBe(200);
    expect(toYamlRes.json.storageMode).toBe('yaml');
    expect(toYamlRes.json.data.sections).toHaveLength(2);
    const yamlDisk = fs.readFileSync(path.join(mdxPageDir, 'en.mdx'), 'utf-8');
    expect(yamlDisk).toContain('sections:');
    expect(yamlDisk).not.toContain('<LandingHeroSplit');

    // 3. Converting YAML -> clean MDX removes frontmatter sections & emits import-free JSX
    const toMdxRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/page-sections',
      body: {
        group: 'services',
        locale: 'en',
        storageMode: 'mdx',
        sections: [
          {
            block: 'LandingHeroSplit',
            props: { eyebrow: 'Consulting', title: 'Updated Hero', locale: 'en' },
          },
          {
            block: 'CtaBanner',
            props: { surface: 'hero', title: 'Updated CTA' },
          },
        ],
      },
    });
    expect(toMdxRes.status).toBe(200);
    expect(toMdxRes.json.storageMode).toBe('mdx');
    expect(toMdxRes.json.data.sections).toBeUndefined();
    const mdxDisk = fs.readFileSync(path.join(mdxPageDir, 'en.mdx'), 'utf-8');
    expect(mdxDisk).not.toContain('sections:');
    expect(mdxDisk).not.toContain('import ');
    expect(mdxDisk).not.toContain('locale="en"');
    expect(mdxDisk).toContain('<LandingHeroSplit');
    expect(mdxDisk).toContain('title="Updated Hero"');

    // 4. Reject overwriting custom prose body into MDX mode without forceOverwriteBody
    const blockedRes = await invokeStudio(handler, {
      method: 'POST',
      url: '/api/page-sections',
      body: {
        group: 'editorial',
        locale: 'en',
        storageMode: 'mdx',
        sections: [{ block: 'AboutSplitSection', props: { heading: 'Intro' } }],
      },
    });
    expect(blockedRes.status).toBe(400);
    expect(blockedRes.json.error).toContain('forceOverwriteBody');
    expect(fs.readFileSync(path.join(customPageDir, 'en.mdx'), 'utf-8')).toContain(
      'Hand-crafted editorial copy'
    );

    // 5. Studio UI renders YAML / MDX toggle script hooks
    const htmlRes = await invokeStudio(handler, {
      method: 'GET',
      url: '/',
      originalUrl: '/__studio/',
    });
    const script = htmlRes.text!.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
    expect(script).toContain('data-psec-mode');
    expect(script).toContain('storageMode');
  }, 20000);

  it('resolves .env.local SITE_URL in health/state, surfaces missing i18n keys in checklist, and wires Studio UI modal & block enhancements', async () => {
    const handler = createStudioHandler({ rootDir: tmpRoot });

    // Remove .env and write SITE_URL in .env.local (matching Vite/Astro/doctor precedence)
    const envPath = path.join(tmpRoot, '.env');
    const envLocalPath = path.join(tmpRoot, '.env.local');
    const coreEnPath = path.join(tmpRoot, 'messages/core/en.json');
    const prevEnv = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf-8') : null;
    const prevLocal = fs.existsSync(envLocalPath) ? fs.readFileSync(envLocalPath, 'utf-8') : null;
    const prevCoreEn = fs.readFileSync(coreEnPath, 'utf-8');
    const prevAppUrl = process.env.APP_URL;
    const prevSiteUrl = process.env.SITE_URL;
    try {
      if (fs.existsSync(envPath)) fs.unlinkSync(envPath);
      fs.writeFileSync(envLocalPath, 'SITE_URL=https://acme-client-live.com\n', 'utf-8');
      delete process.env.APP_URL;
      delete process.env.SITE_URL;

      // Introduce a core-only message key missing from client/messages to trigger syncPreview.totalAdded > 0
      const coreEn = JSON.parse(prevCoreEn);
      coreEn.studio_test_missing_health_key = 'Missing Health Key';
      fs.writeFileSync(coreEnPath, JSON.stringify(coreEn, null, 2) + '\n', 'utf-8');

      const [stateRes, healthRes, htmlRes] = await Promise.all([
        invokeStudio(handler, { method: 'GET', url: '/api/state' }),
        invokeStudio(handler, { method: 'GET', url: '/api/health' }),
        invokeStudio(handler, { method: 'GET', url: '/', originalUrl: '/__studio/' }),
      ]);

      expect(stateRes.status).toBe(200);
      expect(stateRes.json.projectMeta?.env?.effectiveSiteUrl).toBe('https://acme-client-live.com');

      expect(healthRes.status).toBe(200);
      expect(
        healthRes.json.checks.some(
          (c: any) => c.level === 'ok' && c.message.includes('Production SITE_URL is set (https://acme-client-live.com)')
        )
      ).toBe(true);

      const i18nItem = healthRes.json.handoffChecklist.find((x: any) => x.id === 'i18n-content');
      expect(i18nItem?.passed).toBe(false);
      expect(i18nItem?.detail).toContain('missing key(s)');
      expect(i18nItem?.cli).toBe('i18n:sync-keys');

      expect(htmlRes.status).toBe(200);
      const script = htmlRes.text!.match(/<script\b[^>]*>([\s\S]*?)<\/script>/)![1];
      expect(() => new Function(script)).not.toThrow();
      expect(script).toContain('effectiveSiteUrl');
      expect(script).toContain('ct:icon');
      expect(script).toContain('ctHero:');
      expect(script).toContain('isEntryModalDirty');
      expect(script).toContain('data-sec-back-entry');
      expect(script).toContain("modalState?.type === 'health'");

      const propsMatch = script.match(/const DEFAULT_BLOCK_PROPS = (\{[\s\S]*?\n    \});/);
      expect(propsMatch).toBeTruthy();
      expect(propsMatch![1]).not.toContain('src/assets/uploads/');
      const defaultProps = new Function(`return ${propsMatch![1]};`)();
      expect(Array.isArray(defaultProps.PricingSection?.tiers)).toBe(true);
      expect(Array.isArray(defaultProps.ComparisonTable?.rows)).toBe(true);
      expect(Array.isArray(defaultProps.BentoGrid?.cards)).toBe(true);
      expect(Array.isArray(defaultProps.TestimonialMarquee?.items)).toBe(true);
      expect(Array.isArray(defaultProps.HeroCommandCli?.commands)).toBe(true);
    } finally {
      fs.writeFileSync(coreEnPath, prevCoreEn, 'utf-8');
      if (fs.existsSync(envLocalPath)) fs.unlinkSync(envLocalPath);
      if (prevLocal !== null) fs.writeFileSync(envLocalPath, prevLocal, 'utf-8');
      if (prevEnv !== null) fs.writeFileSync(envPath, prevEnv, 'utf-8');
      if (prevAppUrl !== undefined) process.env.APP_URL = prevAppUrl;
      if (prevSiteUrl !== undefined) process.env.SITE_URL = prevSiteUrl;
    }
  }, 20000);
});









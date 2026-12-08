import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter, stringifyFrontmatter } from '../../../scripts/lib/frontmatter.mjs';
import { applyBlueprintToConfig, BLUEPRINTS, VALID_BLUEPRINTS } from '../../../scripts/lib/blueprints.mjs';
import {
  ALL_SECTION_BLOCK_NAMES,
  buildBlocksCatalog,
  CLIENT_SECTION_YAML_EXAMPLES,
  extractPropsFromAstro,
  extractSectionArraySchemas,
  extractSectionDetailedSchemas,
  generateBlocksApi,
  generateClientBlocksReference,
  HERO_BLOCK_NAMES,
  MAX_BLOCKS_API_BYTES,
  renderBlocksApiMarkdown,
  STRUCTURAL_SECTION_NAMES,
} from '../../../scripts/lib/blocks-catalog.mjs';
import {
  getDocsMode,
  getModeStatus,
  restoreTemplateMode,
  switchToClientMode,
} from '../../../scripts/lib/docs-mode.mjs';
import {
  collectConfigImageRefs,
  collectSectionAssetRefs,
  findDisallowedClientImageRefs,
  findDisallowedPublicImages,
  findUnoptimizedPublicUploads,
  isAllowedPublicImageRelPath,
  isDisallowedPublicImageRef,
  isExistingAssetRef,
  suggestSrcAssetsPath,
} from '../../../scripts/lib/image-reference.mjs';
import { collectMdxAssetRefs } from '../../../scripts/lib/mdx-sections.mjs';
import { isPlaceholderSiteUrl, isPlaceholderSocialUrl } from '../../../scripts/lib/validate.mjs';
import { syncDictionaryKeys } from '../../../scripts/lib/i18n-sync.mjs';
import { applySiteSpec, validateSiteSpec } from '../../../scripts/lib/site-apply.mjs';
import {
  CLEAN_CLIENT_BLOCKS,
  CLEAN_CLIENT_TEMPLATES,
  inspectClientBlockRegistrations,
  inspectClientTemplateRegistrations,
} from '../../../scripts/lib/client-templates.mjs';
import { HERO_SECTION_NAMES, SECTION_BLOCK_NAMES } from '@/libs/ui/sections';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

function createSandboxWorkspace(tmpRoot: string) {
  for (const relFile of [
    'app.config.json',
    'client/config.json',
    'client/cms.json',
    'client/navigation.ts',
    'client/content.ts',
    '.pages.yml',
    'src/libs/config/theme-presets.json',
    'messages/core/en.json',
    'messages/core/fa.json',
  ]) {
    const src = path.join(repoRoot, relFile);
    const dest = path.join(tmpRoot, relFile);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
  for (const msgRel of ['client/messages/en.json', 'client/messages/fa.json']) {
    const src = path.join(repoRoot, msgRel);
    const dest = path.join(tmpRoot, msgRel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (fs.existsSync(src)) fs.copyFileSync(src, dest);
    else fs.writeFileSync(dest, '{}\n', 'utf-8');
  }
  fs.writeFileSync(
    path.join(tmpRoot, 'client/locales.json'),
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

  // Minimal astro.png / cover fallback for artwork lookup
  const heroArt = path.join(repoRoot, 'src/assets/hero/hero-0.jpg');
  if (fs.existsSync(heroArt)) {
    const destHero = path.join(tmpRoot, 'src/assets/hero/hero-0.jpg');
    fs.mkdirSync(path.dirname(destHero), { recursive: true });
    fs.copyFileSync(heroArt, destHero);
  }

  // Minimal home pages in en & fa so locale switches have valid targets
  for (const locale of ['en', 'fa']) {
    const homeDir = path.join(tmpRoot, 'src/content/pages/home');
    fs.mkdirSync(homeDir, { recursive: true });
    fs.writeFileSync(
      path.join(homeDir, `${locale}.mdx`),
      `---\ntitle: "${locale === 'fa' ? 'خانه' : 'Home'}"\nslug: ""\ndraft: false\n---\n\nHome body.\n`,
      'utf-8'
    );
  }
}

describe('Nested YAML Frontmatter & Agent DX Automation Tools', () => {
  let tmpRoot: string;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-dx-'));
    createSandboxWorkspace(tmpRoot);
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  describe('frontmatter.mjs nested YAML round-trip', () => {
    it('parses and serializes nested sections[] without polluting top-level keys', () => {
      const sample = {
        title: 'Landing Page',
        slug: 'landing',
        description: 'Composable page',
        hero: 'none',
        container: 'canvas',
        flushTop: true,
        image: './hero.png',
        draft: false,
        sections: [
          {
            block: 'LandingHeroSplit',
            props: {
              title: 'Nested Hero Title',
              image: './inner-hero.jpg',
              primaryCta: { label: 'Start', href: '/contact/' },
            },
          },
          {
            block: 'FeatureCardGrid',
            props: {
              columns: 3,
              items: [
                { title: 'Fast', description: 'Line one\nLine two', icon: 'bolt' },
                { title: 'RTL Native', description: 'Logical CSS', icon: 'globe' },
              ],
            },
          },
          {
            block: 'ProofStatsRow',
            props: {},
          },
        ],
        links: ['https://example.com', 'https://astro.build'],
      };

      const serialized = stringifyFrontmatter(sample, '\nBody note.\n');
      const { data, body } = parseFrontmatter(serialized) as { data: Record<string, any>; body: string };

      expect(data.title).toBe('Landing Page');
      expect(data.image).toBe('./hero.png');
      expect(data.flushTop).toBe(true);
      expect(data.draft).toBe(false);
      expect(Array.isArray(data.sections)).toBe(true);
      expect(data.sections).toHaveLength(3);
      expect(data.sections[0].block).toBe('LandingHeroSplit');
      expect(data.sections[0].props.title).toBe('Nested Hero Title');
      expect(data.sections[0].props.image).toBe('./inner-hero.jpg');
      expect(data.sections[0].props.primaryCta).toEqual({ label: 'Start', href: '/contact/' });
      expect(data.sections[1].props.columns).toBe(3);
      expect(data.sections[1].props.items).toHaveLength(2);
      expect(data.sections[1].props.items[0].description).toBe('Line one\nLine two');
      expect(data.sections[2].props).toEqual({});
      expect(data.links).toEqual(['https://example.com', 'https://astro.build']);

      // Verify multiline YAML sequence items containing URLs parse as strings rather than mappings
      const seqWithUrl = parseFrontmatter(
        '---\ntitle: "Links"\nslug: "links"\nmeta:\n  urls:\n    - https://example.com\n    - 12:30\n---\n\nBody\n'
      ) as { data: Record<string, any> };
      expect(seqWithUrl.data.meta.urls).toEqual(['https://example.com', '12:30']);

      // Verify inline YAML flow objects ({ k: v }) inside sequences, nested props, and URLs parse cleanly
      const flowYaml = parseFrontmatter(
        `---\ntitle: "Flow"\nslug: "flow"\nsections:\n  - block: LandingHeroSplit\n    props:\n      primaryCta: { label: "Docs", href: "https://example.com:8443/docs" }\n      featuresRow:\n        - { icon: "shield", label: "ISO Certified" }\n        - { icon: "bolt", label: "Fast Rollout" }\n      nestedArray: [{ a: 1, b: true }, { a: 2, b: false }]\n---\n\nBody\n`
      ) as { data: Record<string, any> };
      expect(flowYaml.data.sections[0].props.primaryCta).toEqual({
        label: 'Docs',
        href: 'https://example.com:8443/docs',
      });
      expect(flowYaml.data.sections[0].props.featuresRow).toEqual([
        { icon: 'shield', label: 'ISO Certified' },
        { icon: 'bolt', label: 'Fast Rollout' },
      ]);
      expect(flowYaml.data.sections[0].props.nestedArray).toEqual([
        { a: 1, b: true },
        { a: 2, b: false },
      ]);
      expect(body).toContain('Body note.');
    });
  });

  describe('Industry Blueprints (blueprints.mjs)', () => {
    it('every blueprint declares domain contentTypes applied cleanly to config', () => {
      for (const name of VALID_BLUEPRINTS) {
        const bp = (BLUEPRINTS as Record<string, any>)[name];
        expect(bp.contentTypes, `Blueprint ${name} missing contentTypes`).toBeDefined();
        const cfg: Record<string, any> = {
          content: {
            types: {
              pages: { enabled: true, base: '' },
              blog: { enabled: true, base: 'blog' },
              projects: { enabled: true, base: 'projects' },
            },
          },
        };
        applyBlueprintToConfig(cfg, name);
        expect(cfg.brand.preset).toBe(bp.preset);
        for (const typeKey of Object.keys(bp.contentTypes)) {
          expect(cfg.content.types[typeKey]).toBeDefined();
        }
      }
    });
  });

  describe('blocks:catalog (docs/BLOCKS-API.md)', () => {
    it('matches SectionComposer blocks, stays under 5 KB, and stays synchronized on disk', () => {
      const catalog = buildBlocksCatalog(repoRoot) as {
        heroes: Array<{ name: string; path: string }>;
        sections: Array<{ name: string; path: string }>;
        showcases: Array<{ name: string; path: string }>;
        chrome: Array<{ name: string; path: string }>;
        core: Array<{ name: string; path: string }>;
      };
      expect(catalog.heroes.map((h) => h.name)).toEqual([...HERO_SECTION_NAMES].sort());
      const sectionPlusComposer = [...SECTION_BLOCK_NAMES, 'SectionComposer'].filter(
        (n) => !HERO_SECTION_NAMES.includes(n as any)
      );
      expect(catalog.sections.map((s) => s.name)).toEqual(sectionPlusComposer.sort());
      expect(catalog.chrome.map((c) => c.name)).toEqual(['DefaultFooter', 'DefaultHeader', 'DefaultMobileDrawer']);
      expect(catalog.showcases).toHaveLength(0);
      expect(catalog.heroes.map((h) => h.name)).toContain('HomeHero');
      expect(catalog.sections.map((s) => s.name)).toEqual(
        expect.arrayContaining(['BentoGrid', 'SwipeableTabs', 'TestimonialMarquee', 'LatestPostsCarousel'])
      );
      expect(catalog.heroes.every((h) => h.path.startsWith('src/components/blocks/'))).toBe(true);

      const rendered = renderBlocksApiMarkdown(catalog);
      expect(Buffer.byteLength(rendered, 'utf-8')).toBeLessThan(MAX_BLOCKS_API_BYTES);

      const mode = getDocsMode(repoRoot);
      if (mode === 'template-dev') {
        const checkRes = generateBlocksApi({ rootDir: repoRoot, check: true });
        expect(checkRes.overBudget).toBe(false);
        expect(checkRes.changed).toBe(false);
        expect(checkRes.bytes).toBeLessThan(MAX_BLOCKS_API_BYTES - 1024);

        const clientRefCheck = generateClientBlocksReference({ rootDir: repoRoot, check: true });
        expect(clientRefCheck.changed).toBe(false);
        expect(clientRefCheck.markdown).toContain('CollectionBrowser');
        for (const name of ALL_SECTION_BLOCK_NAMES) {
          expect(clientRefCheck.markdown).toContain(`### ${name}`);
          expect(clientRefCheck.markdown).toContain(`- block: ${name}`);
        }
      } else {
        const clientRefCheck = generateClientBlocksReference({
          rootDir: repoRoot,
          check: true,
          outPath: path.join(repoRoot, 'docs', 'BLOCKS-REFERENCE.md'),
        });
        expect(clientRefCheck.changed).toBe(false);
      }
    });

    it('keeps ALL_SECTION_BLOCK_NAMES and AST arraySchemas in lockstep with Astro components', () => {
      const composerSrc = fs.readFileSync(path.join(repoRoot, 'src/components/core/SectionComposer.astro'), 'utf-8');
      const mapMatch = composerSrc.match(/const SECTION_COMPONENTS:\s*Record<SectionBlockName,\s*any>\s*=\s*\{([\s\S]*?)\};/);
      expect(mapMatch).toBeTruthy();
      const composerKeys = [...(mapMatch?.[1] || '').matchAll(/^\s*([A-Za-z0-9_]+),?\s*$/gm)].map((m) => m[1]);
      expect([...ALL_SECTION_BLOCK_NAMES].sort()).toEqual([...SECTION_BLOCK_NAMES].sort());
      expect([...ALL_SECTION_BLOCK_NAMES].sort()).toEqual(composerKeys.sort());
      expect([...HERO_BLOCK_NAMES].sort()).toEqual([...HERO_SECTION_NAMES].sort());
      expect(HERO_BLOCK_NAMES.length + STRUCTURAL_SECTION_NAMES.length).toBe(ALL_SECTION_BLOCK_NAMES.length);

      const schemas = extractSectionArraySchemas(repoRoot) as Record<string, any>;
      expect(schemas.FaqAccordion?.items?.kind).toBe('object[]');
      expect(schemas.FaqAccordion?.items?.fields.map((f: any) => f.name)).toEqual(['question', 'answer']);

      const tiersFields = schemas.PricingSection?.tiers?.fields || [];
      const featuresField = tiersFields.find((f: any) => f.name === 'features');
      const ctaField = tiersFields.find((f: any) => f.name === 'cta');
      expect(featuresField?.kind).toBe('string[]');
      expect(ctaField?.kind).toBe('object');
      expect(ctaField?.fields.map((f: any) => f.name)).toEqual(['label', 'href', 'icon', 'external']);

      const memberAvatar = schemas.TeamSection?.members?.fields.find((f: any) => f.name === 'avatar');
      expect(memberAvatar?.isImage).toBe(true);

      const cliCommands = schemas.HeroCommandCli?.commands?.fields.map((f: any) => f.name);
      expect(cliCommands).toEqual(['label', 'command']);

      const cmpValues = schemas.ComparisonTable?.rows?.fields.find((f: any) => f.name === 'values');
      expect(cmpValues?.kind).toBe('json');
    });

    it('validates every CLIENT_SECTION_YAML_EXAMPLES block and nested item field against AST props', () => {
      const detailed = extractSectionDetailedSchemas(repoRoot) as Record<
        string,
        Record<string, { fields?: Array<{ name: string }> }>
      >;

      for (const blockName of ALL_SECTION_BLOCK_NAMES) {
        const exampleYaml = (CLIENT_SECTION_YAML_EXAMPLES as Record<string, string>)[blockName];
        expect(exampleYaml, `Missing YAML example for ${blockName}`).toBeTruthy();

        const { data } = parseFrontmatter(`---\ntitle: "Example"\nslug: "example"\nsections:\n${exampleYaml}\n---\n`) as {
          data: { sections?: Array<{ block: string; props?: Record<string, any> }> };
        };
        expect(data.sections).toHaveLength(1);
        expect(data.sections?.[0]?.block).toBe(blockName);

        const compPath = path.join(repoRoot, 'src/components/blocks', `${blockName}.astro`);
        const { props: astProps } = extractPropsFromAstro(compPath) as {
          props: Array<{ name: string }>;
        };
        const allowedTopProps = new Set(astProps.map((p) => p.name));
        const exampleProps = data.sections?.[0]?.props ?? {};
        const blockDetails = detailed[blockName] ?? {};

        for (const [propKey, propVal] of Object.entries(exampleProps)) {
          expect(
            allowedTopProps.has(propKey),
            `${blockName}: unknown example prop "${propKey}"`
          ).toBe(true);

          const nestedFields = blockDetails[propKey]?.fields;
          if (!nestedFields) continue;
          const allowedSubFields = new Set(nestedFields.map((f) => f.name));
          const items = Array.isArray(propVal) ? propVal : [propVal];
          for (const item of items) {
            expect(typeof item, `${blockName}.${propKey} item must parse as an object`).toBe('object');
            for (const subKey of Object.keys(item)) {
              expect(
                allowedSubFields.has(subKey),
                `${blockName}.${propKey}: unknown nested field "${subKey}"`
              ).toBe(true);
            }
          }
        }
      }
    });
  });

  describe('Shared asset & placeholder validators (image-reference.mjs & validate.mjs)', () => {
    it('extracts nested section asset refs and validates confined relative/public paths cleanly', () => {
      const refs = collectSectionAssetRefs({
        block: 'ParallaxSection',
        props: {
          parallaxImage: './hero.jpg',
          bottomImage: '/brand/bottom.png',
          members: [{ name: 'Ali', avatar: '../../../assets/uploads/ali.webp' }],
        },
      });
      expect(refs).toEqual(['./hero.jpg', '/brand/bottom.png', '../../../assets/uploads/ali.webp']);

      const blogGroupDir = path.join(tmpRoot, 'src', 'content', 'blog', 'post-1');
      fs.mkdirSync(blogGroupDir, { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'src', 'assets', 'uploads'), { recursive: true });
      fs.writeFileSync(path.join(tmpRoot, 'src', 'assets', 'uploads', 'photo.webp'), 'x');
      fs.writeFileSync(path.join(tmpRoot, 'secret.txt'), 'nope');

      expect(isExistingAssetRef('../../../assets/uploads/photo.webp', tmpRoot, blogGroupDir)).toBe(true);
      expect(isExistingAssetRef('../../../assets/uploads/missing.webp', tmpRoot, blogGroupDir)).toBe(false);
      expect(isExistingAssetRef('../../../../secret.txt', tmpRoot, blogGroupDir)).toBe(false);

      fs.mkdirSync(path.join(tmpRoot, 'public', 'uploads'), { recursive: true });
      fs.writeFileSync(path.join(tmpRoot, 'public', 'uploads', 'raw.png'), 'x');
      fs.writeFileSync(path.join(tmpRoot, 'public', 'uploads', 'opt.webp'), 'x');
      fs.writeFileSync(path.join(tmpRoot, 'public', 'uploads', 'icon.svg'), '<svg/>');
      expect(findUnoptimizedPublicUploads(tmpRoot)).toEqual(['raw.png']);

      expect(isPlaceholderSiteUrl('https://example.com')).toBe(true);
      expect(isPlaceholderSiteUrl('https://acme.example')).toBe(true);
      expect(isPlaceholderSiteUrl('https://client-real.ir')).toBe(false);

      expect(isPlaceholderSocialUrl('https://instagram.com')).toBe(true);
      expect(isPlaceholderSocialUrl('https://instagram.com/yourhandle')).toBe(true);
      expect(isPlaceholderSocialUrl('https://instagram.com/realbrand')).toBe(false);
    });

    it('enforces strict public/* icon whitelist, flags disallowed root-relative refs in MDX & client/, and suggests src/assets/* replacements', () => {
      // Root favicons & PWA icons allowed; nested/arbitrary images rejected
      expect(isAllowedPublicImageRelPath('favicon.ico')).toBe(true);
      expect(isAllowedPublicImageRelPath('favicon.svg')).toBe(true);
      expect(isAllowedPublicImageRelPath('apple-touch-icon.png')).toBe(true);
      expect(isAllowedPublicImageRelPath('icon-192.png')).toBe(true);
      expect(isAllowedPublicImageRelPath('icon-512.png')).toBe(true);
      expect(isAllowedPublicImageRelPath('og-default.png')).toBe(false);
      expect(isAllowedPublicImageRelPath('images/hero.png')).toBe(false);
      expect(isAllowedPublicImageRelPath('brand/logo.svg')).toBe(false);

      expect(isDisallowedPublicImageRef('/favicon.svg')).toBe(false);
      expect(isDisallowedPublicImageRef('/icon-192.png')).toBe(false);
      expect(isDisallowedPublicImageRef('src/assets/uploads/hero.png')).toBe(false);
      expect(isDisallowedPublicImageRef('https://cdn.example.com/hero.jpg')).toBe(false);
      expect(isDisallowedPublicImageRef('/images/hero.png')).toBe(true);
      expect(isDisallowedPublicImageRef('/brand/logo.svg')).toBe(true);
      expect(isDisallowedPublicImageRef('public/uploads/pic.webp')).toBe(true);

      expect(suggestSrcAssetsPath('public/images/hero.png')).toBe('src/assets/uploads/hero.png');
      expect(suggestSrcAssetsPath('/brand/logo.svg')).toBe('src/assets/brand/logo.svg');
      expect(suggestSrcAssetsPath('/uploads/banner.jpg')).toBe('src/assets/uploads/banner.jpg');
      expect(suggestSrcAssetsPath('/og-default.png')).toBe('src/assets/og-default.png');
      expect(suggestSrcAssetsPath('/pic.png', { collection: 'blog', group: 'post-1' })).toBe(
        'src/assets/content/blog/post-1/pic.png'
      );

      // Write both whitelisted icons, non-image downloads/fonts/aistudio, and disallowed images to tmpRoot/public
      fs.mkdirSync(path.join(tmpRoot, 'public', 'images'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'public', 'brand'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'public', 'fonts'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'public', 'docs'), { recursive: true });
      fs.mkdirSync(path.join(tmpRoot, 'public', 'assets', 'aistudio'), { recursive: true });

      fs.writeFileSync(path.join(tmpRoot, 'public', 'favicon.ico'), 'ico');
      fs.writeFileSync(path.join(tmpRoot, 'public', 'favicon.svg'), '<svg/>');
      fs.writeFileSync(path.join(tmpRoot, 'public', 'apple-touch-icon.png'), 'png');
      fs.writeFileSync(path.join(tmpRoot, 'public', 'icon-192.png'), 'png');
      fs.writeFileSync(path.join(tmpRoot, 'public', 'icon-512.png'), 'png');
      fs.writeFileSync(path.join(tmpRoot, 'public', '_headers'), 'X-Frame-Options: DENY');
      fs.writeFileSync(path.join(tmpRoot, 'public', 'fonts', 'custom.woff2'), 'woff2');
      fs.writeFileSync(path.join(tmpRoot, 'public', 'docs', 'brochure.pdf'), 'pdf');
      fs.writeFileSync(path.join(tmpRoot, 'public', 'assets', 'aistudio', 'note.png'), 'png');
      fs.writeFileSync(path.join(tmpRoot, 'public', 'images', 'hero.png'), 'png');
      fs.writeFileSync(path.join(tmpRoot, 'public', 'brand', 'logo.svg'), '<svg/>');

      const disallowed = findDisallowedPublicImages(tmpRoot);
      expect(disallowed.map((d) => d.relPath)).toEqual([
        'public/brand/logo.svg',
        'public/images/hero.png',
      ]);
      expect(disallowed[0].suggestion).toBe('src/assets/brand/logo.svg');
      expect(disallowed[1].suggestion).toBe('src/assets/uploads/hero.png');

      // MDX scanner captures both markdown `![...](/...)` and HTML `<img src="/..." />`
      const mdxRefs = collectMdxAssetRefs(
        `\n<LandingHeroSplit image="/brand/hero.png" />\n\n![Gallery](/images/shot.jpg)\n\n<img src="/uploads/inline.webp" alt="x" />\n`
      );
      expect(mdxRefs).toContain('/brand/hero.png');
      expect(mdxRefs).toContain('/images/shot.jpg');
      expect(mdxRefs).toContain('/uploads/inline.webp');

      // client/ scanner flags <img src="/..."> and component image props while ignoring navigation links & favicons
      fs.mkdirSync(path.join(tmpRoot, 'client', 'blocks'), { recursive: true });
      fs.writeFileSync(
        path.join(tmpRoot, 'client', 'blocks', 'Promo.astro'),
        `---\n---\n<a href="/about/">About</a>\n<img src="/favicon.svg" alt="icon" />\n<img src="/images/promo.png" alt="bad" />\n<Hero image="/brand/banner.jpg" />\n`,
        'utf-8'
      );
      const clientIssues = findDisallowedClientImageRefs(tmpRoot);
      expect(clientIssues.map((i) => i.ref)).toEqual(['/brand/banner.jpg', '/images/promo.png']);
      expect(clientIssues[1].suggestion).toBe('src/assets/uploads/promo.png');

      // collectConfigImageRefs inspects logo, socialImage, hero overrides, and homeSections
      const cfgRefs = collectConfigImageRefs({
        brand: { logo: { light: '/brand/logo.svg', byLocale: { fa: { dark: 'src/assets/brand/fa.svg' } } } },
        site: { socialImage: { path: '/og-default.png' } },
        content: { types: { blog: { hero: { index: { image: '/images/blog-bg.jpg' } } } } },
        ui: { homeSections: [{ block: 'ParallaxSection', props: { parallaxImage: '/uploads/p.png' } }] },
      });
      expect(cfgRefs.filter((r) => isDisallowedPublicImageRef(r.ref)).map((r) => r.field)).toEqual([
        'brand.logo.light',
        'site.socialImage.path',
        'content.types.blog.hero.index.image',
        'ui.homeSections',
      ]);
    });
  });

  describe('i18n:sync-keys (i18n-sync.mjs)', () => {
    it('populates missing keys with English in defaultLocale and [TODO: <locale>] in others', () => {
      const targetDir = path.join(tmpRoot, 'src/components');
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(
        path.join(targetDir, 'SampleUsage.astro'),
        `---\n---\n<span>{m.${'custom_hero_badge'}({}, { locale })}</span>\n`,
        'utf-8'
      );

      const dry = syncDictionaryKeys(tmpRoot, { dryRun: true, compile: false }) as unknown as {
        totalAdded: number;
        addedByLocale: Record<string, string[]>;
      };
      expect(dry.totalAdded).toBeGreaterThanOrEqual(2);
      expect(dry.addedByLocale.en).toContain('custom_hero_badge');
      expect(dry.addedByLocale.fa).toContain('custom_hero_badge');

      const enBefore = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client/messages/en.json'), 'utf-8'));
      expect(enBefore.custom_hero_badge).toBeUndefined();

      const applied = syncDictionaryKeys(tmpRoot, { dryRun: false, compile: false }) as unknown as {
        addedByLocale: Record<string, string[]>;
      };
      expect(applied.addedByLocale.en).toContain('custom_hero_badge');

      const enAfter = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client/messages/en.json'), 'utf-8'));
      const faAfter = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client/messages/fa.json'), 'utf-8'));
      expect(enAfter.custom_hero_badge).toBe('Custom Hero Badge');
      expect(faAfter.custom_hero_badge).toBe('[TODO: fa] Custom Hero Badge');
    });

    it('extracts collection-scoped taxonomy keys for non-blog collections unless already covered by blog taxonomy', () => {
      // Seed blog taxonomy coverage explicitly in isolated fixture (independent of live client/messages)
      for (const loc of ['en', 'fa']) {
        const msgPath = path.join(tmpRoot, `client/messages/${loc}.json`);
        const current = JSON.parse(fs.readFileSync(msgPath, 'utf-8'));
        current.blog_category_engineering = loc === 'fa' ? 'مهندسی' : 'Engineering';
        current.blog_tag_i18n = loc === 'fa' ? 'چندزبانه‌سازی' : 'i18n';
        fs.writeFileSync(msgPath, JSON.stringify(current, null, 2), 'utf-8');
      }

      const servicesEntryDir = path.join(tmpRoot, 'src/content/services/cardiology');
      fs.mkdirSync(servicesEntryDir, { recursive: true });
      fs.writeFileSync(
        path.join(servicesEntryDir, 'en.mdx'),
        `---\ntitle: "Cardiology"\nslug: "cardiology"\ncategories: ["heart-care", "engineering"]\ntags: ["telehealth", "i18n"]\ndraft: false\n---\n\nService body.\n`,
        'utf-8'
      );

      syncDictionaryKeys(tmpRoot, { dryRun: false, compile: false });

      const enAfter = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client/messages/en.json'), 'utf-8'));
      const faAfter = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client/messages/fa.json'), 'utf-8'));
      expect(enAfter['services_category_heart-care']).toBe('Heart Care');
      expect(enAfter.services_tag_telehealth).toBe('Telehealth');
      expect(faAfter['services_category_heart-care']).toBe('[TODO: fa] Heart Care');
      expect(faAfter.services_tag_telehealth).toBe('[TODO: fa] Telehealth');
      // Shared keys already present as blog_category_engineering / blog_tag_i18n should not be duplicated
      expect(enAfter.services_category_engineering).toBeUndefined();
      expect(enAfter.services_tag_i18n).toBeUndefined();
    });
  });

  describe('site:apply (site-apply.mjs)', () => {
    it('validates invalid specs cleanly without mutating files', () => {
      const errors = validateSiteSpec(
        {
          blueprint: 'unknown-bp',
          site: { contactEmail: 'not-an-email', url: 'ftp://invalid.local' },
          brand: { preset: 'neon', primaryColor: 'red' },
          ui: {
            homeSections: [{ block: 'FakeSectionBlock', props: {} }],
            navigation: {
              pages: [{ label: 'Missing Group' }],
              footerColumns: [{ key: 'col1', items: [{ label: 'Broken' }] }],
            },
          },
          pages: {
            about: { slug: '/about/' },
          },
          entries: {
            nonexistent: { item1: { title: 'Test' } },
          },
        },
        { rootDir: tmpRoot }
      );
      expect(errors.length).toBeGreaterThanOrEqual(9);

      const extraErrors = validateSiteSpec(
        {
          ui: { ctaPage: '../bad' },
          redirects: [{ from: '/old/', to: '/old/', status: 301 }],
          pages: { '../bad-page': { title: 'Bad' } },
          entries: { blog: { '../bad-post': { title: 'Bad' } } },
        },
        { rootDir: tmpRoot }
      );
      expect(extraErrors.length).toBeGreaterThanOrEqual(4);
    });

    it('supports --dry-run without disk writes and applies complete multi-locale specs in full mode', () => {
      const logoSrc = path.join(tmpRoot, 'logo-source.svg');
      fs.writeFileSync(logoSrc, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24"/></svg>');

      const spec = {
        blueprint: 'medical',
        site: {
          name: 'Tehran Care Clinic',
          shortName: 'Tehran Care',
          description: 'Specialist outpatient clinic',
          contactEmail: 'care@example.com',
        },
        brand: {
          preset: 'emerald',
          logo: {
            light: 'logo-source.svg',
            showText: true,
          },
        },
        locale: {
          typography: {
            fa: { bodyPreset: 'vazirmatn' },
          },
        },
        ui: {
          ctaPage: 'services',
          navigation: {
            footerColumns: [
              {
                key: 'clinic',
                titles: { en: 'Clinic', fa: 'کلینیک' },
                items: [{ group: 'services', labels: { en: 'Services', fa: 'خدمات' } }],
              },
            ],
          },
          homeSections: [
            { block: 'HeroCenteredEditorial', props: { titleLead: 'Modern Healthcare' } },
            { block: 'CtaBanner', props: { title: 'Book an appointment' } },
          ],
        },
        pages: {
          services: {
            hero: 'none',
            container: 'canvas',
            flushTop: true,
            nav: { icon: 'heart' },
            publish: true,
            locales: {
              en: { title: 'Our Services', slug: 'services', description: 'Medical services overview' },
              fa: { title: 'خدمات ما', slug: 'خدمات', description: 'معرفی خدمات درمانی' },
            },
            sections: [
              { block: 'LandingHeroSplit', props: { title: 'Specialist Care' } },
              { block: 'FaqAccordion', props: { heading: 'FAQ' } },
            ],
          },
        },
        entries: {
          services: {
            'cardiology-visit': {
              publish: true,
              department: 'cardiology',
              accepting_patients: true,
              locales: {
                en: { title: 'Cardiology Clinic', slug: 'cardiology', description: 'Heart diagnostics' },
                fa: { title: 'کلینیک قلب', slug: 'قلب', description: 'تشخیص و درمان بیماری‌های قلبی' },
              },
            },
          },
        },
        messages: {
          en: { common_get_started: 'Book Visit' },
          fa: { common_get_started: 'رزرو نوبت' },
        },
      };

      const dryResult = applySiteSpec(spec, { rootDir: tmpRoot, dryRun: true, skipAssets: true });
      expect(dryResult.ok).toBe(true);
      expect(dryResult.dryRun).toBe(true);
      expect(fs.existsSync(path.join(tmpRoot, 'src/content/pages/services/en.mdx'))).toBe(false);
      expect(fs.existsSync(path.join(tmpRoot, 'src/assets/brand/logo.svg'))).toBe(false);

      const realResult = applySiteSpec(spec, { rootDir: tmpRoot, dryRun: false, skipAssets: true });
      expect(realResult.ok).toBe(true);
      expect(realResult.copiedBrandFiles).toEqual(['src/assets/brand/logo.svg']);
      expect(fs.existsSync(path.join(tmpRoot, 'src/assets/brand/logo.svg'))).toBe(true);

      const clientCfg = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client/config.json'), 'utf-8'));
      expect(clientCfg.site.name).toBe('Tehran Care Clinic');
      expect(clientCfg.brand.logo.light).toBe('src/assets/brand/logo.svg');
      expect(clientCfg.ui.ctaPage).toBe('services');
      expect(clientCfg.ui.homeSections).toHaveLength(2);
      expect(clientCfg.ui.navigation.pages.some((p: any) => p.group === 'services' && p.icon === 'heart')).toBe(true);
      expect(clientCfg.content.types.services).toBeDefined();

      // Services page has nested sections preserved cleanly
      const servicesEn = fs.readFileSync(path.join(tmpRoot, 'src/content/pages/services/en.mdx'), 'utf-8');
      const parsedPage = parseFrontmatter(servicesEn) as { data: Record<string, any> };
      expect(parsedPage.data.title).toBe('Our Services');
      expect(parsedPage.data.sections).toHaveLength(2);
      expect(parsedPage.data.sections[0].block).toBe('LandingHeroSplit');

      // Custom collection entry from medical blueprint written cleanly
      const serviceFa = fs.readFileSync(path.join(tmpRoot, 'src/content/services/cardiology-visit/fa.mdx'), 'utf-8');
      const parsedService = parseFrontmatter(serviceFa) as { data: Record<string, any> };
      expect(parsedService.data.department).toBe('cardiology');
      expect(parsedService.data.accepting_patients).toBe(true);
      expect(parsedService.data.draft).toBe(false);

      // Synced & overridden messages
      const enMsgs = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client/messages/en.json'), 'utf-8'));
      const faMsgs = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client/messages/fa.json'), 'utf-8'));
      expect(faMsgs.common_get_started).toBe('رزرو نوبت');
      expect(enMsgs.services_field_department).toBe('Department');
      expect(faMsgs.services_field_department).toBe('[TODO: fa] Department');

      // .pages.yml synced with services collection from medical blueprint
      const pagesYml = fs.readFileSync(path.join(tmpRoot, '.pages.yml'), 'utf-8');
      expect(pagesYml).toContain('name: services');
      const errorsExtraBrand = validateSiteSpec(
        {
          brand: { darkThemeColor: 'not-hex' },
        },
        { rootDir: tmpRoot }
      );
      expect(errorsExtraBrand.some((e) => e.includes('darkThemeColor'))).toBe(true);
    }, 20000);
  });

  describe('Dual-mode documentation switcher (docs-mode.mjs)', () => {
    it('switches template-dev docs/skills to /docs-client and restores cleanly from backup', () => {
      fs.writeFileSync(path.join(tmpRoot, 'AGENTS.md'), '# Template AGENTS\n', 'utf-8');
      fs.mkdirSync(path.join(tmpRoot, '.agents', 'skills', 'astro-i18n-starter'), { recursive: true });
      fs.writeFileSync(
        path.join(tmpRoot, '.agents', 'skills', 'astro-i18n-starter', 'SKILL.md'),
        '# Template Skill\n',
        'utf-8'
      );
      fs.mkdirSync(path.join(tmpRoot, 'docs', 'deploy'), { recursive: true });
      fs.writeFileSync(path.join(tmpRoot, 'docs', 'PRD.md'), '# PRD\n', 'utf-8');
      fs.writeFileSync(path.join(tmpRoot, 'docs', 'BLOCKS-API.md'), '# BLOCKS-API\n', 'utf-8');
      fs.writeFileSync(path.join(tmpRoot, 'docs', 'deploy', 'nginx.conf'), 'server {}\n', 'utf-8');

      fs.mkdirSync(path.join(tmpRoot, 'docs-human'), { recursive: true });
      fs.writeFileSync(path.join(tmpRoot, 'docs-human', 'GUIDE-FA.md'), '# Human Guide\n', 'utf-8');

      // Copy real docs-client package into sandbox
      fs.cpSync(path.join(repoRoot, 'docs-client'), path.join(tmpRoot, 'docs-client'), {
        recursive: true,
      });

      expect(getDocsMode(tmpRoot)).toBe('template-dev');

      const dry = switchToClientMode(tmpRoot, { dryRun: true });
      expect(dry.dryRun).toBe(true);
      expect(getDocsMode(tmpRoot)).toBe('template-dev');
      expect(fs.existsSync(path.join(tmpRoot, 'docs', 'PRD.md'))).toBe(true);

      const res = switchToClientMode(tmpRoot, { dryRun: false, backup: true });
      expect(res.ok).toBe(true);
      expect(res.alreadyActive).toBe(false);
      expect(getDocsMode(tmpRoot)).toBe('client');

      const status = getModeStatus(tmpRoot);
      expect(status.mode).toBe('client');
      expect(status.activeSkills).toEqual(['client-site-builder']);
      expect(status.activeDocs).toEqual(['BLOCKS-REFERENCE.md', 'GUIDE-FA.md']);
      expect(status.hasBackup).toBe(true);
      expect(fs.readFileSync(path.join(tmpRoot, 'AGENTS.md'), 'utf-8')).toContain(
        'Client Website Build Manual'
      );
      // Preserves docs/deploy/* and docs-human/*
      expect(fs.existsSync(path.join(tmpRoot, 'docs', 'deploy', 'nginx.conf'))).toBe(true);
      expect(fs.existsSync(path.join(tmpRoot, 'docs-human', 'GUIDE-FA.md'))).toBe(true);

      // Creates tool-level core isolation guards without blocking client/ or src/content/
      const aiIgnore = fs.readFileSync(path.join(tmpRoot, '.aiignore'), 'utf-8');
      const cursorIgnore = fs.readFileSync(path.join(tmpRoot, '.cursorignore'), 'utf-8');
      expect(aiIgnore).toBe(cursorIgnore);
      const ignoredEntries = aiIgnore
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#'));
      expect(ignoredEntries).toContain('src/components/');
      expect(ignoredEntries).toContain('src/layouts/');
      expect(ignoredEntries).toContain('src/views/');
      expect(ignoredEntries).not.toContain('src/content/');
      expect(ignoredEntries).not.toContain('client/');

      const claudeSettings = JSON.parse(
        fs.readFileSync(path.join(tmpRoot, '.claude', 'settings.json'), 'utf-8')
      ) as { permissions: { deny: string[] } };
      expect(claudeSettings.permissions.deny).toContain('Read(src/components/**)');
      expect(claudeSettings.permissions.deny).toContain('Edit(src/layouts/**)');
      expect(claudeSettings.permissions.deny).not.toContain('Read(src/content/**)');
      expect(claudeSettings.permissions.deny).not.toContain('Edit(client/**)');

      // Idempotent second call
      const again = switchToClientMode(tmpRoot, { dryRun: false });
      expect(again.alreadyActive).toBe(true);

      // Restore template-dev mode
      const restored = restoreTemplateMode(tmpRoot);
      expect(restored.ok).toBe(true);
      expect(getDocsMode(tmpRoot)).toBe('template-dev');
      expect(fs.readFileSync(path.join(tmpRoot, 'AGENTS.md'), 'utf-8')).toContain('Template AGENTS');
      expect(fs.existsSync(path.join(tmpRoot, 'docs', 'PRD.md'))).toBe(true);
      expect(fs.existsSync(path.join(tmpRoot, 'docs-human', 'GUIDE-FA.md'))).toBe(true);
      expect(fs.existsSync(path.join(tmpRoot, '.agents', 'skills', 'astro-i18n-starter', 'SKILL.md'))).toBe(
        true
      );
      expect(fs.existsSync(path.join(tmpRoot, '.agents', 'skills', 'client-site-builder'))).toBe(false);
      expect(fs.existsSync(path.join(tmpRoot, '.aiignore'))).toBe(false);
      expect(fs.existsSync(path.join(tmpRoot, '.cursorignore'))).toBe(false);
      expect(fs.existsSync(path.join(tmpRoot, '.claude'))).toBe(false);
    });

    it('keeps scripts/schemas/site-spec.schema.json enums and key field types synchronized with app.ts', async () => {
      const schemaRules = await import('../../../scripts/lib/schema-rules.mjs');
      const { VALID_BLUEPRINTS } = await import('../../../scripts/lib/blueprints.mjs');
      const schema = JSON.parse(
        fs.readFileSync(path.join(repoRoot, 'scripts', 'schemas', 'site-spec.schema.json'), 'utf-8')
      );

      expect(schema.properties.blueprint.enum).toEqual(VALID_BLUEPRINTS);
      expect(schema.properties.site.properties.robotsPolicy.enum).toEqual([...schemaRules.VALID_ROBOTS_POLICIES]);
      expect(schema.properties.brand.properties.preset.enum).toEqual([...schemaRules.BRAND_PRESET_KEYS]);
      expect(schema.definitions.localeTypography.properties.bodyPreset.enum).toEqual([...schemaRules.TYPOGRAPHY_PRESET_KEYS]);
      expect(schema.definitions.localeTypography.properties.letterSpacing.enum).toEqual([
        ...schemaRules.TYPOGRAPHY_LETTER_SPACING_MODES,
      ]);
      expect(schema.properties.brand.properties.socialCardMode.enum).toEqual([...schemaRules.SOCIAL_CARD_MODES]);
      expect(schema.properties.brand.properties.defaultTheme.enum).toEqual([...schemaRules.THEME_MODES]);
      expect(schema.properties.business.properties.type.enum).toEqual([...schemaRules.BUSINESS_TYPES]);
      expect(schema.properties.api.properties.provider.enum).toEqual([...schemaRules.API_PROVIDERS]);
      expect(schema.definitions.sectionBlock.properties.block.anyOf?.[0]?.enum).toEqual(
        ALL_SECTION_BLOCK_NAMES
      );
      expect(schema.definitions.sectionBlock.properties.block.anyOf).toHaveLength(2);

      // Key parity with src/libs/config/app.ts
      const authorProps = schema.properties.site.properties.authors.additionalProperties.properties;
      expect(authorProps.jobTitle).toBeDefined();
      expect(authorProps.description).toBeDefined();
      expect(authorProps.role).toBeUndefined();
      expect(authorProps.bio).toBeUndefined();

      expect(schema.properties.cookies.properties.consentVersion.type).toBe('integer');
      expect(schema.properties.ui.properties.topBanner.properties.dismissVersion.type).toBe('integer');
      expect(schema.properties.api.properties.topics.items.properties.label).toBeDefined();
      expect(schema.properties.ui.properties.navigation.properties.slots.properties.header).toBeDefined();
      expect(schema.properties.ui.properties.navigation.properties.slots.properties.drawer).toBeDefined();
      expect(schema.properties.ui.properties.navigation.properties.slots.properties.legal).toBeDefined();

      // Shorthand & object support parity with scripts/lib/site-apply.mjs
      expect(schema.properties.site.properties.socialImage.oneOf).toHaveLength(2);
      expect(schema.properties.site.properties.socialImageWidth.type).toBe('integer');
      expect(schema.properties.site.properties.socialImageHeight.type).toBe('integer');
      expect(schema.properties.brand.properties.appleTouchIcon.oneOf).toHaveLength(2);
    });

    it('validates all preset examples under scripts/schemas/examples/*.site-spec.json and applies cleanly', async () => {
      const examplesDir = path.join(repoRoot, 'scripts', 'schemas', 'examples');
      const schema = JSON.parse(
        fs.readFileSync(path.join(repoRoot, 'scripts', 'schemas', 'site-spec.schema.json'), 'utf-8')
      );
      const files = fs.readdirSync(examplesDir).filter((f) => f.endsWith('.site-spec.json')).sort();
      expect(files).toEqual([
        'agency.site-spec.json',
        'corporate.site-spec.json',
        'legal.site-spec.json',
        'medical.site-spec.json',
      ]);

      for (const file of files) {
        const spec = JSON.parse(fs.readFileSync(path.join(examplesDir, file), 'utf-8'));
        expect(validateSiteSpec(spec, { rootDir: tmpRoot })).toEqual([]);
        for (const key of Object.keys(spec)) {
          if (key === '$schema') continue;
          expect(schema.properties[key], `${file}: unknown top-level key ${key}`).toBeDefined();
        }
      }

      const corporateSpec = JSON.parse(
        fs.readFileSync(path.join(examplesDir, 'corporate.site-spec.json'), 'utf-8')
      );
      const result = applySiteSpec(corporateSpec, { rootDir: tmpRoot, dryRun: false, skipAssets: true });
      expect(result.ok).toBe(true);
      const homeFa = fs.readFileSync(path.join(tmpRoot, 'src/content/pages/home/fa.mdx'), 'utf-8');
      const parsedHomeFa = parseFrontmatter(homeFa) as { data: Record<string, any> };
      expect(parsedHomeFa.data.sections).toHaveLength(3);
      expect(parsedHomeFa.data.sections[0].block).toBe('LandingHeroSplit');

      // Test shared spec-examples resolver + CLI wizard builder with legal preset
      const { listSpecExamples, resolveSpecExampleOrFile } = await import('../../../scripts/lib/spec-examples.mjs');
      const { buildWizardSpecFromChoices } = await import('../../../scripts/site-wizard.mjs');
      const listed = listSpecExamples(repoRoot);
      expect(listed.map((e) => e.id)).toContain('legal');
      const resolvedLegal = resolveSpecExampleOrFile('legal', repoRoot);
      const wizardSpec: Record<string, any> = buildWizardSpecFromChoices({
        baseSpec: resolvedLegal.spec,
        name: 'Amini Law Partners',
        contactEmail: 'info@amini-law.example',
        robotsPolicy: 'staging-noindex',
        typography: {
          en: { bodyPreset: 'jakarta' },
          fa: { bodyPreset: 'vazirmatn' },
        },
        defaultLocale: 'fa',
      });
      expect(wizardSpec.site.robotsPolicy).toBe('staging-noindex');
      expect(wizardSpec.locale.typography.en.bodyPreset).toBe('jakarta');
      expect(wizardSpec.locale.typography.fa.bodyPreset).toBe('vazirmatn');
      expect(validateSiteSpec(wizardSpec, { rootDir: tmpRoot })).toEqual([]);
      const legalRes = applySiteSpec(wizardSpec, { rootDir: tmpRoot, dryRun: false, skipAssets: true });
      expect(legalRes.ok).toBe(true);
      const practiceFa = fs.readFileSync(
        path.join(tmpRoot, 'src/content/practices/corporate-governance/fa.mdx'),
        'utf-8'
      );
      const parsedPracticeFa = parseFrontmatter(practiceFa) as { data: Record<string, any> };
      expect(parsedPracticeFa.data.practice_area).toBe('corporate');
      expect(parsedPracticeFa.data.draft).toBe(false);
    }, 25000);

    it('validates all *.site-spec.json examples and shorthand specs directly against scripts/schemas/site-spec.schema.json (Draft-07)', () => {
      const rootSchema = JSON.parse(
        fs.readFileSync(path.join(repoRoot, 'scripts', 'schemas', 'site-spec.schema.json'), 'utf-8')
      );

      const resolveRef = (ref: string): Record<string, any> => {
        if (!ref.startsWith('#/')) throw new Error(`Unsupported $ref: ${ref}`);
        const parts = ref.slice(2).split('/');
        let node: any = rootSchema;
        for (const part of parts) {
          node = node?.[part];
        }
        if (!node || typeof node !== 'object') {
          throw new Error(`Unresolved $ref: ${ref}`);
        }
        return node;
      };

      const matchesPrimitiveType = (val: unknown, t: string): boolean => {
        if (t === 'null') return val === null;
        if (t === 'boolean') return typeof val === 'boolean';
        if (t === 'string') return typeof val === 'string';
        if (t === 'integer') return typeof val === 'number' && Number.isInteger(val);
        if (t === 'number') return typeof val === 'number' && Number.isFinite(val);
        if (t === 'array') return Array.isArray(val);
        if (t === 'object') return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
        return false;
      };

      const validateAgainstSchema = (
        value: unknown,
        rawSchema: Record<string, any>,
        pointer = '$'
      ): string[] => {
        const schema = rawSchema.$ref ? resolveRef(rawSchema.$ref) : rawSchema;
        const errors: string[] = [];

        if (Array.isArray(schema.oneOf)) {
          const branchErrors = schema.oneOf.map((branch: Record<string, any>) =>
            validateAgainstSchema(value, branch, pointer)
          );
          const matchCount = branchErrors.filter((errs: string[]) => errs.length === 0).length;
          if (matchCount !== 1) {
            errors.push(`${pointer}: expected exactly 1 oneOf branch to match (matched ${matchCount})`);
          }
          return errors;
        }

        if (schema.type !== undefined) {
          const allowedTypes = Array.isArray(schema.type) ? schema.type : [schema.type];
          if (!allowedTypes.some((t: string) => matchesPrimitiveType(value, t))) {
            errors.push(`${pointer}: expected type ${allowedTypes.join('|')}, got ${value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value}`);
            return errors;
          }
        }

        if (Array.isArray(schema.enum)) {
          if (!schema.enum.some((candidate: unknown) => JSON.stringify(candidate) === JSON.stringify(value))) {
            errors.push(`${pointer}: value ${JSON.stringify(value)} not in enum [${schema.enum.join(', ')}]`);
          }
        }

        if (typeof value === 'string') {
          if (typeof schema.minLength === 'number' && value.length < schema.minLength) {
            errors.push(`${pointer}: length ${value.length} < minLength ${schema.minLength}`);
          }
          if (typeof schema.pattern === 'string') {
            const re = new RegExp(schema.pattern);
            if (!re.test(value)) {
              errors.push(`${pointer}: "${value}" does not match pattern ${schema.pattern}`);
            }
          }
        }

        if (typeof value === 'number') {
          if (typeof schema.minimum === 'number' && value < schema.minimum) {
            errors.push(`${pointer}: ${value} < minimum ${schema.minimum}`);
          }
          if (typeof schema.maximum === 'number' && value > schema.maximum) {
            errors.push(`${pointer}: ${value} > maximum ${schema.maximum}`);
          }
        }

        if (Array.isArray(value)) {
          if (typeof schema.minItems === 'number' && value.length < schema.minItems) {
            errors.push(`${pointer}: array length ${value.length} < minItems ${schema.minItems}`);
          }
          if (schema.items && typeof schema.items === 'object') {
            value.forEach((item, idx) => {
              errors.push(...validateAgainstSchema(item, schema.items, `${pointer}[${idx}]`));
            });
          }
        }

        if (value && typeof value === 'object' && !Array.isArray(value)) {
          const obj = value as Record<string, unknown>;
          if (Array.isArray(schema.required)) {
            for (const reqKey of schema.required) {
              if (!Object.prototype.hasOwnProperty.call(obj, reqKey)) {
                errors.push(`${pointer}: missing required property "${reqKey}"`);
              }
            }
          }
          const props = schema.properties && typeof schema.properties === 'object' ? schema.properties : {};
          for (const [key, propVal] of Object.entries(obj)) {
            if (Object.prototype.hasOwnProperty.call(props, key)) {
              errors.push(...validateAgainstSchema(propVal, props[key], `${pointer}.${key}`));
            } else if (schema.additionalProperties === false) {
              errors.push(`${pointer}.${key}: additional property not allowed`);
            } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
              errors.push(
                ...validateAgainstSchema(propVal, schema.additionalProperties, `${pointer}.${key}`)
              );
            }
          }
        }

        return errors;
      };

      const examplesDir = path.join(repoRoot, 'scripts', 'schemas', 'examples');
      const files = fs.readdirSync(examplesDir).filter((f) => f.endsWith('.site-spec.json')).sort();
      for (const file of files) {
        const spec = JSON.parse(fs.readFileSync(path.join(examplesDir, file), 'utf-8'));
        expect(validateAgainstSchema(spec, rootSchema), `Schema errors in ${file}`).toEqual([]);
      }

      const shorthandSpec = {
        blueprint: 'agency',
        site: {
          name: 'Shorthand Co',
          robotsPolicy: 'index',
          socialImage: 'og-custom.png',
          socialImageWidth: 1200,
          socialImageHeight: 630,
        },
        brand: {
          preset: 'cobalt',
          appleTouchIcon: 'touch.png',
          logo: {
            light: '/brand/logo.svg',
            showText: true,
            byLocale: {
              fa: { light: '/brand/logo-fa.svg', alt: 'لوگو', width: 120, height: 32 },
            },
          },
        },
        blog: {
          postsPerPage: 12,
          showReadingTime: false,
          showTableOfContents: true,
          showRelatedPosts: false,
        },
        ui: {
          quickContact: { enabled: true, mobileOnly: false, channels: ['phone', 'whatsapp'] },
          navigation: {
            menus: [
              {
                id: 'main-nav',
                displayMode: 'dropdown',
                items: [
                  { group: 'home', icon: 'home' },
                  {
                    id: 'services-branch',
                    labels: { en: 'Services' },
                    children: [{ group: 'pricing' }],
                  },
                ],
              },
            ],
            slots: { header: 'main-nav', headerDisplayMode: 'dropdown', footerMode: 'append' },
            footerColumns: [
              {
                key: 'resources',
                titles: { en: 'Resources' },
                items: [{ contentType: 'blog' }, { group: 'about' }],
              },
            ],
          },
        },
      };
      expect(validateAgainstSchema(shorthandSpec, rootSchema)).toEqual([]);
      expect(validateSiteSpec(shorthandSpec, { rootDir: tmpRoot })).toEqual([]);

      const malformedSpec = {
        unknownTopKey: true,
        site: { robotsPolicy: 'allow-all' },
        brand: { primaryColor: 'red' },
        ui: { quickContact: { channels: ['icq'] } },
      };
      const badErrors = validateAgainstSchema(malformedSpec, rootSchema);
      expect(badErrors.some((e) => e.includes('$.unknownTopKey'))).toBe(true);
      expect(badErrors.some((e) => e.includes('$.site.robotsPolicy'))).toBe(true);
      expect(badErrors.some((e) => e.includes('$.brand.primaryColor'))).toBe(true);
      expect(badErrors.some((e) => e.includes('$.ui.quickContact.channels[0]'))).toBe(true);
    });

    it('normalizes brand.icons[].purpose to "any", rejects invalid brand icons, and supports clearCms for Layer 3 overrides', () => {
      // 1. Validation catches invalid brand.appleTouchIcon & brand.icons
      const invalidErrs = validateSiteSpec(
        {
          site: { name: 'Bad Icons Co' },
          brand: {
            appleTouchIcon: { file: '', size: -1 },
            icons: [{ file: '', size: 0, purpose: 123 as never }],
          },
        },
        { rootDir: tmpRoot }
      );
      expect(invalidErrs.some((e) => e.includes('brand.appleTouchIcon'))).toBe(true);
      expect(invalidErrs.some((e) => e.includes('brand.icons[0].file'))).toBe(true);
      expect(invalidErrs.some((e) => e.includes('brand.icons[0].size'))).toBe(true);
      expect(invalidErrs.some((e) => e.includes('brand.icons[0].purpose'))).toBe(true);

      // 2. Seed Layer 3 client/cms.json override to test shadowing detection & clearCms
      fs.writeFileSync(
        path.join(tmpRoot, 'client', 'cms.json'),
        JSON.stringify({ site: { contactEmail: 'old-cms@example.com' }, business: { phone: '000' } }, null, 2),
        'utf-8'
      );

      const iconSpec = {
        site: { name: 'Icons Parity Co', contactEmail: 'new-dev@example.com' },
        brand: {
          preset: 'emerald',
          appleTouchIcon: { file: 'custom-touch.png', size: 152 },
          icons: [
            { file: 'custom-192.png', size: 192 },
            { file: 'custom-512.png', size: 512, purpose: 'maskable' },
          ],
        },
      };
      expect(validateSiteSpec(iconSpec, { rootDir: tmpRoot })).toEqual([]);

      // Apply without clearCms preserves cms.json and reports cmsShadowingPaths
      const keepCmsRes = applySiteSpec(iconSpec, { rootDir: tmpRoot, dryRun: false, skipAssets: true });
      expect(keepCmsRes.ok).toBe(true);
      expect(keepCmsRes.cmsCleared).toBe(false);
      expect(keepCmsRes.cmsShadowingPaths).toEqual(['site.contactEmail', 'business.phone']);

      const writtenCfg = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client', 'config.json'), 'utf-8'));
      expect(writtenCfg.brand.appleTouchIcon).toEqual({ file: 'custom-touch.png', size: 152 });
      expect(writtenCfg.brand.icons).toEqual([
        { file: 'custom-192.png', size: 192, purpose: 'any' },
        { file: 'custom-512.png', size: 512, purpose: 'maskable' },
      ]);
      expect(
        JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client', 'cms.json'), 'utf-8')).site.contactEmail
      ).toBe('old-cms@example.com');

      // Apply with clearCms resets client/cms.json to {}
      const clearCmsRes = applySiteSpec(iconSpec, {
        rootDir: tmpRoot,
        dryRun: false,
        skipAssets: true,
        clearCms: true,
      });
      expect(clearCmsRes.ok).toBe(true);
      expect(clearCmsRes.cmsCleared).toBe(true);
      expect(clearCmsRes.cmsShadowingPaths).toEqual([]);
      expect(JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client', 'cms.json'), 'utf-8'))).toEqual({});
    }, 25000);

    it('validates and applies spec.blog and spec.brand.logo.byLocale cleanly', () => {
      const faLogoSrc = path.join(tmpRoot, 'logo-fa.svg');
      fs.writeFileSync(
        faLogoSrc,
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>'
      );

      const badErrors = validateSiteSpec(
        {
          brand: {
            logo: {
              byLocale: {
                zz: { light: '/brand/logo.svg' },
                fa: { light: 'missing-fa.svg', width: 0 },
              },
            },
          },
          blog: {
            postsPerPage: 0,
            showReadingTime: 'yes' as never,
          },
        },
        { rootDir: tmpRoot }
      );
      expect(badErrors.some((e) => e.includes('brand.logo.byLocale.zz'))).toBe(true);
      expect(badErrors.some((e) => e.includes('brand.logo.byLocale.fa.light'))).toBe(true);
      expect(badErrors.some((e) => e.includes('brand.logo.byLocale.fa.width'))).toBe(true);
      expect(badErrors.some((e) => e.includes('blog.postsPerPage'))).toBe(true);
      expect(badErrors.some((e) => e.includes('blog.showReadingTime'))).toBe(true);

      const validSpec = {
        site: { name: 'Locale Logo Co' },
        brand: {
          logo: {
            showText: true,
            byLocale: {
              fa: { light: 'logo-fa.svg', alt: 'لوگوی فارسی', width: 140, height: 36 },
            },
          },
        },
        blog: {
          postsPerPage: 12,
          showReadingTime: false,
          showTableOfContents: false,
          showRelatedPosts: true,
        },
      };
      expect(validateSiteSpec(validSpec, { rootDir: tmpRoot })).toEqual([]);

      const res = applySiteSpec(validSpec, { rootDir: tmpRoot, dryRun: false, skipAssets: true });
      expect(res.ok).toBe(true);
      expect(res.copiedBrandFiles).toContain('src/assets/brand/logo-fa.svg');
      expect(fs.existsSync(path.join(tmpRoot, 'src/assets/brand/logo-fa.svg'))).toBe(true);

      const writtenCfg = JSON.parse(fs.readFileSync(path.join(tmpRoot, 'client', 'config.json'), 'utf-8'));
      expect(writtenCfg.brand.logo.byLocale.fa).toEqual({
        light: 'src/assets/brand/logo-fa.svg',
        alt: 'لوگوی فارسی',
        width: 140,
        height: 36,
      });
      expect(writtenCfg.blog).toEqual({
        postsPerPage: 12,
        showReadingTime: false,
        showTableOfContents: false,
      });
    }, 20000);
  });

  describe('client template registration inspection', () => {
    it('extracts page, collection, and layout template overrides accurately while ignoring comments', () => {
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'astro-client-tpl-'));
      try {
        const tplDir = path.join(tmpRoot, 'client', 'templates');
        fs.mkdirSync(tplDir, { recursive: true });
        fs.writeFileSync(
          path.join(tplDir, 'index.ts'),
          `import DefaultPage from './DefaultPage.astro';
import HeaderBar from './HeaderBar.astro';
import DrawerPanel from './DrawerPanel.astro';
import BlogEntry from './BlogEntry.astro';

/*
export const CLIENT_PAGE_TEMPLATES = { commentedOut: true };
*/
// default: shouldNotMatchComment

export const CLIENT_PAGE_TEMPLATES = {
  default: DefaultPage,
  home: DefaultPage,
};

export const CLIENT_COLLECTION_TEMPLATES = {
  'blog:entry': BlogEntry,
};
CLIENT_COLLECTION_TEMPLATES['projects:index'] = BlogEntry;

export const CLIENT_LAYOUT_TEMPLATES = {
  header: HeaderBar,
  mobileDrawer: DrawerPanel,
};
`,
          'utf-8'
        );

        const regs = inspectClientTemplateRegistrations(tmpRoot);
        expect([...regs.pageKeys].sort()).toEqual(['default', 'home']);
        expect([...regs.collectionKeys].sort()).toEqual(['blog:entry', 'projects:index']);
        expect([...regs.layoutKeys].sort()).toEqual(['header', 'mobileDrawer']);
        expect(CLEAN_CLIENT_TEMPLATES).toContain('mobileDrawer?: AstroComponentFactory');
      } finally {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
      }
    });

    it('extracts CLIENT_BLOCKS and CLIENT_HERO_BLOCKS accurately while ignoring comments and allows them in site:apply', () => {
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'astro-client-blk-'));
      try {
        createSandboxWorkspace(tmpRoot);
        const blkDir = path.join(tmpRoot, 'client', 'blocks');
        fs.mkdirSync(blkDir, { recursive: true });
        fs.writeFileSync(
          path.join(blkDir, 'index.ts'),
          `import CustomHero from './CustomHero.astro';
import FeatureShowcase from './FeatureShowcase.astro';

/*
export const CLIENT_BLOCKS = { CommentedOutBlock: CustomHero };
export const CLIENT_HERO_BLOCKS = ['CommentedHero'];
*/
// CustomDisabled: CustomHero

export const CLIENT_BLOCKS = {
  CustomHero,
  'showcase-band': FeatureShowcase,
};
CLIENT_BLOCKS.LateAttached = FeatureShowcase;

export const CLIENT_HERO_BLOCKS = ['CustomHero'];
`,
          'utf-8'
        );

        const blkRegs = inspectClientBlockRegistrations(tmpRoot);
        expect([...blkRegs.blockKeys].sort()).toEqual(['CustomHero', 'LateAttached', 'showcase-band']);
        expect([...blkRegs.heroKeys]).toEqual(['CustomHero']);
        expect(CLEAN_CLIENT_BLOCKS).toContain('export const CLIENT_BLOCKS');

        const specErrors = validateSiteSpec(
          {
            ui: {
              homeSections: [
                { block: 'CustomHero', props: { title: 'Hello' } },
                { block: 'showcase-band', props: {} },
              ],
            },
          },
          { rootDir: tmpRoot }
        );
        expect(specErrors).toEqual([]);

        const badErrors = validateSiteSpec(
          {
            ui: {
              homeSections: [{ block: 'NonExistentBlock', props: {} }],
            },
          },
          { rootDir: tmpRoot }
        );
        expect(badErrors.some((e) => e.includes('NonExistentBlock'))).toBe(true);
      } finally {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
      }
    });
  });
});



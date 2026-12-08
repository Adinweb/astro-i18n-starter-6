import { getImage } from 'astro:assets';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, it } from 'vitest';
import { parseMdxSections } from '../../../scripts/lib/mdx-sections.mjs';
import { resolveAssetImage } from '../content/assets';
import { resolveFirstSectionHeroPreload } from '../content/media';
import {
  createMdxComponents,
  KNOWN_SECTION_BLOCK_SET,
  resolveSectionPropsImages,
} from './mdx-components';
import { SECTION_BLOCK_NAMES } from './sections';

describe('Phase 3: Self-injecting MDX runtime & AstroContainer rendering', () => {
  it('auto-injects all 34 section blocks + PageSection + CollectionBrowser + UI primitives without imports', () => {
    const components = createMdxComponents({
      locale: 'en',
      entryDir: 'src/content/pages/about',
      contained: false,
      hasPageH1: false,
    });

    for (const blockName of SECTION_BLOCK_NAMES) {
      expect(KNOWN_SECTION_BLOCK_SET.has(blockName)).toBe(true);
      expect(typeof components[blockName]).toBe('function');
    }
    for (const helper of [
      'PageSection',
      'CollectionBrowser',
      'Button',
      'Card',
      'SectionHeader',
      'SocialLinks',
      'UiAlert',
      'ResponsiveImage',
      'Icon',
    ]) {
      expect(typeof components[helper]).toBe('function');
    }
  });

  it('resolves "src/assets/..." and relative "./" paths to WebP-ready ImageMetadata and computes Hero LCP preload', async () => {
    const resolvedAbsolute = (await resolveSectionPropsImages(
      {
        image: 'src/assets/content/pages/about/about.png',
        items: [{ avatar: './about.png', title: 'Item' }],
      },
      undefined,
      'src/content/pages/about'
    )) as {
      image: { src: string; width: number; height: number };
      items: Array<{ avatar: { src: string; width: number; height: number } }>;
    };

    expect(resolvedAbsolute.image).toMatchObject({
      src: expect.any(String),
      width: expect.any(Number),
      height: expect.any(Number),
    });
    expect(resolvedAbsolute.items[0].avatar).toMatchObject({
      src: expect.any(String),
      width: expect.any(Number),
      height: expect.any(Number),
    });

    // Simulate clean Hero MDX first-band LCP preload extraction
    const heroMdx = `
<LandingHeroSplit
  titleLead="Fast"
  titleAccent="Static Sites"
  image="src/assets/hero/hero-0.jpg"
  imageAlt="Hero Workspace"
/>
`;
    const parsed = parseMdxSections(heroMdx);
    expect(parsed.startsWithSection).toBe(true);
    const preload = await resolveFirstSectionHeroPreload({
      sections: parsed.sections,
      defaultHeroImage: 'src/assets/hero/hero-0.jpg',
      getImageFn: getImage,
      resolveAssetFn: (value) => resolveAssetImage(value, 'src/content/pages/demo'),
    });
    expect(preload).toBeDefined();
    expect(preload?.type).toBe('image/webp');
    expect(preload?.href).toContain('webp');
    expect(preload?.imageSrcSet).toContain('webp');
  });

  it('auto-injects locale, sequential single-H1 headingTag (h1 then h2, or h2 when hasPageH1=true) via AstroContainer', async () => {
    const container = await AstroContainer.create();

    const componentsAutoH1 = createMdxComponents({
      locale: 'fa',
      entryDir: 'pages/demo',
      contained: false,
      hasPageH1: false,
    });

    const firstHeroHtml = await container.renderToString(componentsAutoH1.LandingHeroSplit, {
      props: {
        title: 'هیروی اول',
        titleAccent: 'خودکار',
        description: 'توضیح تستی بدون پراپ locale',
        image: 'src/assets/hero/hero-0.jpg',
        imageAlt: 'تصویر آزمایشی',
      },
      request: new Request('http://localhost:3000/fa/demo/'),
    });
    const secondHeroHtml = await container.renderToString(componentsAutoH1.LandingHeroSplit, {
      props: {
        title: 'هیروی دوم',
        titleAccent: 'تیتر دو',
        description: 'باید h2 شود',
        image: null,
      },
      request: new Request('http://localhost:3000/fa/demo/'),
    });

    expect(firstHeroHtml).toContain('<h1');
    expect(firstHeroHtml).not.toContain('<h2');
    expect(firstHeroHtml).toContain('هیروی اول');
    expect(secondHeroHtml).toContain('<h2');
    expect(secondHeroHtml).not.toContain('<h1');

    // When PageHeader/PageHero already rendered H1 (`hasPageH1: true`), even first MDX Hero becomes <h2>
    const componentsWithPageH1 = createMdxComponents({
      locale: 'en',
      entryDir: 'pages/about',
      contained: false,
      hasPageH1: true,
    });
    const subordinateHeroHtml = await container.renderToString(
      componentsWithPageH1.LandingHeroSplit,
      {
        props: {
          title: 'Secondary Section Hero',
          image: null,
        },
        request: new Request('http://localhost:3000/about/'),
      }
    );
    expect(subordinateHeroHtml).toContain('<h2');
    expect(subordinateHeroHtml).not.toContain('<h1');

    // Locale-aware UI alert auto-receives Persian locale without explicit prop
    const alertHtml = await container.renderToString(componentsAutoH1.UiAlert, {
      props: {
        variant: 'info',
        title: 'اعلان',
        description: 'تست تزریق زبان',
      },
      request: new Request('http://localhost:3000/fa/demo/'),
    });
    expect(alertHtml).toContain('اعلان');
  });
});

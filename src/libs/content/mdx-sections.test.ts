import { describe, expect, it } from 'vitest';
import {
  collectMdxAssetRefs,
  parseMdxSections,
  serializeSectionsToMdx,
} from '../../../scripts/lib/mdx-sections.mjs';

describe('Phase 3: Self-injecting MDX parser & serializer', () => {
  it('parses clean import-free MDX sections, strips comments/code-fences, and round-trips via serializeSectionsToMdx', () => {
    const rawMdx = `
{/* Lead hero section */}
<LandingHeroSplit
  eyebrow='Zero Imports'
  title="Build Fast"
  image="src/assets/content/pages/about/about.png"
  compact
  primaryCta={{ label: 'Get Started', href: '/contact/', icon: 'arrow-right', }}
/>

\`\`\`mdx
<FakeHeroNotLive image="src/assets/should-be-ignored.png" />
![ignored](src/assets/also-ignored.png)
\`\`\`

<FeatureCardGrid
  surface="surface"
  columns={3}
  locale="en"
  items={[
    { title: 'One', description: 'First', icon: 'shield', },
    { title: 'Two', description: 'Second', icon: 'rocket', },
  ]}
/>
`;

    const parsed = parseMdxSections(rawMdx);
    expect(parsed.isPureSections).toBe(true);
    expect(parsed.hasCustomContent).toBe(false);
    expect(parsed.hasDynamicExpr).toBe(false);
    expect(parsed.startsWithSection).toBe(true);
    expect(parsed.sections).toHaveLength(2);
    expect(parsed.sections[0]).toMatchObject({
      block: 'LandingHeroSplit',
      props: {
        eyebrow: 'Zero Imports',
        title: 'Build Fast',
        image: 'src/assets/content/pages/about/about.png',
        compact: true,
        primaryCta: { label: 'Get Started', href: '/contact/', icon: 'arrow-right' },
      },
    });
    expect(parsed.sections[1].block).toBe('FeatureCardGrid');
    expect(parsed.allAssetRefs).toEqual(['src/assets/content/pages/about/about.png']);

    const serialized = serializeSectionsToMdx(parsed.sections, { omitLocale: true });
    expect(serialized).not.toContain('import ');
    expect(serialized).not.toContain('locale="en"');
    expect(serialized).toContain('<LandingHeroSplit');
    expect(serialized).toContain('  compact\n');

    // Deterministic round-trip
    const reparsed = parseMdxSections(serialized);
    expect(reparsed.isPureSections).toBe(true);
    expect(reparsed.sections[0]).toEqual(parsed.sections[0]);
    expect(reparsed.sections[1].props.items).toEqual(parsed.sections[1].props.items);
  });

  it('tracks jsxDepth across wrapper tags, detects custom prose & dynamic expressions, and collects nested asset refs', () => {
    const customMdx = `
<AboutSplitSection
  surface="default"
  image="./about.png"
  eyebrow="Overview"
  heading="Clean MDX"
/>

<PageSection id="details" surface="surface">
  <UiAlert variant="info" title="Heads up" description="Nested helper" />
  <Card variant="default">
    <p>Custom rich prose paragraph inside card.</p>
  </Card>
</PageSection>

![Inline illustration](src/assets/content/pages/features/features.png)
`;

    const parsed = parseMdxSections(customMdx);
    expect(parsed.startsWithSection).toBe(true);
    expect(parsed.isPureSections).toBe(false);
    expect(parsed.hasCustomContent).toBe(true);
    expect(parsed.hasDynamicExpr).toBe(false);
    expect(parsed.sections.map((s) => s.block)).toEqual(['AboutSplitSection']);
    expect(collectMdxAssetRefs(customMdx)).toEqual([
      './about.png',
      'src/assets/content/pages/features/features.png',
    ]);

    const dynamicMdx = `
import heroImg from '@/assets/hero/hero-0.jpg';
<LandingHeroSplit title="Legacy" image={heroImg} />
`;
    const parsedDyn = parseMdxSections(dynamicMdx);
    expect(parsedDyn.hasImports).toBe(true);
    expect(parsedDyn.hasDynamicExpr).toBe(true);
    expect(parsedDyn.isPureSections).toBe(false);

    // Custom CLIENT_BLOCKS name passed via knownBlocks
    const clientBlockMdx = `<HeroBespoke title="Custom" image="src/assets/hero/hero-0.jpg" />\n`;
    const parsedClient = parseMdxSections(clientBlockMdx, new Set(['HeroBespoke']));
    expect(parsedClient.isPureSections).toBe(true);
    expect(parsedClient.startsWithSection).toBe(true);
    expect(parsedClient.sections[0].block).toBe('HeroBespoke');
  });
});

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  injectProvenanceHeader,
  overrideBlock,
  parseProvenanceHeader,
  sha256Hex,
  stripProvenanceHeader,
} from '../../../scripts/block-override.mjs';
import { computeUpstreamDiff } from '../../../scripts/upstream-diff.mjs';
import { inspectClientBlockRegistrations } from '../../../scripts/lib/client-templates.mjs';
import { contentTypeSchema } from '@/libs/config/app';
import { resolveCollectionSchema } from './schema-config';
import { validateAndNormalizeContentType } from '../../../scripts/lib/studio/validators.mjs';
import { validateSiteSpec } from '../../../scripts/lib/site-apply.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

describe('block:override, upstream:diff, and schema-driven dashboard metadata', () => {
  let tmpRoot: string;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'block-override-test-'));
    for (const rel of [
      'src/components/blocks/HeroCenteredEditorial.astro',
      'src/components/blocks/CtaBanner.astro',
      'client/blocks/index.ts',
    ]) {
      const dest = path.join(tmpRoot, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(path.join(repoRoot, rel), dest);
    }
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('overrides hero and non-hero blocks with SHA-256 provenance headers and updates client/blocks/index.ts', () => {
    const dryRes = overrideBlock({
      rootDir: tmpRoot,
      blockName: 'HeroCenteredEditorial',
      dryRun: true,
    });
    expect(dryRes.ok).toBe(true);
    expect(dryRes.isHero).toBe(true);
    expect(dryRes.dryRun).toBe(true);
    expect(fs.existsSync(path.join(tmpRoot, 'client/blocks/HeroCenteredEditorial.astro'))).toBe(false);

    const heroRes = overrideBlock({
      rootDir: tmpRoot,
      blockName: 'HeroCenteredEditorial',
      copiedAt: '2026-12-03T10:00:00Z',
    });
    expect(heroRes.ok).toBe(true);
    expect(heroRes.isHero).toBe(true);
    expect(heroRes.registeredBlock).toBe(true);
    expect(heroRes.registeredHero).toBe(true);

    const ctaRes = overrideBlock({
      rootDir: tmpRoot,
      blockName: 'CtaBanner',
      copiedAt: '2026-12-03T10:01:00Z',
    });
    expect(ctaRes.isHero).toBe(false);
    expect(ctaRes.registeredBlock).toBe(true);
    expect(ctaRes.registeredHero).toBe(false);

    const reg = inspectClientBlockRegistrations(tmpRoot);
    expect(reg.blockKeys.has('HeroCenteredEditorial')).toBe(true);
    expect(reg.blockKeys.has('CtaBanner')).toBe(true);
    expect(reg.heroKeys.has('HeroCenteredEditorial')).toBe(true);
    expect(reg.heroKeys.has('CtaBanner')).toBe(false);

    const copiedSource = fs.readFileSync(
      path.join(tmpRoot, 'client/blocks/HeroCenteredEditorial.astro'),
      'utf-8'
    );
    const provenance = parseProvenanceHeader(copiedSource);
    const upstreamRaw = fs.readFileSync(
      path.join(tmpRoot, 'src/components/blocks/HeroCenteredEditorial.astro'),
      'utf-8'
    );
    expect(provenance).toEqual({
      blockName: 'HeroCenteredEditorial',
      sha256: sha256Hex(upstreamRaw),
      copiedAt: '2026-12-03T10:00:00Z',
    });
    expect(stripProvenanceHeader(copiedSource)).toBe(upstreamRaw);

    expect(() =>
      overrideBlock({ rootDir: tmpRoot, blockName: 'CtaBanner' })
    ).toThrow(/--force/);

    expect(() =>
      overrideBlock({ rootDir: tmpRoot, blockName: '../Evil' })
    ).toThrow(/Invalid block name/);
  });

  it('reports clean-upstream, customized, upstream-updated, diverged, and custom-only states in upstream:diff', () => {
    overrideBlock({ rootDir: tmpRoot, blockName: 'HeroCenteredEditorial' });
    overrideBlock({ rootDir: tmpRoot, blockName: 'CtaBanner' });

    // Custom-only block (no upstream file)
    fs.writeFileSync(
      path.join(tmpRoot, 'client/blocks/CustomBanner.astro'),
      '---\n---\n<section>Custom</section>\n',
      'utf-8'
    );

    // Modify CtaBanner on client side -> customized
    const ctaClientPath = path.join(tmpRoot, 'client/blocks/CtaBanner.astro');
    fs.appendFileSync(ctaClientPath, '\n<!-- client tweak -->\n', 'utf-8');

    let report = computeUpstreamDiff({ rootDir: tmpRoot });
    expect(report.total).toBe(3);
    expect(report.entries.find((e) => e.blockName === 'HeroCenteredEditorial')?.status).toBe(
      'clean-upstream'
    );
    expect(report.entries.find((e) => e.blockName === 'CtaBanner')?.status).toBe('customized');
    expect(report.entries.find((e) => e.blockName === 'CustomBanner')?.status).toBe('custom-only');

    // Update upstream for BOTH HeroCenteredEditorial (-> upstream-updated) and CtaBanner (-> diverged)
    fs.appendFileSync(
      path.join(tmpRoot, 'src/components/blocks/HeroCenteredEditorial.astro'),
      '\n<!-- upstream improvement -->\n',
      'utf-8'
    );
    fs.appendFileSync(
      path.join(tmpRoot, 'src/components/blocks/CtaBanner.astro'),
      '\n<!-- upstream cta bugfix -->\n',
      'utf-8'
    );

    report = computeUpstreamDiff({ rootDir: tmpRoot });
    const heroDiff = report.entries.find((e) => e.blockName === 'HeroCenteredEditorial');
    const ctaDiff = report.entries.find((e) => e.blockName === 'CtaBanner');
    expect(heroDiff?.status).toBe('upstream-updated');
    expect(ctaDiff?.status).toBe('diverged');
    expect(ctaDiff?.addedLines).toBeGreaterThan(0);

    // Provenance round-trip helper works cleanly even on minimal files
    const injected = injectProvenanceHeader('---\nconst a = 1;\n---\n<p>Hi</p>', 'Demo', 'a'.repeat(64));
    expect(parseProvenanceHeader(injected)?.blockName).toBe('Demo');
    expect(stripProvenanceHeader(injected)).toBe('---\nconst a = 1;\n---\n<p>Hi</p>');

    // Verify CLI JSON execution
    const jsonOut = execFileSync(
      process.execPath,
      [path.join(repoRoot, 'scripts/upstream-diff.mjs'), '--json'],
      { cwd: tmpRoot, encoding: 'utf-8' }
    );
    const parsedJson = JSON.parse(jsonOut);
    expect(parsedJson.ok).toBe(true);
    expect(parsedJson.summary.diverged).toBe(1);
    expect(parsedJson.summary['upstream-updated']).toBe(1);
  });

  it('preserves group, groupLabels, icon, highlight metadata on schema fields and wires CollectionEntryView dashboard cards', () => {
    const parsed = contentTypeSchema.parse({
      enabled: true,
      base: 'certifications',
      hero: {
        index: { mode: 'default', background: 'geometric', icon: 'shield-check', surface: 'hero' },
      },
      fields: [
        {
          name: 'score',
          type: 'number',
          highlight: true,
          icon: 'award',
          labels: { en: 'Audit Score', fa: 'امتیاز ارزیابی' },
        },
        {
          name: 'iso_standard',
          type: 'string',
          group: 'compliance',
          groupLabels: { en: 'Compliance Matrix', fa: 'ماتریس انطباق' },
          icon: 'shield-check',
        },
      ],
    });
    expect(parsed.hero?.index?.background).toBe('geometric');
    expect(parsed.hero?.index?.icon).toBe('shield-check');
    expect(parsed.fields?.[0]?.highlight).toBe(true);
    expect(parsed.fields?.[0]?.icon).toBe('award');
    expect(parsed.fields?.[1]?.group).toBe('compliance');
    expect(parsed.fields?.[1]?.groupLabels?.en).toBe('Compliance Matrix');

    const schema = resolveCollectionSchema('certifications', parsed);
    expect(schema.fields[0]?.highlight).toBe(true);
    expect(schema.fields[1]?.group).toBe('compliance');

    const normalized = validateAndNormalizeContentType(
      {
        key: 'certifications',
        base: 'certifications',
        hero: { index: { background: 'geometric', icon: 'award' } },
        fields: [
          {
            name: 'score',
            type: 'number',
            highlight: true,
            icon: 'award',
          },
          {
            name: 'issuer',
            type: 'string',
            group: 'registry',
            groupLabels: { en: 'Registry Info' },
            icon: 'building',
          },
        ],
      },
      { content: { types: { pages: { enabled: true } } } },
      repoRoot
    );
    const normalizedFields = (normalized.config as Record<string, unknown>).fields as Array<Record<string, unknown>>;
    expect(normalizedFields[0]?.highlight).toBe(true);
    expect(normalizedFields[1]?.group).toBe('registry');

    const specErrors = validateSiteSpec(
      {
        content: {
          types: {
            projects: {
              hero: { index: { background: 'geometric', icon: 'folder' } },
              fields: [
                {
                  name: 'roi',
                  type: 'string',
                  group: 'metrics',
                  groupLabels: { en: 'Key Metrics' },
                  icon: 'trending-up',
                  highlight: true,
                },
              ],
            },
          },
        },
      },
      { rootDir: repoRoot }
    );
    expect(specErrors).toEqual([]);

    const entryViewSrc = fs.readFileSync(
      path.join(repoRoot, 'src/views/CollectionEntryView.astro'),
      'utf-8'
    );
    expect(entryViewSrc).toContain('data-collection-dashboard');
    expect(entryViewSrc).toContain('data-collection-highlights');
    expect(entryViewSrc).toContain('data-collection-groups');
    expect(entryViewSrc).toContain('<bdi dir="ltr"');
  });
});

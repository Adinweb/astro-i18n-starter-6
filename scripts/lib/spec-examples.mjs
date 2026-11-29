/**
 * Shared loader & resolver for preset site specifications stored under
 * `scripts/schemas/examples/*.site-spec.json`.
 *
 * Used by both Dev Studio (`getStudioState`) and the CLI setup wizard
 * (`scripts/site-wizard.mjs`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const EXAMPLE_LABELS_FA = {
  corporate: 'شرکتی و سازمانی (Corporate / B2B)',
  agency: 'آژانس خلاقیت و دیجیتال (Agency)',
  medical: 'کلینیک و خدمات درمانی (Medical)',
  legal: 'دفتر حقوقی، وکالت و مشاوره (Legal & Advisory)',
};

export function getExamplesDir(rootDir = defaultRootDir) {
  const localDir = path.join(rootDir, 'scripts', 'schemas', 'examples');
  if (fs.existsSync(localDir)) return localDir;
  return path.join(defaultRootDir, 'scripts', 'schemas', 'examples');
}

export function listSpecExamples(rootDir = defaultRootDir) {
  const dir = getExamplesDir(rootDir);
  if (!fs.existsSync(dir)) return [];

  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.site-spec.json'))
    .sort();

  const list = [];
  for (const file of files) {
    const absPath = path.join(dir, file);
    try {
      const spec = JSON.parse(fs.readFileSync(absPath, 'utf-8'));
      const id = file.replace(/\.site-spec\.json$/, '');
      const pageKeys = spec.pages && typeof spec.pages === 'object' ? Object.keys(spec.pages) : [];
      const entryCollections =
        spec.entries && typeof spec.entries === 'object' ? Object.keys(spec.entries) : [];

      list.push({
        id,
        file,
        relativePath: path.posix.join('scripts/schemas/examples', file),
        blueprint: spec.blueprint || id,
        name: spec.site?.name || id,
        localizedNames: spec.site?.localizedNames || {},
        labelFa: EXAMPLE_LABELS_FA[id] || spec.site?.localizedNames?.fa || spec.site?.name || id,
        shortName: spec.site?.shortName || '',
        description: spec.site?.description || '',
        preset: spec.brand?.preset || 'indigo',
        fontPreset: spec.brand?.fontPreset || 'system',
        rtlFontPreset: spec.brand?.rtlFontPreset || 'vazirmatn',
        businessType: spec.business?.type || 'Organization',
        pageKeys,
        entryCollections,
        spec,
      });
    } catch {
      // Skip malformed example files without breaking Studio startup
    }
  }
  return list;
}

export function resolveSpecExampleOrFile(specIdOrPath, rootDir = defaultRootDir) {
  const raw = String(specIdOrPath ?? '').trim();
  if (!raw) {
    throw new Error('Missing preset ID or spec file path.');
  }

  const examples = listSpecExamples(rootDir);
  const byId = examples.find(
    (ex) => ex.id === raw || ex.file === raw || ex.relativePath === raw
  );
  if (byId) {
    return {
      source: 'example',
      id: byId.id,
      filePath: path.join(getExamplesDir(rootDir), byId.file),
      spec: structuredClone(byId.spec),
    };
  }

  const resolved = path.resolve(rootDir, raw);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    const knownIds = examples.map((e) => e.id).join(', ');
    throw new Error(
      `Spec preset or file not found: "${raw}". Available presets: ${knownIds || 'none'}.`
    );
  }
  const spec = JSON.parse(fs.readFileSync(resolved, 'utf-8'));
  return {
    source: 'file',
    id: path.basename(resolved).replace(/\.json$/i, ''),
    filePath: resolved,
    spec,
  };
}

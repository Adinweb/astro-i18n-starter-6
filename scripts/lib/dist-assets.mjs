import fs from 'node:fs';
import path from 'node:path';

const TEXT_EXTENSIONS = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.xml',
  '.txt',
  '.webmanifest',
]);

const RAW_RASTER_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg']);

function walkFiles(dir, onFile) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, onFile);
    } else if (entry.isFile()) {
      onFile(full);
    }
  }
}

/**
 * Vite emits raw source `.png`/`.jpg` files into `dist/_astro/` whenever assets
 * are loaded via `import.meta.glob()` (`src/libs/content/assets.ts`), schema
 * `image()` fields, or MDX imports — even when `<ResponsiveImage>` / `<Image>`
 * only emits `.webp` variants in HTML.
 *
 * Prunes `.png`/`.jpg`/`.jpeg` files inside `dist/_astro/` that are never
 * referenced by any built file in `dist/` (preserving intentional PNGs such as
 * `og-default.*.png` on 404 or `'artwork'` mode Open Graph JPEGs).
 *
 * @param {string} outDir
 * @returns {{ removed: string[]; kept: string[] }}
 */
export function pruneUnusedAstroRawAssets(outDir) {
  const astroDir = path.join(outDir, '_astro');
  if (!fs.existsSync(astroDir)) {
    return { removed: [], kept: [] };
  }

  const candidateRasters = fs
    .readdirSync(astroDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && RAW_RASTER_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => entry.name);

  if (candidateRasters.length === 0) {
    return { removed: [], kept: [] };
  }

  const referenced = new Set();
  const astroRefPattern = /_astro\/([A-Za-z0-9._-]+\.(?:png|jpe?g))/gi;

  walkFiles(outDir, (filePath) => {
    const ext = path.extname(filePath).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext)) return;
    const content = fs.readFileSync(filePath, 'utf-8');
    if (!content.includes('_astro/')) return;
    for (const match of content.matchAll(astroRefPattern)) {
      if (match[1]) referenced.add(match[1]);
    }
  });

  const removed = [];
  const kept = [];

  for (const fileName of candidateRasters) {
    if (referenced.has(fileName)) {
      kept.push(fileName);
      continue;
    }
    fs.rmSync(path.join(astroDir, fileName), { force: true });
    removed.push(fileName);
  }

  return { removed, kept };
}

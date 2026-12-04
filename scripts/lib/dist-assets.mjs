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

const FONT_EXTENSIONS = new Set(['.woff2', '.woff', '.ttf', '.otf']);
const IMAGE_EXTENSIONS = new Set([
  '.webp',
  '.avif',
  '.png',
  '.jpg',
  '.jpeg',
  '.svg',
  '.ico',
  '.gif',
]);
const JS_EXTENSIONS = new Set(['.js', '.mjs']);

const CATEGORY_ORDER = ['images', 'fonts', 'js', 'html', 'css', 'search', 'other'];

function classifyDistAsset(relPosixPath) {
  if (relPosixPath.startsWith('pagefind/')) return 'search';
  const ext = path.extname(relPosixPath).toLowerCase();
  if (ext === '.html') return 'html';
  if (ext === '.css') return 'css';
  if (JS_EXTENSIONS.has(ext)) return 'js';
  if (FONT_EXTENSIONS.has(ext)) return 'fonts';
  if (IMAGE_EXTENSIONS.has(ext)) return 'images';
  return 'other';
}

function formatByteSize(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

/**
 * Collects per-category file counts, byte totals, and largest files across `dist/`.
 *
 * @param {string} outDir
 */
export function collectDistSizeBreakdown(outDir) {
  const categories = Object.fromEntries(
    CATEGORY_ORDER.map((key) => [key, { files: 0, bytes: 0 }])
  );
  const allFiles = [];
  let totalBytes = 0;
  let totalFiles = 0;

  walkFiles(outDir, (filePath) => {
    const stat = fs.statSync(filePath);
    const relPosix = path.relative(outDir, filePath).split(path.sep).join('/');
    const category = classifyDistAsset(relPosix);
    categories[category].files += 1;
    categories[category].bytes += stat.size;
    totalBytes += stat.size;
    totalFiles += 1;
    allFiles.push({ path: relPosix, category, bytes: stat.size });
  });

  allFiles.sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path));

  return {
    totalBytes,
    totalFiles,
    categories,
    largestFiles: allFiles,
  };
}

/**
 * Formats a concise human-readable build size breakdown from `collectDistSizeBreakdown()`.
 *
 * @param {ReturnType<typeof collectDistSizeBreakdown>} breakdown
 * @param {{ topN?: number }} [options]
 */
export function formatDistSizeReport(breakdown, { topN = 5 } = {}) {
  const categorySummary = CATEGORY_ORDER.filter((key) => breakdown.categories[key]?.files > 0)
    .sort((a, b) => breakdown.categories[b].bytes - breakdown.categories[a].bytes)
    .map((key) => {
      const entry = breakdown.categories[key];
      const pct = breakdown.totalBytes > 0 ? Math.round((entry.bytes / breakdown.totalBytes) * 100) : 0;
      return `${key}: ${formatByteSize(entry.bytes)} (${entry.files}, ${pct}%)`;
    })
    .join(' | ');

  const lines = [
    `📦 dist/ build size: ${formatByteSize(breakdown.totalBytes)} across ${breakdown.totalFiles} file(s)`,
  ];
  if (categorySummary) {
    lines.push(`   ${categorySummary}`);
  }
  const topFiles = breakdown.largestFiles.slice(0, topN);
  if (topFiles.length > 0) {
    lines.push(
      `   Top assets: ${topFiles.map((file) => `${file.path} (${formatByteSize(file.bytes)})`).join(', ')}`
    );
  }
  return lines.join('\n');
}


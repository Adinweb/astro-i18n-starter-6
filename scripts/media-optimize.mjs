#!/usr/bin/env node
/**
 * Migrates images in `public/uploads/` into `src/assets/uploads/` (converting
 * PNG/JPEG raster images into `.webp` via `sharp`) so Astro optimizes all
 * uploaded media at build time, and updates matching `/uploads/...` references
 * in `client/` JSON files and `src/content/` Markdown/MDX files.
 *
 * Usage:
 *   npm run media:optimize -- [--dry-run] [--quality=82] [--keep]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { findUnoptimizedPublicUploads } from './lib/image-reference.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: npm run media:optimize -- [options]

Options:
  --dry-run        Report candidate images and references without writing files
  --quality=<n>    WebP quality 1..100 (default: 82)
  --keep           Keep original files in public/uploads/ instead of removing them
`);
  process.exit(0);
}

const dryRun = args.includes('--dry-run');
const keepOriginals = args.includes('--keep');
const qualityArg = args.find((a) => a.startsWith('--quality='))?.slice('--quality='.length);
const quality = qualityArg ? Math.max(1, Math.min(100, Number.parseInt(qualityArg, 10) || 82)) : 82;

const uploadsDir = path.join(rootDir, 'public', 'uploads');
const targetAssetsUploadsDir = path.join(rootDir, 'src', 'assets', 'uploads');

function listAllPublicUploadFiles() {
  if (!fs.existsSync(uploadsDir)) return [];
  const rasterSet = new Set(findUnoptimizedPublicUploads(rootDir));
  const files = [];
  for (const relRaw of fs.readdirSync(uploadsDir, { recursive: true })) {
    const rel = String(relRaw).replace(/\\/g, '/');
    const abs = path.join(uploadsDir, rel);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
    if (rasterSet.has(rel) || /\.(?:webp|avif|svg)$/i.test(rel)) {
      files.push({ rel, convertToWebp: /\.(?:png|jpe?g)$/i.test(rel) });
    }
  }
  return files.sort((a, b) => a.rel.localeCompare(b.rel));
}

const candidates = listAllPublicUploadFiles();
if (candidates.length === 0) {
  console.log('✅ No upload image files found in public/uploads/.');
  process.exit(0);
}

const replacements = [];
let savedBytes = 0;

for (const { rel, convertToWebp } of candidates) {
  const srcFile = path.join(uploadsDir, rel);
  const nextRel = convertToWebp ? rel.replace(/\.(?:png|jpe?g)$/i, '.webp') : rel;
  const destFile = path.join(targetAssetsUploadsDir, nextRel);
  const oldPublicUrl = `/uploads/${rel}`;
  const newAssetPath = `src/assets/uploads/${nextRel}`;

  if (dryRun) {
    console.log(`  • Would convert ${oldPublicUrl} → ${newAssetPath}`);
    replacements.push([oldPublicUrl, newAssetPath]);
    continue;
  }

  fs.mkdirSync(path.dirname(destFile), { recursive: true });
  const origSize = fs.statSync(srcFile).size;
  if (convertToWebp) {
    await sharp(srcFile).webp({ quality }).toFile(destFile);
  } else {
    fs.copyFileSync(srcFile, destFile);
  }
  const nextSize = fs.statSync(destFile).size;
  savedBytes += Math.max(0, origSize - nextSize);
  if (!keepOriginals && path.resolve(srcFile) !== path.resolve(destFile)) {
    fs.rmSync(srcFile, { force: true });
  }
  replacements.push([oldPublicUrl, newAssetPath]);
  console.log(
    `✅ ${oldPublicUrl} → ${newAssetPath} (${(origSize / 1024).toFixed(1)} KB → ${(nextSize / 1024).toFixed(1)} KB)`
  );
}

if (!dryRun && !keepOriginals && fs.existsSync(uploadsDir)) {
  const pruneEmptyDirs = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) pruneEmptyDirs(path.join(dir, entry.name));
    }
    if (fs.readdirSync(dir).length === 0) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
  pruneEmptyDirs(uploadsDir);
}

function collectTextTargets() {
  const out = [];
  for (const name of [
    'config.json',
    'cms.json',
    'LayoutHooks.astro',
    'CollectionHooks.astro',
    'styles.css',
    'navigation.ts',
  ]) {
    const f = path.join(rootDir, 'client', name);
    if (fs.existsSync(f)) out.push(f);
  }
  const clientTemplatesDir = path.join(rootDir, 'client', 'templates');
  if (fs.existsSync(clientTemplatesDir)) {
    for (const rel of fs.readdirSync(clientTemplatesDir, { recursive: true })) {
      const s = String(rel);
      if (/\.(?:astro|tsx?)$/i.test(s)) out.push(path.join(clientTemplatesDir, s));
    }
  }
  const contentDir = path.join(rootDir, 'src', 'content');
  if (fs.existsSync(contentDir)) {
    for (const rel of fs.readdirSync(contentDir, { recursive: true })) {
      const s = String(rel);
      if (/\.(?:mdx?|json)$/i.test(s)) out.push(path.join(contentDir, s));
    }
  }
  return out;
}

let updatedFiles = 0;
if (replacements.length > 0) {
  for (const targetFile of collectTextTargets()) {
    const raw = fs.readFileSync(targetFile, 'utf-8');
    let next = raw;
    for (const [oldUrl, newAssetPath] of replacements) {
      if (next.includes(oldUrl)) {
        next = next.split(oldUrl).join(newAssetPath);
      }
    }
    if (next !== raw) {
      updatedFiles += 1;
      const relFile = path.relative(rootDir, targetFile).replace(/\\/g, '/');
      if (dryRun) {
        console.log(`  • Would update reference(s) in ${relFile}`);
      } else {
        fs.writeFileSync(targetFile, next, 'utf-8');
        console.log(`  ↺ Updated reference(s) in ${relFile}`);
      }
    }
  }
}

if (!dryRun) {
  console.log(
    `\n🎉 Migrated/optimized ${replacements.length} image(s) to src/assets/uploads/ (saved ${(savedBytes / 1024).toFixed(1)} KB), updated ${updatedFiles} file(s).`
  );
}

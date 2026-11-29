#!/usr/bin/env node
/**
 * Converts unoptimized PNG/JPEG raster images in `public/uploads/` into `.webp`
 * using `sharp` and updates matching `/uploads/...` references in `client/` JSON
 * files and `src/content/` Markdown/MDX files.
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
  --keep           Keep original PNG/JPEG files instead of removing them
`);
  process.exit(0);
}

const dryRun = args.includes('--dry-run');
const keepOriginals = args.includes('--keep');
const qualityArg = args.find((a) => a.startsWith('--quality='))?.slice('--quality='.length);
const quality = qualityArg ? Math.max(1, Math.min(100, Number.parseInt(qualityArg, 10) || 82)) : 82;

const candidates = findUnoptimizedPublicUploads(rootDir);
if (candidates.length === 0) {
  console.log('✅ No unoptimized PNG/JPEG files found in public/uploads/.');
  process.exit(0);
}

const uploadsDir = path.join(rootDir, 'public', 'uploads');
const replacements = [];
let savedBytes = 0;

for (const rel of candidates) {
  const srcFile = path.join(uploadsDir, rel);
  const nextRel = rel.replace(/\.(?:png|jpe?g)$/i, '.webp');
  const destFile = path.join(uploadsDir, nextRel);
  const oldPublicUrl = `/uploads/${rel}`;
  const newPublicUrl = `/uploads/${nextRel}`;

  if (dryRun) {
    console.log(`  • Would convert ${oldPublicUrl} → ${newPublicUrl}`);
    replacements.push([oldPublicUrl, newPublicUrl]);
    continue;
  }

  const origSize = fs.statSync(srcFile).size;
  await sharp(srcFile).webp({ quality }).toFile(destFile);
  const nextSize = fs.statSync(destFile).size;
  savedBytes += Math.max(0, origSize - nextSize);
  if (!keepOriginals && path.resolve(srcFile) !== path.resolve(destFile)) {
    fs.rmSync(srcFile, { force: true });
  }
  replacements.push([oldPublicUrl, newPublicUrl]);
  console.log(
    `✅ ${oldPublicUrl} → ${newPublicUrl} (${(origSize / 1024).toFixed(1)} KB → ${(nextSize / 1024).toFixed(1)} KB)`
  );
}

function collectTextTargets() {
  const out = [];
  for (const name of ['config.json', 'cms.json']) {
    const f = path.join(rootDir, 'client', name);
    if (fs.existsSync(f)) out.push(f);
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
    for (const [oldUrl, newUrl] of replacements) {
      if (next.includes(oldUrl)) {
        next = next.split(oldUrl).join(newUrl);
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
    `\n🎉 Optimized ${replacements.length} image(s) (saved ${(savedBytes / 1024).toFixed(1)} KB), updated ${updatedFiles} file(s).`
  );
}

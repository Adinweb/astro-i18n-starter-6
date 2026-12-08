/**
 * Content artwork lives inside `src/assets/content/<collection>/<group>/` (or
 * another subfolder under `src/assets/`) so Astro optimizes every image to WebP
 * during the static build via `import.meta.glob('/src/assets/...')`.
 *
 * When a CLI command receives `--image=<path>`, existing files outside
 * `src/assets/` are copied into `src/assets/content/<collection>/<group>/` and
 * the frontmatter stores the normalized `src/assets/...` path.
 */

import fs from 'node:fs';
import path from 'node:path';

export const CONTENT_IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'avif',
  'gif',
  'svg',
]);

/**
 * Returns the asset directory path for a content entry group under `src/assets/`.
 */
export function contentAssetDir(rootDir, collection, group) {
  return path.join(rootDir, 'src', 'assets', 'content', collection, group);
}

/**
 * Returns the canonical frontmatter image reference for a content group's asset.
 */
export function contentAssetRef(collection, group, fileName = `${group}.png`) {
  return `src/assets/content/${collection}/${group}/${fileName}`;
}

/**
 * Undoes the mangling Git Bash applies to an argument that starts with a
 * slash: `/images/x.png` becomes `C:/Program Files/Git/images/x.png`.
 *
 * Only an absolute value can be mangled that way, so a relative path that
 * happens to contain a `Git/` segment (`assets/Git/logo.png`) is left alone.
 */
function stripGitRoot(value) {
  if (!/^(?:[A-Za-z]:)?[\\/]/.test(value)) return value;
  const mangled = value.match(/^(?:[A-Za-z]:)?[\\/]?(?:.*[\\/])?Git[\\/](.+)$/);
  return mangled ? mangled[1] : value;
}

/**
 * Normalizes an image CLI argument into either a canonical `src/assets/...`
 * reference (if it already targets `src/assets/`) or a normalized lookup path.
 *
 * Returns an empty string when the value cannot be mapped to a reference.
 */
export function normalizeImageReference(value) {
  let raw = String(value ?? '').trim();
  if (!raw) return '';

  raw = stripGitRoot(raw);

  // Any other absolute Windows path points outside the project.
  if (/^[A-Za-z]:[\\/]/.test(raw)) return '';

  if (/^https?:\/\//i.test(raw)) {
    return raw;
  }

  const cleaned = raw
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .trim();

  if (!cleaned) return '';
  if (/^src\/assets\//i.test(cleaned)) {
    return cleaned.replace(/^src\/assets\//i, 'src/assets/');
  }
  return `./${cleaned}`;
}

/**
 * Resolves the `--image` option into the value written to the frontmatter.
 *
 * Returns an empty string when the entry opts out of its own artwork
 * (`--image=none`) and falls back to the shared image, and `null` when the
 * value cannot be mapped to a reference.
 */
export function resolveImageOption(raw, fallback) {
  const value = String(raw ?? '').trim();
  if (value.toLowerCase() === 'none') return '';
  const normalized = normalizeImageReference(value);
  if (!normalized) return null;
  return normalized || fallback;
}

/**
 * Locates the artwork file an `--image` value points at.
 *
 * Checks `src/assets/...` paths relative to `rootDir`, then looks next to the
 * asset/group directory and finally against `rootDir`.
 *
 * Returns the absolute path of an existing file, or `null` when there is none.
 */
export function findArtworkFile(value, rootDir, ...searchDirs) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;

  const normalizedSlashes = stripGitRoot(raw).replace(/\\/g, '/');
  const relative = normalizedSlashes.replace(/^\.\//, '');
  const candidates = [];

  if (/^\/?src\/assets\//i.test(normalizedSlashes)) {
    candidates.push(path.resolve(rootDir, normalizedSlashes.replace(/^\/+/, '')));
  }

  for (const dir of searchDirs) {
    if (dir) {
      candidates.push(path.resolve(dir, relative));
    }
  }
  candidates.push(path.resolve(rootDir, normalizedSlashes.replace(/^\/+/, '')));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

/**
 * Copies an artwork file into `src/assets/content/<collection>/<group>/` (or keeps
 * an existing file already inside `src/assets/` unless it collides with the
 * generated `<group>.png` name) and returns the normalized `src/assets/...` path.
 *
 * @param {object} options
 * @param {string} options.sourceFile
 * @param {string} [options.targetDir]
 * @param {string} [options.groupDir]
 * @param {string} [options.rootDir]
 * @param {string} [options.collection]
 * @param {string} options.group
 */
export function placeArtwork({
  sourceFile,
  targetDir,
  groupDir,
  rootDir,
  collection,
  group,
}) {
  const destDir =
    targetDir ||
    (rootDir && collection && group ? contentAssetDir(rootDir, collection, group) : groupDir);
  const resolvedSource = path.resolve(sourceFile);
  const resolvedDestDir = path.resolve(destDir);
  const fileName = path.basename(resolvedSource);
  const extension = path.extname(fileName);
  // `assets:generate` writes `<group>.png` for every group, so a custom file
  // that would collide with that name is stored under a different one.
  const generatedName = `${group}.png`.toLowerCase();

  if (rootDir) {
    const assetsRoot = path.resolve(rootDir, 'src', 'assets');
    const inAssets = resolvedSource.startsWith(assetsRoot + path.sep);
    const inDestDir = path.dirname(resolvedSource).toLowerCase() === resolvedDestDir.toLowerCase();
    if (inAssets && (!inDestDir || fileName.toLowerCase() !== generatedName)) {
      const targetDest = path.join(resolvedDestDir, fileName);
      if (inDestDir || resolvedSource.startsWith(assetsRoot + path.sep)) {
        // Keep shared files already inside `src/assets/` in place unless colliding in another group's generated name
        if (path.dirname(resolvedSource).toLowerCase() === resolvedDestDir.toLowerCase() || !inDestDir) {
          if (fileName.toLowerCase() !== generatedName || path.dirname(resolvedSource).toLowerCase() !== resolvedDestDir.toLowerCase()) {
            return path.relative(path.resolve(rootDir), resolvedSource).split(path.sep).join('/');
          }
        }
      }
      void targetDest;
    }
  }

  const inDestDir = path.dirname(resolvedSource).toLowerCase() === resolvedDestDir.toLowerCase();
  const targetName =
    inDestDir && fileName.toLowerCase() !== generatedName
      ? fileName
      : fileName.toLowerCase() === generatedName
        ? `${group}-custom${extension}`
        : fileName;
  const targetFile = path.join(resolvedDestDir, targetName);

  fs.mkdirSync(resolvedDestDir, { recursive: true });
  if (path.resolve(targetFile).toLowerCase() !== resolvedSource.toLowerCase()) {
    fs.copyFileSync(resolvedSource, targetFile);
  }

  if (rootDir) {
    return path.relative(path.resolve(rootDir), targetFile).split(path.sep).join('/');
  }
  if (collection && group) {
    return contentAssetRef(collection, group, targetName);
  }
  return `./${targetName}`;
}

/**
 * Turns an `--image` value into a reference guaranteed to point at an asset
 * under `src/assets/`, copying files from outside `src/assets/` into
 * `src/assets/content/<collection>/<group>/`.
 *
 * Returns `null` when no such file exists.
 *
 * @param {object} options
 * @param {string} options.value
 * @param {string} options.rootDir
 * @param {string} [options.groupDir]
 * @param {string} [options.targetDir]
 * @param {string} [options.collection]
 * @param {string} options.group
 */
export function placeArtworkFor({
  value,
  rootDir,
  groupDir,
  targetDir,
  collection,
  group,
}) {
  const destDir =
    targetDir ||
    (rootDir && collection && group ? contentAssetDir(rootDir, collection, group) : groupDir);
  const sourceFile = findArtworkFile(value, rootDir, destDir, groupDir);
  if (!sourceFile) return null;
  return placeArtwork({ sourceFile, targetDir: destDir, groupDir, rootDir, collection, group });
}

export const SECTION_IMAGE_PROP_KEYS = new Set([
  'image',
  'src',
  'backgroundImage',
  'parallaxImage',
  'bottomImage',
  'avatar',
  'sideImage',
  'backdropImage',
]);

/**
 * Collects all asset string references inside a page/home `sections` tree.
 */
export function collectSectionAssetRefs(node, found = []) {
  if (Array.isArray(node)) {
    for (const item of node) collectSectionAssetRefs(item, found);
    return found;
  }
  if (node && typeof node === 'object') {
    for (const [key, val] of Object.entries(node)) {
      if (
        typeof val === 'string' &&
        (SECTION_IMAGE_PROP_KEYS.has(key) || /^\/?src\/assets\//.test(val.trim()))
      ) {
        found.push(val);
      } else {
        collectSectionAssetRefs(val, found);
      }
    }
  }
  return found;
}

/**
 * Checks whether a local frontmatter/section image reference resolves to an existing file
 * confined to the entry group, `src/assets/`, `src/content/`, or `public/`.
 * Remote `https://` URLs and empty values pass without filesystem checks.
 */
export function isExistingAssetRef(value, rootDir, groupDir) {
  if (typeof value !== 'string') return true;
  const trimmed = value.trim();
  if (!trimmed || /^https?:\/\//i.test(trimmed) || /^data:image\//i.test(trimmed)) return true;

  const assetsRoot = path.resolve(rootDir, 'src', 'assets');
  const contentRoot = path.resolve(rootDir, 'src', 'content');

  if (trimmed.startsWith('./') || trimmed.startsWith('../')) {
    if (!groupDir) return false;
    const resolved = path.resolve(groupDir, trimmed);
    const inGroup = resolved.startsWith(path.resolve(groupDir) + path.sep);
    const inAssets = resolved.startsWith(assetsRoot + path.sep);
    const inContent = resolved.startsWith(contentRoot + path.sep);
    return (
      (inGroup || inAssets || inContent) &&
      fs.existsSync(resolved) &&
      fs.statSync(resolved).isFile()
    );
  }
  if (/^\/?src\/assets\//.test(trimmed)) {
    const rel = trimmed.replace(/^\/+/, '');
    const resolved = path.resolve(rootDir, rel);
    return (
      resolved.startsWith(assetsRoot + path.sep) &&
      fs.existsSync(resolved) &&
      fs.statSync(resolved).isFile()
    );
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    const publicRoot = path.resolve(rootDir, 'public');
    const cleanRel = trimmed.split(/[?#]/)[0].replace(/^\/+/, '');
    const resolved = path.resolve(publicRoot, cleanRel);
    return (
      resolved.startsWith(publicRoot + path.sep) &&
      fs.existsSync(resolved) &&
      fs.statSync(resolved).isFile()
    );
  }
  return true;
}

/**
 * Lists unoptimized PNG/JPEG raster files stored in `public/uploads/`
 * which bypass Astro build-time WebP optimization.
 */
export function findUnoptimizedPublicUploads(rootDir) {
  const publicUploadsDir = path.join(rootDir, 'public', 'uploads');
  if (!fs.existsSync(publicUploadsDir)) return [];
  return fs
    .readdirSync(publicUploadsDir, { recursive: true })
    .map((rel) => String(rel).replace(/\\/g, '/'))
    .filter((rel) => /\.(?:png|jpe?g)$/i.test(rel))
    .sort();
}

/**
 * Lists any image files placed directly inside `src/content/` instead of `src/assets/`,
 * so `doctor.mjs` can enforce placing all images inside `src/assets/` for optimization.
 */
export function findImagesInContentDir(rootDir) {
  const contentDir = path.join(rootDir, 'src', 'content');
  if (!fs.existsSync(contentDir)) return [];
  return fs
    .readdirSync(contentDir, { recursive: true })
    .map((rel) => String(rel).replace(/\\/g, '/'))
    .filter((rel) => /\.(?:png|jpe?g|webp|avif|gif|svg)$/i.test(rel))
    .map((rel) => `src/content/${rel}`)
    .sort();
}

/**
 * Lists any image files placed inside `starter-kit/content/` instead of `starter-kit/assets/content/`,
 * so `starter:seed` never re-introduces unoptimized images into `src/content/`.
 */
export function findImagesInStarterContentDir(rootDir) {
  const starterContentDir = path.join(rootDir, 'starter-kit', 'content');
  if (!fs.existsSync(starterContentDir)) return [];
  return fs
    .readdirSync(starterContentDir, { recursive: true })
    .map((rel) => String(rel).replace(/\\/g, '/'))
    .filter((rel) => /\.(?:png|jpe?g|webp|avif|gif|svg)$/i.test(rel))
    .map((rel) => `starter-kit/content/${rel}`)
    .sort();
}

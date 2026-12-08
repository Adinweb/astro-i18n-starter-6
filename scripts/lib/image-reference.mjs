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

export const PUBLIC_IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'avif',
  'gif',
  'svg',
  'ico',
  'bmp',
  'tiff',
  'tif',
  'apng',
]);

export const ALLOWED_PUBLIC_ROOT_IMAGE_FILES = new Set([
  'favicon.ico',
  'favicon.svg',
  'apple-touch-icon.png',
]);

export const ALLOWED_PUBLIC_PWA_ICON_RE = /^icon-[^/]+\.png$/i;

/**
 * Returns `true` only when a `public/`-relative path is part of the narrow
 * root web/PWA icon whitelist (`favicon.ico`, `favicon.svg`,
 * `apple-touch-icon.png`, or root `icon-*.png`).
 */
export function isAllowedPublicImageRelPath(relPath) {
  const normalized = String(relPath ?? '')
    .trim()
    .replace(/\\/g, '/')
    .split(/[?#]/)[0]
    .replace(/^(?:\.\/|\/)+/, '')
    .replace(/^public\/+/i, '');
  if (!normalized || normalized.includes('/')) return false;
  const lower = normalized.toLowerCase();
  return ALLOWED_PUBLIC_ROOT_IMAGE_FILES.has(lower) || ALLOWED_PUBLIC_PWA_ICON_RE.test(normalized);
}

/**
 * Computes a concrete `src/assets/...` replacement path for a disallowed
 * `public/...` file or root-relative `/...` image reference.
 */
export function suggestSrcAssetsPath(rawRefOrPublicRel, context = {}) {
  const cleaned = String(rawRefOrPublicRel ?? '')
    .trim()
    .replace(/\\/g, '/')
    .split(/[?#]/)[0]
    .replace(/^(?:\.\/|\/)+/, '')
    .replace(/^public\/+/i, '');

  const baseName = path.posix.basename(cleaned) || 'image.png';
  if (/^uploads\//i.test(cleaned)) {
    return `src/assets/uploads/${cleaned.slice('uploads/'.length)}`;
  }
  if (/^brand\//i.test(cleaned)) {
    return `src/assets/brand/${cleaned.slice('brand/'.length)}`;
  }
  if (/^og-default\.(?:png|jpe?g|webp|avif|svg)$/i.test(cleaned)) {
    return 'src/assets/og-default.png';
  }
  if (context.collection && context.group) {
    return `src/assets/content/${context.collection}/${context.group}/${baseName}`;
  }
  if (/^images\//i.test(cleaned)) {
    return `src/assets/uploads/${cleaned.slice('images/'.length)}`;
  }
  return `src/assets/uploads/${cleaned || baseName}`;
}

/**
 * Returns `true` when an image reference points to a disallowed root-relative
 * `/...` path or explicit `public/...` path outside the narrow favicon/PWA whitelist.
 */
export function isDisallowedPublicImageRef(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (
    !trimmed ||
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith('//') ||
    /^data:/i.test(trimmed) ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    /^\/?src\/assets\//i.test(trimmed)
  ) {
    return false;
  }
  if (/^\/?public\//i.test(trimmed)) {
    const cleanPublicRel = trimmed
      .replace(/\\/g, '/')
      .split(/[?#]/)[0]
      .replace(/^\/?public\/+/i, '');
    return !isAllowedPublicImageRelPath(cleanPublicRel);
  }
  if (trimmed.startsWith('/')) {
    const cleanRel = trimmed
      .replace(/\\/g, '/')
      .split(/[?#]/)[0]
      .replace(/^\/+/, '');
    if (!cleanRel) return false;
    if (/^(?:_astro|og)\//i.test(cleanRel) || cleanRel.toLowerCase() === 'icons.svg') {
      return false;
    }
    return !isAllowedPublicImageRelPath(cleanRel);
  }
  return false;
}

/**
 * Lists all image files under `public/` that are outside the allowed root
 * favicon/PWA whitelist (excluding `public/assets/aistudio/` dev scratch files
 * and non-image downloads/fonts/`_headers`).
 */
export function findDisallowedPublicImages(rootDir) {
  const publicDir = path.join(rootDir, 'public');
  if (!fs.existsSync(publicDir)) return [];

  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const abs = path.join(dir, entry.name);
      const rel = path.relative(publicDir, abs).split(path.sep).join('/');
      if (entry.isDirectory()) {
        if (rel === 'assets/aistudio' || rel === '_astro' || rel === 'pagefind') continue;
        walk(abs);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).slice(1).toLowerCase();
        if (!PUBLIC_IMAGE_EXTENSIONS.has(ext)) continue;
        if (!isAllowedPublicImageRelPath(rel)) {
          found.push({
            relPath: `public/${rel}`,
            publicUrl: `/${rel}`,
            ext,
            suggestion: suggestSrcAssetsPath(`public/${rel}`),
          });
        }
      }
    }
  };
  walk(publicDir);
  return found.sort((a, b) => a.relPath.localeCompare(b.relPath));
}

/**
 * Collects image references declared inside merged config (`brand.logo`,
 * `site.socialImage.path`, `content.types.*.hero.{index,entry}.image`, `ui.homeSections`).
 */
export function collectConfigImageRefs(appConfig) {
  const refs = [];
  if (!appConfig || typeof appConfig !== 'object') return refs;

  const pushIfString = (field, value) => {
    if (typeof value === 'string' && value.trim()) {
      refs.push({ field, ref: value.trim() });
    }
  };

  const logo = appConfig.brand?.logo;
  if (logo && typeof logo === 'object') {
    pushIfString('brand.logo.light', logo.light);
    pushIfString('brand.logo.dark', logo.dark);
    if (logo.byLocale && typeof logo.byLocale === 'object') {
      for (const [loc, locLogo] of Object.entries(logo.byLocale)) {
        if (!locLogo || typeof locLogo !== 'object') continue;
        pushIfString(`brand.logo.byLocale.${loc}.light`, locLogo.light);
        pushIfString(`brand.logo.byLocale.${loc}.dark`, locLogo.dark);
      }
    }
  }

  pushIfString('site.socialImage.path', appConfig.site?.socialImage?.path);

  const types = appConfig.content?.types;
  if (types && typeof types === 'object') {
    for (const [key, cfg] of Object.entries(types)) {
      if (!cfg || typeof cfg !== 'object') continue;
      pushIfString(`content.types.${key}.hero.index.image`, cfg.hero?.index?.image);
      pushIfString(`content.types.${key}.hero.entry.image`, cfg.hero?.entry?.image);
    }
  }

  if (Array.isArray(appConfig.ui?.homeSections)) {
    for (const ref of collectSectionAssetRefs(appConfig.ui.homeSections)) {
      if (typeof ref === 'string' && ref.trim()) {
        refs.push({ field: 'ui.homeSections', ref: ref.trim() });
      }
    }
  }

  return refs;
}

/**
 * Scans `client/` components/scripts/styles for disallowed root-relative image
 * references (`/images/...`, `/brand/...`, `/uploads/...`, `<img src="/...">`, etc.)
 * outside the narrow root favicon/PWA whitelist.
 */
export function findDisallowedClientImageRefs(rootDir) {
  const clientDir = path.join(rootDir, 'client');
  if (!fs.existsSync(clientDir)) return [];

  const results = [];
  const seenPerFile = new Set();

  const record = (relFile, rawRef) => {
    const ref = String(rawRef ?? '').trim();
    if (!isDisallowedPublicImageRef(ref)) return;
    const key = `${relFile}::${ref}`;
    if (seenPerFile.has(key)) return;
    seenPerFile.add(key);
    results.push({
      file: relFile,
      ref,
      suggestion: suggestSrcAssetsPath(ref),
    });
  };

  const scanFile = (absPath) => {
    const relFile = path.relative(rootDir, absPath).split(path.sep).join('/');
    const ext = path.extname(absPath).toLowerCase();
    const raw = fs.readFileSync(absPath, 'utf-8');
    // Strip HTML comments and CSS/JS block comments so doc notes don't trigger false positives
    const text = raw
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');

    // 1. `<img src="/...">`, `<source src="/...">`, `<ResponsiveImage src="/...">`
    for (const m of text.matchAll(
      /<(?:img|source|ResponsiveImage)\b[^>]*?\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|\{\s*["'`]([^"'`]+)["'`]\s*\})/gi
    )) {
      record(relFile, m[1] || m[2] || m[3]);
    }

    // 2. JSX Component image props (`image=`, `backgroundImage=`, etc.)
    for (const m of text.matchAll(
      /\b(?:image|backgroundImage|parallaxImage|bottomImage|avatar|sideImage|backdropImage)\s*=\s*(?:"([^"]+)"|'([^']+)'|\{\s*["'`]([^"'`]+)["'`]\s*\})/g
    )) {
      record(relFile, m[1] || m[2] || m[3]);
    }

    // 3. JS/TS object properties (`{ image: '/...', parallaxImage: '/...' }`)
    for (const m of text.matchAll(
      /\b(?:image|backgroundImage|parallaxImage|bottomImage|avatar|sideImage|backdropImage)\s*:\s*["'`]([^"'`\r\n]+)["'`]/g
    )) {
      record(relFile, m[1]);
    }

    // 4. CSS `url('/images/...')` where path targets an image extension (skips `.woff2`/`.ttf`)
    for (const m of text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) {
      const candidate = String(m[1] || '').trim();
      const urlExt = path.posix.extname(candidate.split(/[?#]/)[0]).slice(1).toLowerCase();
      if (PUBLIC_IMAGE_EXTENSIONS.has(urlExt)) {
        record(relFile, candidate);
      }
    }

    // 5. Explicit `/images/`, `/brand/`, `/uploads/`, or `public/(images|brand|uploads)/` string paths
    for (const m of text.matchAll(
      /["'`]((?:\/?public\/|\/)(?:images|brand|uploads)\/[^"'`\s?#)]+)["'`]/gi
    )) {
      record(relFile, m[1]);
    }

    // 6. Markdown image syntax if present inside `.astro`/strings
    if (ext !== '.css') {
      for (const m of text.matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g)) {
        record(relFile, m[1]);
      }
    }
  };

  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(abs);
      } else if (
        entry.isFile() &&
        /\.(astro|ts|tsx|js|jsx|css)$/i.test(entry.name) &&
        !/\.(?:test|spec)\.[jt]sx?$/i.test(entry.name)
      ) {
        scanFile(abs);
      }
    }
  };

  walk(clientDir);
  return results.sort((a, b) => a.file.localeCompare(b.file) || a.ref.localeCompare(b.ref));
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

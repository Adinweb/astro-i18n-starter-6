/**
 * Studio logo and media asset upload, listing, preview, and deletion handlers.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  ALLOWED_ASSET_EXTS,
  ALLOWED_LOGO_MIMES,
  ALLOWED_UPLOAD_ASSET_MIMES,
  isPlainObject,
} from '../schema-rules.mjs';
import { assertSafeSvg } from '../svg-sanitize.mjs';
import { assertConfinedPath } from './http.mjs';

export function saveUploadedLogo(rootDir, payload) {
  const variant = payload.variant === 'dark' ? 'dark' : 'light';
  const dataUrl = String(payload.dataUrl ?? '');
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    throw new Error('Invalid logo data URL. Upload SVG, PNG, WebP, or JPG.');
  }
  const mime = match[1].toLowerCase();
  const ext = ALLOWED_LOGO_MIMES.get(mime);
  if (!ext) {
    throw new Error(`Unsupported logo MIME type "${mime}".`);
  }

  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length === 0 || bytes.length > 1024 * 1024) {
    throw new Error('Logo image must be between 1 byte and 1 MB.');
  }
  if (mime === 'image/svg+xml') {
    assertSafeSvg(bytes);
  }

  const brandDir = path.join(rootDir, 'src', 'assets', 'brand');
  const legacyBrandDir = path.join(rootDir, 'public', 'brand');
  fs.mkdirSync(brandDir, { recursive: true });
  const prefix = variant === 'dark' ? 'logo-dark' : 'logo';
  for (const dir of [brandDir, legacyBrandDir]) {
    if (!fs.existsSync(dir)) continue;
    for (const existing of fs.readdirSync(dir)) {
      if (existing.startsWith(`${prefix}.`)) {
        fs.rmSync(assertConfinedPath(dir, path.join(dir, existing)), { force: true });
      }
    }
  }
  if (fs.existsSync(legacyBrandDir) && fs.readdirSync(legacyBrandDir).length === 0) {
    fs.rmSync(legacyBrandDir, { recursive: true, force: true });
  }
  const destFile = `${prefix}${ext}`;
  const destPath = assertConfinedPath(brandDir, path.join(brandDir, destFile));
  fs.writeFileSync(destPath, bytes);
  const assetPath = `src/assets/brand/${destFile}`;
  return { assetPath, publicPath: assetPath, file: path.relative(rootDir, destPath) };
}

const PROTECTED_PUBLIC_ASSET_RE =
  /^\/(?:favicon\.(?:ico|svg|png)|apple-touch-icon\.png|icon-\d+\.png|robots\.txt|manifest\.webmanifest)$/i;
const PROTECTED_ASSET_PATHS = new Set(['src/assets/og-default.png']);

function addAssetUsage(usageMap, key, sourceFile) {
  if (!key) return;
  let set = usageMap.get(key);
  if (!set) {
    set = new Set();
    usageMap.set(key, set);
  }
  set.add(sourceFile);
}

function collectWorkspaceAssetUsage(rootDir, knownAssetPaths) {
  const usageMap = new Map();
  const publicDir = path.join(rootDir, 'public');
  const srcAssetsDir = path.join(rootDir, 'src', 'assets');
  const knownSet = new Set(knownAssetPaths);

  const normalizeCandidate = (rawToken, baseDir) => {
    const token = String(rawToken || '')
      .trim()
      .replace(/^[('"`]+|[)'"`,;]+$/g, '');
    if (!token || /^(?:https?:|data:|mailto:|tel:|#)/i.test(token)) return null;

    if (/^\/?src\/assets\//i.test(token)) {
      return `src/assets/${token.replace(/^\/?src\/assets\/+/i, '')}`;
    }
    if (token.startsWith('./') || token.startsWith('../')) {
      const resolved = path.resolve(baseDir, token);
      if (resolved.startsWith(srcAssetsDir + path.sep)) {
        return `src/assets/${path.relative(srcAssetsDir, resolved).split(path.sep).join('/')}`;
      }
      if (resolved.startsWith(publicDir + path.sep)) {
        return `/${path.relative(publicDir, resolved).split(path.sep).join('/')}`;
      }
      return null;
    }
    if (token.startsWith('/') && knownSet.has(token)) {
      return token;
    }
    const barePublic = `/${token.replace(/^\/+/, '')}`;
    if (knownSet.has(barePublic)) {
      return barePublic;
    }
    return null;
  };

  const scanFileText = (filePath) => {
    const relSource = path.relative(rootDir, filePath).split(path.sep).join('/');
    const baseDir = path.dirname(filePath);
    let raw = '';
    try {
      raw = fs.readFileSync(filePath, 'utf-8');
    } catch {
      return;
    }
    // Check explicit quoted strings, markdown links, and YAML values
    const matches = raw.matchAll(
      /(?:['"`])([^'"`\r\n]+)(?:['"`])|!\[[^\]]*\]\(([^)\s]+)\)|:\s*([^\s'"`#\r\n,]+?\.(?:svg|png|jpe?g|webp|avif|gif|ico))/gi
    );
    for (const m of matches) {
      const candidate = m[1] || m[2] || m[3];
      if (!candidate) continue;
      const norm = normalizeCandidate(candidate, baseDir);
      if (norm && knownSet.has(norm)) {
        addAssetUsage(usageMap, norm, relSource);
      }
    }
  };

  const walkTextFiles = (dir, exts) => {
    if (!fs.existsSync(dir)) return;
    const stack = [dir];
    while (stack.length > 0) {
      const cur = stack.pop();
      for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue;
        const abs = path.join(cur, entry.name);
        if (entry.isDirectory()) {
          stack.push(abs);
        } else if (entry.isFile() && exts.has(path.extname(entry.name).toLowerCase())) {
          scanFileText(abs);
        }
      }
    }
  };

  for (const singleFile of ['app.config.json', 'client/config.json', 'client/cms.json']) {
    const abs = path.join(rootDir, singleFile);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      scanFileText(abs);
    }
  }
  walkTextFiles(path.join(rootDir, 'client'), new Set(['.astro', '.ts', '.css', '.json']));
  walkTextFiles(path.join(rootDir, 'src', 'content'), new Set(['.md', '.mdx']));

  return usageMap;
}

export function listStudioAssets(rootDir) {
  const results = [];
  const walkImages = (baseDir, source, prefix) => {
    if (!fs.existsSync(baseDir)) return;
    const stack = [baseDir];
    while (stack.length > 0) {
      const dir = stack.pop();
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue;
        const abs = assertConfinedPath(baseDir, path.join(dir, entry.name));
        if (entry.isDirectory()) {
          if (
            entry.name === 'pagefind' ||
            entry.name === '_astro' ||
            (entry.name === 'aistudio' && path.basename(dir) === 'assets')
          ) {
            continue;
          }
          stack.push(abs);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (!ALLOWED_ASSET_EXTS.has(ext)) continue;
          const rel = path.relative(baseDir, abs).split(path.sep).join('/');
          const stat = fs.statSync(abs);
          results.push({
            path: `${prefix}${rel}`,
            name: entry.name,
            source,
            ext: ext.slice(1),
            size: stat.size,
          });
        }
      }
    }
  };
  walkImages(path.join(rootDir, 'public'), 'public', '/');
  walkImages(path.join(rootDir, 'src', 'assets'), 'assets', 'src/assets/');
  results.sort((a, b) => a.path.localeCompare(b.path));

  const usageMap = collectWorkspaceAssetUsage(
    rootDir,
    results.map((item) => item.path)
  );
  for (const item of results) {
    const usedByAll = [...(usageMap.get(item.path) || [])].sort();
    item.usageCount = usedByAll.length;
    item.usedBy = usedByAll.slice(0, 5);
    item.protected =
      PROTECTED_PUBLIC_ASSET_RE.test(item.path) ||
      PROTECTED_ASSET_PATHS.has(item.path) ||
      !item.path.startsWith('src/assets/uploads/');
  }

  return { ok: true, assets: results };
}

export function readStudioAssetPreview(rootDir, rawAssetPath) {
  const relRaw = String(rawAssetPath ?? '').trim();
  if (!relRaw) {
    throw Object.assign(new Error('Asset path is required.'), { statusCode: 400 });
  }
  let targetPath;
  if (/^\/?src\/assets\//i.test(relRaw)) {
    const assetsDir = path.join(rootDir, 'src', 'assets');
    const rel = relRaw.replace(/^\/?src\/assets\//i, '');
    targetPath = assertConfinedPath(assetsDir, path.join(assetsDir, rel));
  } else if (relRaw.startsWith('/')) {
    const publicDir = path.join(rootDir, 'public');
    targetPath = assertConfinedPath(publicDir, path.join(publicDir, relRaw.slice(1)));
  } else {
    throw Object.assign(new Error('Asset preview path must start with "/" or "src/assets/".'), {
      statusCode: 400,
    });
  }
  if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
    throw Object.assign(new Error('Asset file not found.'), { statusCode: 404 });
  }
  const ext = path.extname(targetPath).toLowerCase();
  const mime = ALLOWED_ASSET_EXTS.get(ext);
  if (!mime) {
    throw Object.assign(new Error(`Unsupported asset extension "${ext}".`), { statusCode: 400 });
  }
  return { mime, bytes: fs.readFileSync(targetPath) };
}

export function saveUploadedAsset(rootDir, payload) {
  if (!isPlainObject(payload)) throw new Error('Asset payload must be an object.');
  const dataUrl = String(payload.dataUrl ?? '');
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    throw new Error('Invalid image data URL. Upload SVG, PNG, WebP, AVIF, or JPG.');
  }
  const mime = match[1].toLowerCase();
  const ext = ALLOWED_UPLOAD_ASSET_MIMES.get(mime);
  if (!ext) {
    throw new Error(`Unsupported image MIME type "${mime}".`);
  }
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length === 0 || bytes.length > 1.5 * 1024 * 1024) {
    throw new Error('Uploaded image must be between 1 byte and 1.5 MB.');
  }
  if (mime === 'image/svg+xml') {
    assertSafeSvg(bytes);
  }

  const rawBase = String(payload.filename ?? 'asset')
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const safeBase = rawBase || 'asset';
  const uploadsDir = path.join(rootDir, 'src', 'assets', 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });

  let destFile = `${safeBase}${ext}`;
  let suffix = 2;
  while (fs.existsSync(path.join(uploadsDir, destFile))) {
    destFile = `${safeBase}-${suffix++}${ext}`;
  }
  const destPath = assertConfinedPath(uploadsDir, path.join(uploadsDir, destFile));
  fs.writeFileSync(destPath, bytes);
  const assetPath = `src/assets/uploads/${destFile}`;
  return {
    ok: true,
    assetPath,
    publicPath: assetPath,
    file: path.relative(rootDir, destPath),
    size: bytes.length,
  };
}

export function deleteStudioAsset(rootDir, payload) {
  if (!isPlainObject(payload)) throw new Error('Asset delete payload must be an object.');
  const rawPath = String(payload.path ?? '').trim();
  if (!rawPath.startsWith('src/assets/uploads/')) {
    throw Object.assign(
      new Error('Only uploaded assets under "src/assets/uploads/" can be deleted from Studio.'),
      { statusCode: 400 }
    );
  }
  const uploadsDir = path.join(rootDir, 'src', 'assets', 'uploads');
  const rel = rawPath.slice('src/assets/uploads/'.length);
  if (!rel || rel.includes('\\') || rel.startsWith('/')) {
    throw Object.assign(new Error('Invalid uploaded asset path.'), { statusCode: 400 });
  }
  const targetPath = assertConfinedPath(uploadsDir, path.join(uploadsDir, rel));
  if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
    throw Object.assign(new Error('Uploaded asset file not found.'), { statusCode: 404 });
  }
  const ext = path.extname(targetPath).toLowerCase();
  if (!ALLOWED_ASSET_EXTS.has(ext)) {
    throw Object.assign(new Error(`Unsupported asset extension "${ext}".`), { statusCode: 400 });
  }
  fs.rmSync(targetPath, { force: true });
  return { ok: true, deleted: rawPath };
}

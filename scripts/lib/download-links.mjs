/**
 * Shared detection and grouped reporting for downloadable document links
 * (PDFs, Office docs, archives, spreadsheets, etc.) that must live in `public/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from './frontmatter.mjs';

export const PUBLIC_DOWNLOAD_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'csv',
  'zip',
  'tar',
  'gz',
  '7z',
  'rar',
  'txt',
  'rtf',
  'odt',
  'ods',
  'odp',
  'epub',
]);

/** Built-in Astro endpoints with a `.txt` extension generated at build time. */
const GENERATED_TEXT_ENDPOINTS = new Set([
  'robots.txt',
  'llms.txt',
  'llms-full.txt',
  'humans.txt',
  'ads.txt',
  'security.txt',
]);

/**
 * Normalizes a local downloadable document reference into `{ target, expectedPath, ext }`
 * or returns `null` when the value is external, empty, an anchor/query, or not a document.
 *
 * @param {unknown} value
 * @returns {{ target: string; expectedPath: string; ext: string } | null}
 */
export function normalizePublicDownloadRef(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.startsWith('//') ||
    /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    trimmed.startsWith('#') ||
    /^\/?src\/assets\//i.test(trimmed)
  ) {
    return null;
  }

  let rel = '';
  if (/^\/?public\//i.test(trimmed)) {
    rel = trimmed.replace(/^\/?public\/+/i, '');
  } else if (trimmed.startsWith('/')) {
    rel = trimmed.replace(/^\/+/, '');
  } else {
    return null;
  }

  rel = rel.split(/[?#]/)[0].replace(/\\/g, '/').trim();
  if (!rel) return null;

  try {
    rel = decodeURIComponent(rel).replace(/^\/+/, '');
  } catch {
    // Preserve raw escape if malformed so missing check still flags it.
  }

  if (GENERATED_TEXT_ENDPOINTS.has(rel.toLowerCase())) return null;

  const ext = path.posix.extname(rel).slice(1).toLowerCase();
  if (!ext || !PUBLIC_DOWNLOAD_EXTENSIONS.has(ext)) return null;

  return {
    target: `/${rel}`,
    expectedPath: `public/${rel}`,
    ext,
  };
}

export function isDownloadDocumentPath(value) {
  return normalizePublicDownloadRef(value) !== null;
}

/**
 * Groups broken link entries from `link-check.mjs` into grouped missing
 * downloadable files (`missingDownloads`) vs regular broken page/anchor links (`otherBroken`).
 *
 * @param {Array<{ page: string; link: string; target: string }>} uniqueBroken
 */
export function partitionBrokenLinks(uniqueBroken = []) {
  /** @type {Map<string, { target: string; expectedPath: string; ext: string; pages: Set<string>; links: Set<string> }>} */
  const downloadMap = new Map();
  /** @type {Array<{ page: string; link: string; target: string }>} */
  const otherBroken = [];

  for (const entry of uniqueBroken) {
    const info = normalizePublicDownloadRef(entry.target.split('#')[0]);
    if (!info) {
      otherBroken.push(entry);
      continue;
    }
    let group = downloadMap.get(info.target);
    if (!group) {
      group = {
        target: info.target,
        expectedPath: info.expectedPath,
        ext: info.ext,
        pages: new Set(),
        links: new Set(),
      };
      downloadMap.set(info.target, group);
    }
    group.pages.add(entry.page);
    group.links.add(entry.link);
  }

  const missingDownloads = [...downloadMap.values()]
    .map((group) => ({
      target: group.target,
      expectedPath: group.expectedPath,
      ext: group.ext,
      pages: [...group.pages].sort(),
      links: [...group.links].sort(),
    }))
    .sort((a, b) => a.target.localeCompare(b.target));

  return { missingDownloads, otherBroken };
}

function collectObjectStrings(node, pathPrefix, out) {
  if (typeof node === 'string') {
    out.push({ value: node, source: pathPrefix });
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((item, idx) => collectObjectStrings(item, `${pathPrefix}[${idx}]`, out));
    return;
  }
  if (node && typeof node === 'object') {
    for (const [key, val] of Object.entries(node)) {
      collectObjectStrings(val, pathPrefix ? `${pathPrefix}.${key}` : key, out);
    }
  }
}

function stripNonCodeText(raw, isMdx) {
  let text = String(raw ?? '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  if (isMdx) {
    text = text
      .replace(/```[\s\S]*?```/g, '')
      .replace(/`[^`\n]*`/g, '');
  }
  return text;
}

function collectMarkupDownloadRefs(text, isMdx) {
  const refs = [];
  const cleaned = stripNonCodeText(text, isMdx);

  for (const m of cleaned.matchAll(
    /\b(?:href|src|downloadUrl|ctaHref|secondaryCtaHref)\s*=\s*(?:"([^"]+)"|'([^']+)'|\{\s*["'`]([^"'`]+)["'`]\s*\})/gi
  )) {
    const val = m[1] || m[2] || m[3];
    if (val) refs.push(val);
  }

  if (isMdx) {
    for (const m of cleaned.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g)) {
      if (m[1]) refs.push(m[1]);
    }
  }

  const extList = [...PUBLIC_DOWNLOAD_EXTENSIONS].join('|');
  const literalRe = new RegExp(`["'\`]((?:\\/?public\\/|\\/)(?:[^"'\\s?#)]+\\.(?:${extList}))(?:[?#][^"'\\s)]*)?)["'\`]`, 'gi');
  for (const m of cleaned.matchAll(literalRe)) {
    if (m[1]) refs.push(m[1]);
  }

  return refs;
}

/**
 * Scans `src/content/**`, merged config, and `client/` for references to local
 * downloadable files (`/docs/brochure.pdf`, `public/files/guide.pdf`, etc.) that
 * do not exist inside `public/`, returning grouped records sorted by target path.
 *
 * @param {string} rootDir
 * @param {Record<string, any> | null | undefined} [appConfig]
 */
export function findMissingPublicDownloads(rootDir, appConfig = null) {
  const publicRoot = path.resolve(rootDir, 'public');
  /** @type {Map<string, { target: string; expectedPath: string; ext: string; sources: Set<string> }>} */
  const missingMap = new Map();

  const recordCandidate = (rawValue, source) => {
    const info = normalizePublicDownloadRef(rawValue);
    if (!info) return;
    const relFromPublic = info.target.replace(/^\/+/, '');
    const resolved = path.resolve(publicRoot, relFromPublic);
    const exists =
      resolved.startsWith(publicRoot + path.sep) &&
      fs.existsSync(resolved) &&
      fs.statSync(resolved).isFile();
    if (exists) return;

    let entry = missingMap.get(info.target);
    if (!entry) {
      entry = {
        target: info.target,
        expectedPath: info.expectedPath,
        ext: info.ext,
        sources: new Set(),
      };
      missingMap.set(info.target, entry);
    }
    entry.sources.add(source);
  };

  // 1. Content entries (`src/content/**`)
  const contentRoot = path.join(rootDir, 'src', 'content');
  if (fs.existsSync(contentRoot)) {
    const walkContent = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walkContent(abs);
        } else if (entry.isFile() && /\.(?:mdx?|MDX?)$/.test(entry.name)) {
          const relSource = path.relative(contentRoot, abs).split(path.sep).join('/').replace(/\.(?:mdx?|MDX?)$/, '');
          const raw = fs.readFileSync(abs, 'utf-8');
          const { data, body } = parseFrontmatter(raw);
          const fmStrings = [];
          collectObjectStrings(data, '', fmStrings);
          for (const item of fmStrings) {
            recordCandidate(item.value, relSource);
          }
          for (const ref of collectMarkupDownloadRefs(body, true)) {
            recordCandidate(ref, relSource);
          }
        }
      }
    };
    walkContent(contentRoot);
  }

  // 2. Merged config (`appConfig`)
  if (appConfig && typeof appConfig === 'object') {
    const cfgStrings = [];
    collectObjectStrings(appConfig, 'config', cfgStrings);
    for (const item of cfgStrings) {
      recordCandidate(item.value, item.source);
    }
  }

  // 3. Client hooks/blocks/components (`client/`)
  const clientDir = path.join(rootDir, 'client');
  if (fs.existsSync(clientDir)) {
    const walkClient = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue;
        const abs = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walkClient(abs);
        } else if (
          entry.isFile() &&
          /\.(astro|ts|tsx|js|jsx)$/i.test(entry.name) &&
          !/\.(?:test|spec)\.[jt]sx?$/i.test(entry.name)
        ) {
          const relFile = path.relative(rootDir, abs).split(path.sep).join('/');
          const raw = fs.readFileSync(abs, 'utf-8');
          for (const ref of collectMarkupDownloadRefs(raw, false)) {
            recordCandidate(ref, relFile);
          }
        }
      }
    };
    walkClient(clientDir);
  }

  return [...missingMap.values()]
    .map((item) => ({
      target: item.target,
      expectedPath: item.expectedPath,
      ext: item.ext,
      sources: [...item.sources].sort(),
    }))
    .sort((a, b) => a.target.localeCompare(b.target));
}

/**
 * Formats missing downloadable files into one concise, grouped human-readable summary.
 *
 * @param {Array<{ target: string; expectedPath: string; pages?: string[]; sources?: string[] }>} items
 * @param {number} [limit]
 */
export function formatGroupedMissingDownloads(items, limit = 10) {
  return items.slice(0, limit).map((item) => {
    const refs = item.pages ?? item.sources ?? [];
    const preview = refs.slice(0, 4).join(', ') + (refs.length > 4 ? `, +${refs.length - 4} more` : '');
    return `${item.target} → expected at ${item.expectedPath}${preview ? ` (referenced on: ${preview})` : ''}`;
  });
}

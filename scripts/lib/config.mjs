/**
 * Three-tier configuration helpers for Node CLI scripts.
 *
 * Layer 1 (Upstream SSOT): `app.config.json`
 * Layer 2 (Client Developer Overrides): `client/config.json`
 * Layer 3 (Client CMS Settings): `client/cms.json`
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  deepMergeConfig,
  diffSparseConfig,
  mergeLayeredConfig,
  sanitizeCmsConfig,
} from './config-merge.mjs';

export { deepMergeConfig, diffSparseConfig, mergeLayeredConfig, sanitizeCmsConfig };

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function coreConfigPathFor(rootDir = defaultRootDir) {
  return path.join(rootDir, 'app.config.json');
}

export function clientConfigPathFor(rootDir = defaultRootDir) {
  return path.join(rootDir, 'client', 'config.json');
}

export function cmsConfigPathFor(rootDir = defaultRootDir) {
  return path.join(rootDir, 'client', 'cms.json');
}

export function readCoreConfig(rootDir = defaultRootDir) {
  return JSON.parse(fs.readFileSync(coreConfigPathFor(rootDir), 'utf-8'));
}

export function readClientConfig(rootDir = defaultRootDir) {
  const filePath = clientConfigPathFor(rootDir);
  if (!fs.existsSync(filePath)) return {};
  const raw = fs.readFileSync(filePath, 'utf-8').trim();
  return raw ? JSON.parse(raw) : {};
}

export function readCmsConfig(rootDir = defaultRootDir) {
  const filePath = cmsConfigPathFor(rootDir);
  if (!fs.existsSync(filePath)) return {};
  const raw = fs.readFileSync(filePath, 'utf-8').trim();
  return raw ? JSON.parse(raw) : {};
}

/**
 * Reads `app.config.json` merged with `client/config.json` only (excluding `cms.json`),
 * used by developer CLI mutators (`site:init`, etc.) so CMS fields never bleed into `client/config.json`.
 */
export function readCoreAndClientConfig(rootDir = defaultRootDir) {
  return deepMergeConfig(readCoreConfig(rootDir), readClientConfig(rootDir));
}

export function readMergedConfig(rootDir = defaultRootDir) {
  return mergeLayeredConfig(readCoreConfig(rootDir), readClientConfig(rootDir), readCmsConfig(rootDir));
}

/**
 * Writes `client/config.json`.
 * By default (`sparse: true`), stores only keys that differ from `app.config.json`.
 */
export function writeClientConfig(nextConfig, { rootDir = defaultRootDir, sparse = true } = {}) {
  const filePath = clientConfigPathFor(rootDir);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const eol = fs.existsSync(filePath)
    ? fs.readFileSync(filePath, 'utf-8').includes('\r\n')
      ? '\r\n'
      : '\n'
    : '\n';

  const payload = sparse ? (diffSparseConfig(readCoreConfig(rootDir), nextConfig) ?? {}) : nextConfig;
  const json = JSON.stringify(payload, null, 2).split('\n').join(eol);
  fs.writeFileSync(filePath, `${json}${eol}`, 'utf-8');
  return payload;
}

/**
 * Flattens active Layer 3 override keys in `client/cms.json` to dot-paths for warnings/UI.
 */
export function listCmsOverridePaths(obj, prefix = '') {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return [];
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    const nextPath = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      out.push(...listCmsOverridePaths(v, nextPath));
    } else if (!Array.isArray(v) || v.length > 0) {
      out.push(nextPath);
    }
  }
  return out;
}


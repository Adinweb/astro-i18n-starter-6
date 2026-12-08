/**
 * Studio project metadata, config overrides, CMS settings, and client bundle export/import handlers.
 */
import fs from 'node:fs';
import path from 'node:path';
import { upsertEnvContent } from '../../client-bootstrap.mjs';
import { syncCollections } from '../../content-sync.mjs';
import { compileMessages } from '../compile-messages.mjs';
import {
  cmsConfigPathFor,
  deepMergeConfig,
  readClientConfig,
  readCmsConfig,
  readCoreAndClientConfig,
  readCoreConfig,
  sanitizeCmsConfig,
  writeClientConfig,
} from '../config.mjs';
import { readLocaleConfig, writeLocaleConfig } from '../locales.mjs';
import { readClientMessages, stripSchema, writeClientMessages } from '../merge-messages.mjs';
import {
  ENV_ALLOWED_KEYS,
  SAFE_I18N_KEY_RE,
  SAFE_PKG_NAME_RE,
  VALID_API_PROVIDERS,
  VALID_LOCALE_CALENDARS,
  assertSafeLocale,
  assertValidHttpUrl,
  isPlainObject,
} from '../schema-rules.mjs';
import {
  cleanConfigBeforeWrite,
  pruneEmptyCmsObjects,
  validateConfigObject,
} from './validators.mjs';
import { readEffectiveEnvValue } from '../validate.mjs';
import { sanitizeLocaleTypography } from './handlers-i18n.mjs';

export { ENV_ALLOWED_KEYS };

export function parseAllowListedEnv(rootDir) {
  const envPath = path.join(rootDir, '.env');
  const result = Object.fromEntries(ENV_ALLOWED_KEYS.map((k) => [k, '']));
  if (!fs.existsSync(envPath)) {
    return { exists: false, vars: result };
  }
  const raw = fs.readFileSync(envPath, 'utf-8');
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const key = match[1];
    if (!ENV_ALLOWED_KEYS.includes(key)) continue;
    let value = match[2].trim();
    const quote = value[0];
    if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) {
      value = value.slice(1, -1);
    } else {
      const inlineComment = value.indexOf(' #');
      if (inlineComment !== -1) value = value.slice(0, inlineComment).trim();
    }
    result[key] = value;
  }
  return { exists: true, vars: result };
}

export function readProjectMeta(rootDir) {
  const pkgPath = path.join(rootDir, 'package.json');
  let pkg = {};
  if (fs.existsSync(pkgPath)) {
    try {
      pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    } catch {
      pkg = {};
    }
  }

  const metaPath = path.join(rootDir, 'metadata.json');
  let appMeta = null;
  if (fs.existsSync(metaPath)) {
    try {
      appMeta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
    } catch {
      appMeta = null;
    }
  }

  const envInfo = parseAllowListedEnv(rootDir);
  const effectiveSiteUrl =
    readEffectiveEnvValue(rootDir, 'SITE_URL', process.env) ||
    String(process.env.APP_URL || '').trim();

  return {
    packageJson: {
      name: typeof pkg.name === 'string' ? pkg.name : '',
      version: typeof pkg.version === 'string' ? pkg.version : '1.0.0',
      description: typeof pkg.description === 'string' ? pkg.description : '',
      author: typeof pkg.author === 'string' ? pkg.author : '',
      license: typeof pkg.license === 'string' ? pkg.license : 'MIT',
      private: Boolean(pkg.private),
    },
    metadataJson: {
      exists: Boolean(appMeta),
      name: typeof appMeta?.name === 'string' ? appMeta.name : '',
      description: typeof appMeta?.description === 'string' ? appMeta.description : '',
    },
    env: {
      exists: envInfo.exists,
      allowedKeys: ENV_ALLOWED_KEYS,
      vars: envInfo.vars,
      effectiveSiteUrl,
    },
  };
}

export function saveProjectMeta(rootDir, payload) {
  if (!isPlainObject(payload)) {
    throw new Error('Project metadata payload must be an object.');
  }

  const updatedFiles = [];

  if (isPlainObject(payload.packageJson)) {
    const pkgPath = path.join(rootDir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const current = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      const p = payload.packageJson;
      if (p.name !== undefined) {
        const name = String(p.name).trim();
        if (!SAFE_PKG_NAME_RE.test(name)) {
          throw new Error(
            `Invalid package.json name "${name}". Use lowercase npm slug characters (e.g. "client-acme-site").`
          );
        }
        current.name = name;
      }
      if (p.version !== undefined) {
        const ver = String(p.version).trim();
        if (!ver) throw new Error('package.json version cannot be empty.');
        current.version = ver;
      }
      if (p.description !== undefined) {
        const desc = String(p.description).trim();
        if (desc) current.description = desc;
        else delete current.description;
      }
      if (p.author !== undefined) {
        const author = String(p.author).trim();
        if (author) current.author = author;
        else delete current.author;
      }
      if (p.license !== undefined) {
        const license = String(p.license).trim();
        if (license) current.license = license;
      }
      fs.writeFileSync(pkgPath, `${JSON.stringify(current, null, 2)}\n`, 'utf-8');
      updatedFiles.push('package.json');
    }
  }

  if (isPlainObject(payload.metadataJson)) {
    const metaPath = path.join(rootDir, 'metadata.json');
    const current = fs.existsSync(metaPath)
      ? JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
      : { name: '', description: '', permissions: [], capabilities: [] };
    const m = payload.metadataJson;
    if (m.name !== undefined) {
      const name = String(m.name).trim();
      if (!name) throw new Error('metadata.json name cannot be empty.');
      current.name = name;
    }
    if (m.description !== undefined) {
      current.description = String(m.description).trim();
    }
    fs.writeFileSync(metaPath, `${JSON.stringify(current, null, 2)}\n`, 'utf-8');
    updatedFiles.push('metadata.json');
  }

  if (isPlainObject(payload.env)) {
    const updates = {};
    for (const key of ENV_ALLOWED_KEYS) {
      if (!(key in payload.env)) continue;
      const rawVal = String(payload.env[key] ?? '').trim();
      if (key === 'PUBLIC_API_PROVIDER' && rawVal !== '' && !VALID_API_PROVIDERS.has(rawVal)) {
        throw new Error(
          `Invalid .env PUBLIC_API_PROVIDER "${rawVal}". Expected one of: ${[...VALID_API_PROVIDERS].join(', ')}.`
        );
      }
      if (
        rawVal !== '' &&
        ['SITE_URL', 'PUBLIC_API_BASE_URL', 'PUBLIC_CONTACT_API_URL', 'PUBLIC_NEWSLETTER_API_URL'].includes(key)
      ) {
        if (key === 'SITE_URL' || !rawVal.startsWith('/') || rawVal.startsWith('//')) {
          assertValidHttpUrl(rawVal, `.env ${key}`);
        }
      }
      updates[key] = rawVal;
    }
    if (Object.keys(updates).length > 0) {
      const envPath = path.join(rootDir, '.env');
      const existing = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf-8') : '';
      fs.writeFileSync(envPath, upsertEnvContent(existing, updates), 'utf-8');
      updatedFiles.push('.env');
    }
  }

  return {
    ok: true,
    updatedFiles,
    projectMeta: readProjectMeta(rootDir),
  };
}

export function saveConfigPatch(rootDir, body) {
  const partial = body.patch && typeof body.patch === 'object' ? body.patch : body;
  const replaceRaw = body.replace === true;

  const coreCfg = readCoreConfig(rootDir);
  const currentFull = readCoreAndClientConfig(rootDir);
  const base = replaceRaw
    ? deepMergeConfig(
        coreCfg,
        partial.content === undefined && currentFull.content !== undefined
          ? { content: currentFull.content }
          : {}
      )
    : currentFull;
  const nextFullConfig = cleanConfigBeforeWrite(deepMergeConfig(base, partial));
  const errors = validateConfigObject(nextFullConfig, rootDir);
  if (errors.length > 0) {
    throw Object.assign(new Error(errors.join('\n')), { statusCode: 400 });
  }
  const sparse = writeClientConfig(nextFullConfig, { rootDir, sparse: true });
  return { ok: true, clientOverrides: sparse };
}

export function saveCmsConfig(rootDir, body) {
  const reset = body.reset === true;
  const rawCms = isPlainObject(body.cms) ? body.cms : isPlainObject(body) && !('reset' in body) ? body : {};

  const cmsPath = cmsConfigPathFor(rootDir);
  fs.mkdirSync(path.dirname(cmsPath), { recursive: true });
  if (reset) {
    fs.writeFileSync(cmsPath, '{}\n', 'utf-8');
    return { ok: true, cmsOverrides: {} };
  }
  if (isPlainObject(rawCms.business?.geo)) {
    const g = rawCms.business.geo;
    const isBlank = (v) =>
      v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
    if (!(isBlank(g.lat) && isBlank(g.lng))) {
      const geoErrors = validateConfigObject({ business: { geo: g } }, rootDir);
      if (geoErrors.length > 0) {
        throw Object.assign(new Error(geoErrors.join('\n')), { statusCode: 400 });
      }
    }
  }
  const cleaned = pruneEmptyCmsObjects(sanitizeCmsConfig(rawCms));
  if (isPlainObject(cleaned.ui?.topBanner)) {
    const coerceBannerNums = (target) => {
      for (const numKey of ['dismissTtlDays', 'dismissVersion', 'heightPx']) {
        const rawVal = target[numKey];
        if (rawVal !== undefined && typeof rawVal !== 'number') {
          const n = Number(rawVal);
          if (Number.isFinite(n)) target[numKey] = n;
        }
      }
    };
    coerceBannerNums(cleaned.ui.topBanner);
    if (Array.isArray(cleaned.ui.topBanner.items)) {
      cleaned.ui.topBanner.items = cleaned.ui.topBanner.items.map((item) => {
        if (!isPlainObject(item)) return item;
        const nextItem = { ...item };
        coerceBannerNums(nextItem);
        return nextItem;
      });
    }
  }
  if (Array.isArray(cleaned.redirects)) {
    cleaned.redirects = cleaned.redirects.map((r) =>
      isPlainObject(r) ? { ...r, status: Number(r.status) === 302 ? 302 : 301 } : r
    );
    if (cleaned.redirects.length === 0) delete cleaned.redirects;
  }
  const mergedCheck = deepMergeConfig(readCoreAndClientConfig(rootDir), cleaned);
  const errors = validateConfigObject(mergedCheck, rootDir);
  if (errors.length > 0) {
    throw Object.assign(new Error(errors.join('\n')), { statusCode: 400 });
  }
  fs.writeFileSync(cmsPath, `${JSON.stringify(cleaned, null, 2)}\n`, 'utf-8');
  return { ok: true, cmsOverrides: cleaned };
}

export function exportClientBundle(rootDir) {
  const locales = readLocaleConfig(rootDir);
  const config = readClientConfig(rootDir);
  const cms = readCmsConfig(rootDir);
  const messages = {};
  for (const loc of locales.locales) {
    messages[loc] = stripSchema(readClientMessages(loc, rootDir));
  }
  return {
    ok: true,
    version: 1,
    exportedAt: new Date().toISOString(),
    bundle: {
      locales,
      config,
      cms,
      messages,
    },
  };
}

export function importClientBundle(rootDir, payload) {
  if (!isPlainObject(payload)) throw new Error('Bundle payload must be an object.');
  const bundle = isPlainObject(payload.bundle) ? payload.bundle : payload;

  let nextLocales = readLocaleConfig(rootDir);
  if (bundle.locales !== undefined) {
    if (!isPlainObject(bundle.locales) || !Array.isArray(bundle.locales.locales) || bundle.locales.locales.length === 0) {
      throw new Error('bundle.locales.locales must be a non-empty array.');
    }
    const cleanLocales = bundle.locales.locales.map((l) => assertSafeLocale(l));
    const defaultLocale = assertSafeLocale(bundle.locales.defaultLocale ?? cleanLocales[0]);
    if (!cleanLocales.includes(defaultLocale)) {
      throw new Error(`bundle.locales.defaultLocale "${defaultLocale}" must be included in locales.`);
    }
    const cleanMeta = {};
    if (isPlainObject(bundle.locales.metadata)) {
      for (const [locRaw, meta] of Object.entries(bundle.locales.metadata)) {
        const loc = assertSafeLocale(locRaw);
        if (!isPlainObject(meta)) continue;
        cleanMeta[loc] = {
          ...(meta.name ? { name: String(meta.name).trim() } : {}),
          ...(meta.dir && ['ltr', 'rtl'].includes(meta.dir) ? { dir: meta.dir } : {}),
          ...(meta.htmlLang ? { htmlLang: assertSafeLocale(meta.htmlLang) } : {}),
          ...(meta.calendar && VALID_LOCALE_CALENDARS.has(String(meta.calendar).trim())
            ? { calendar: String(meta.calendar).trim() }
            : {}),
          ...(isPlainObject(meta.typography)
            ? {
                typography: sanitizeLocaleTypography(
                  meta.typography,
                  loc,
                  meta.dir === 'rtl' ? 'rtl' : 'ltr',
                  rootDir
                ),
              }
            : {}),
        };
      }
    }
    nextLocales = {
      defaultLocale,
      locales: cleanLocales,
      metadata: cleanMeta,
    };
  }

  const coreCfg = readCoreConfig(rootDir);
  const nextConfigInput = bundle.config !== undefined ? bundle.config : readClientConfig(rootDir);
  if (!isPlainObject(nextConfigInput)) {
    throw new Error('bundle.config must be an object.');
  }
  const nextFullConfig = cleanConfigBeforeWrite(deepMergeConfig(coreCfg, nextConfigInput));
  const configErrors = validateConfigObject(nextFullConfig, rootDir);
  if (configErrors.length > 0) {
    throw Object.assign(new Error(configErrors.join('\n')), { statusCode: 400 });
  }

  const nextCmsInput = bundle.cms !== undefined ? bundle.cms : readCmsConfig(rootDir);
  if (!isPlainObject(nextCmsInput)) {
    throw new Error('bundle.cms must be an object.');
  }
  const cleanedCms = pruneEmptyCmsObjects(sanitizeCmsConfig(nextCmsInput));
  const mergedCmsErrors = validateConfigObject(deepMergeConfig(nextFullConfig, cleanedCms), rootDir);
  if (mergedCmsErrors.length > 0) {
    throw Object.assign(new Error(mergedCmsErrors.join('\n')), { statusCode: 400 });
  }

  const validatedMessages = {};
  if (bundle.messages !== undefined) {
    if (!isPlainObject(bundle.messages)) {
      throw new Error('bundle.messages must be an object keyed by locale.');
    }
    for (const [locRaw, dict] of Object.entries(bundle.messages)) {
      const loc = assertSafeLocale(locRaw);
      if (!isPlainObject(dict)) {
        throw new Error(`bundle.messages.${loc} must be an object.`);
      }
      const cleanDict = {};
      for (const [k, v] of Object.entries(dict)) {
        if (!SAFE_I18N_KEY_RE.test(k)) {
          throw new Error(`Invalid message key "${k}" in bundle.messages.${loc}.`);
        }
        if (
          typeof v === 'string' ||
          (Array.isArray(v) && v.every((x) => typeof x === 'string' || isPlainObject(x)))
        ) {
          cleanDict[k] = v;
        } else {
          throw new Error(
            `Message "${loc}.${k}" must be a string or array of strings/ICU variant objects.`
          );
        }
      }
      validatedMessages[loc] = cleanDict;
    }
  }

  if (bundle.locales !== undefined) {
    writeLocaleConfig(nextLocales, rootDir);
  }
  const sparseConfig = writeClientConfig(nextFullConfig, { rootDir, sparse: true });
  const cmsPath = cmsConfigPathFor(rootDir);
  fs.mkdirSync(path.dirname(cmsPath), { recursive: true });
  fs.writeFileSync(cmsPath, `${JSON.stringify(cleanedCms, null, 2)}\n`, 'utf-8');

  for (const [loc, dict] of Object.entries(validatedMessages)) {
    writeClientMessages(loc, dict, rootDir);
  }
  syncCollections(rootDir, { check: false });
  compileMessages(rootDir);

  return {
    ok: true,
    locales: nextLocales.locales,
    clientOverrides: sparseConfig,
    cmsOverrides: cleanedCms,
    updatedMessageLocales: Object.keys(validatedMessages),
  };
}

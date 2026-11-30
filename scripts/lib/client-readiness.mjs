// @ts-check
/**
 * Shared client-handoff readiness checks consumed by `scripts/doctor.mjs`
 * and Studio health diagnostics (`scripts/lib/studio/handlers-ops.mjs`).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getKnownTypes, readContentTypes } from './content-types.mjs';
import { parseFrontmatter } from './frontmatter.mjs';
import { VALID_API_PROVIDERS } from './schema-rules.mjs';
import { readDotEnvValue } from './validate.mjs';

/** @type {Readonly<Record<string, string>>} */
export const STARTER_DEFAULT_ASSET_HASHES = Object.freeze({
  'public/favicon.svg': '2d7a310283d6f9cc753210d83224cd6db6348cb82a5536348884e5831d46203f',
  'public/favicon.ico': '09d2ac08d8cca9b6e1f90221f345a8c4dd0371c64a0dc52b6f96fc589b1e3d67',
  'src/assets/og-default.png': '3c63cd2b2d19bcf44813db44c4208711acad7441e7529a7f13ac7b6af0382c68',
});

const PLACEHOLDER_EMAIL_RE =
  /^(?:.*@(?:example\.(?:com|org|net)|starter\.local|localhost|test\.local|invalid)|(?:test|demo|noreply)@example\..+)$/i;

const TEST_ENDPOINT_HOST_RE =
  /(?:httpbin\.org|webhook\.site|requestbin|pipedream\.net|beeceptor\.com|postman-echo\.com|mocky\.io|jsonplaceholder\.typicode\.com|localhost(?::\d+)?|127\.0\.0\.1(?::\d+)?|example\.(?:com|org|net))/i;

const DEMO_SHOWCASE_GROUPS = new Set(['components', 'components-herosections']);
const DEMO_FORM_ID_RE = /(?:^|["'\s=])id\s*=\s*["'](demo-(?:contact|auth|newsletter)[^"']*)["']/i;
const AUTH_PREVIEW_RE = /<AuthFormCard\b[^>]*\bpreview(?:\s*=\s*\{?\s*true\s*\}?|(?=\s|\/?>))/i;

/**
 * @param {string} absPath
 * @returns {string}
 */
function sha256File(absPath) {
  return crypto.createHash('sha256').update(fs.readFileSync(absPath)).digest('hex');
}

/**
 * Checks whether starter default brand/social files (`favicon.*`, `src/assets/og-default.png`)
 * are still byte-identical to the upstream starter template assets.
 *
 * @param {string} rootDir
 */
export function inspectStarterDefaultAssets(rootDir) {
  /** @type {string[]} */
  const unchangedFavicons = [];
  /** @type {string[]} */
  const unchangedOg = [];
  let checkedCount = 0;

  for (const relPath of ['public/favicon.svg', 'public/favicon.ico']) {
    const absPath = path.join(rootDir, relPath);
    if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) continue;
    checkedCount += 1;
    if (sha256File(absPath) === STARTER_DEFAULT_ASSET_HASHES[relPath]) {
      unchangedFavicons.push(relPath);
    }
  }

  const ogRel = 'src/assets/og-default.png';
  const ogAbs = path.join(rootDir, ogRel);
  if (fs.existsSync(ogAbs) && fs.statSync(ogAbs).isFile()) {
    checkedCount += 1;
    if (sha256File(ogAbs) === STARTER_DEFAULT_ASSET_HASHES[ogRel]) {
      unchangedOg.push(ogRel);
    }
  }

  return {
    checkedCount,
    unchangedFavicons,
    unchangedOg,
    unchanged: [...unchangedFavicons, ...unchangedOg],
  };
}

/**
 * Returns `true` when a contact email is empty or points to a placeholder domain.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isPlaceholderContactEmail(value) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return true;
  return PLACEHOLDER_EMAIL_RE.test(trimmed);
}

/**
 * Returns `true` when an API/webhook URL points to localhost or a testing sandbox service.
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isTestFormEndpoint(value) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return false;
  return TEST_ENDPOINT_HOST_RE.test(trimmed);
}

/**
 * @param {string} source
 * @returns {string}
 */
function stripDocCodeSnippets(source) {
  return source
    .replace(/```[\s\S]*?```/g, '')
    .replace(/usage=\{`[\s\S]*?`\}/g, '');
}

/**
 * @typedef {{ source: string; reason: string }} DemoFormIssue
 */

/**
 * @param {unknown} sections
 * @param {string} sourceLabel
 * @param {DemoFormIssue[]} issues
 */
function inspectSectionListForDemoForms(sections, sourceLabel, issues) {
  if (!Array.isArray(sections)) return;
  for (const section of sections) {
    if (!section || typeof section !== 'object') continue;
    const block = String(section.block || '');
    const props = section.props && typeof section.props === 'object' ? section.props : {};
    if (block === 'AuthFormCard' && props.preview === true) {
      issues.push({
        source: sourceLabel,
        reason: 'AuthFormCard section has preview: true enabled',
      });
    }
    if (typeof props.id === 'string' && /^demo-(?:contact|auth|newsletter)/i.test(props.id)) {
      issues.push({
        source: sourceLabel,
        reason: `Section uses demo form id "${props.id}"`,
      });
    }
    if (isTestFormEndpoint(props.endpoint)) {
      issues.push({
        source: sourceLabel,
        reason: `Section form endpoint points to a test URL (${props.endpoint})`,
      });
    }
  }
}

/**
 * Inspects effective API configuration across three-tier config and `PUBLIC_*` env overrides.
 *
 * @param {string} rootDir
 * @param {Record<string, any> | null | undefined} appConfig
 * @param {Record<string, string | undefined>} [envVars]
 */
export function inspectApiConfigReadiness(rootDir, appConfig, envVars = {}) {
  /** @param {string} key */
  const readEnv = (key) =>
    String(envVars[key] ?? process.env[key] ?? readDotEnvValue(rootDir, key) ?? '').trim();

  const rawEnvProvider = readEnv('PUBLIC_API_PROVIDER');
  const validProviders = /** @type {ReadonlySet<string>} */ (VALID_API_PROVIDERS);
  const invalidEnvProvider = Boolean(rawEnvProvider) && !validProviders.has(rawEnvProvider);
  const provider =
    rawEnvProvider && validProviders.has(rawEnvProvider)
      ? rawEnvProvider
      : String(appConfig?.api?.provider || 'custom').trim();
  const web3formsKey = String(readEnv('PUBLIC_WEB3FORMS_KEY') || appConfig?.api?.accessKey || '').trim();
  const apiBaseUrl = String(readEnv('PUBLIC_API_BASE_URL') || appConfig?.api?.baseUrl || '').trim();
  const contactEnvUrl = readEnv('PUBLIC_CONTACT_API_URL');
  const newsletterEnvUrl = readEnv('PUBLIC_NEWSLETTER_API_URL');
  const contactEndpoint = String(contactEnvUrl || appConfig?.api?.endpoints?.contact || '').trim();
  const newsletterEndpoint = String(newsletterEnvUrl || appConfig?.api?.endpoints?.newsletter || '').trim();
  const turnstileSiteKey = String(readEnv('PUBLIC_TURNSTILE_SITE_KEY') || appConfig?.api?.turnstileSiteKey || '').trim();
  const missingWeb3formsKey = provider === 'web3forms' && !web3formsKey;
  const hasContactEndpoint = Boolean(
    apiBaseUrl ||
      /^https?:\/\//i.test(contactEndpoint) ||
      (provider === 'web3forms' && web3formsKey) ||
      contactEnvUrl
  );
  const contactEmail = String(appConfig?.site?.contactEmail ?? '').trim();
  const hasPlaceholderEmail = isPlaceholderContactEmail(contactEmail);

  return {
    provider,
    rawEnvProvider,
    invalidEnvProvider,
    web3formsKey,
    apiBaseUrl,
    contactEndpoint,
    contactEnvUrl,
    newsletterEndpoint,
    newsletterEnvUrl,
    turnstileSiteKey,
    missingWeb3formsKey,
    hasContactEndpoint,
    contactEmail,
    hasPlaceholderEmail,
  };
}

/**
 * Detects active showcase/demo forms, `AuthFormCard preview`, and test webhook URLs.
 *
 * @param {string} rootDir
 * @param {Record<string, any> | null | undefined} appConfig
 * @param {readonly string[]} [locales]
 * @param {Record<string, string | undefined>} [envVars]
 */
export function inspectDemoForms(rootDir, appConfig, locales = [], envVars = {}) {
  /** @type {DemoFormIssue[]} */
  const issues = [];
  /** @type {Array<{ label: string; url: string }>} */
  const testEndpoints = [];

  const endpointEntries = Object.entries(appConfig?.api?.endpoints ?? {}).map(
    ([key, value]) => /** @type {[string, unknown]} */ ([`api.endpoints.${key}`, value])
  );

  /** @type {Array<[string, unknown]>} */
  const candidateUrls = [
    ['api.baseUrl', appConfig?.api?.baseUrl],
    ...endpointEntries,
    ['PUBLIC_API_BASE_URL', envVars.PUBLIC_API_BASE_URL ?? process.env.PUBLIC_API_BASE_URL ?? readDotEnvValue(rootDir, 'PUBLIC_API_BASE_URL')],
    ['PUBLIC_CONTACT_API_URL', envVars.PUBLIC_CONTACT_API_URL ?? process.env.PUBLIC_CONTACT_API_URL ?? readDotEnvValue(rootDir, 'PUBLIC_CONTACT_API_URL')],
    ['PUBLIC_NEWSLETTER_API_URL', envVars.PUBLIC_NEWSLETTER_API_URL ?? process.env.PUBLIC_NEWSLETTER_API_URL ?? readDotEnvValue(rootDir, 'PUBLIC_NEWSLETTER_API_URL')],
  ];

  for (const [label, url] of candidateUrls) {
    if (isTestFormEndpoint(url)) {
      testEndpoints.push({ label, url: String(url).trim() });
    }
  }

  inspectSectionListForDemoForms(appConfig?.ui?.homeSections, 'ui.homeSections', issues);

  const knownTypeSet = new Set(getKnownTypes(rootDir));
  const configuredTypes = appConfig
    ? readContentTypes(appConfig, rootDir).filter(
        (type) => knownTypeSet.has(type.key) && (type.key === 'pages' || type.enabled !== false)
      )
    : [{ key: 'pages', enabled: true }];

  for (const type of configuredTypes) {
    const colDir = path.join(rootDir, 'src', 'content', type.key);
    if (!fs.existsSync(colDir)) continue;
    for (const entry of fs.readdirSync(colDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const group = entry.name;
      const groupDir = path.join(colDir, group);
      for (const loc of locales) {
        const file = ['mdx', 'md']
          .map((ext) => path.join(groupDir, `${loc}.${ext}`))
          .find((candidate) => fs.existsSync(candidate));
        if (!file) continue;

        const raw = fs.readFileSync(file, 'utf-8');
        const parsed = parseFrontmatter(raw);
        /** @type {Record<string, any>} */
        const data = parsed.data && typeof parsed.data === 'object' ? parsed.data : {};
        if (data.draft === true) continue;

        const relPath = path.relative(rootDir, file).replace(/\\/g, '/');
        if (type.key === 'pages' && DEMO_SHOWCASE_GROUPS.has(group)) {
          issues.push({
            source: relPath,
            reason: 'Starter component showcase page is published (contains demo forms)',
          });
          continue;
        }

        inspectSectionListForDemoForms(data.sections, relPath, issues);
        const cleanBody = stripDocCodeSnippets(parsed.body || '');
        if (AUTH_PREVIEW_RE.test(cleanBody)) {
          issues.push({
            source: relPath,
            reason: 'Contains <AuthFormCard preview /> test form',
          });
        }
        const demoMatch = cleanBody.match(DEMO_FORM_ID_RE);
        if (demoMatch) {
          issues.push({
            source: relPath,
            reason: `Contains demo form id "${demoMatch[1]}"`,
          });
        }
      }
    }
  }

  return {
    issues,
    testEndpoints,
    clean: issues.length === 0 && testEndpoints.length === 0,
  };
}

/**
 * Checks whether `ui.topBanner` is enabled while one or more active banners still
 * leave `message` and `messageByLocale` empty (rendering starter template default text).
 *
 * @param {Record<string, any> | null | undefined} appConfig
 */
export function inspectStarterTopBanner(appConfig) {
  const tb = appConfig?.ui?.topBanner;
  if (!tb || tb.enabled !== true) {
    return { enabled: false, activeStarterBanners: /** @type {string[]} */ ([]) };
  }

  /** @param {Record<string, any>} entry */
  const hasCustomMessage = (entry) => {
    if (typeof entry.message === 'string' && entry.message.trim().length > 0) return true;
    if (entry.messageByLocale && typeof entry.messageByLocale === 'object') {
      return Object.values(entry.messageByLocale).some(
        (val) => typeof val === 'string' && val.trim().length > 0
      );
    }
    return false;
  };

  /** @type {string[]} */
  const activeStarterBanners = [];
  if (Array.isArray(tb.items) && tb.items.length > 0) {
    for (const item of tb.items) {
      if (!item || typeof item !== 'object' || item.enabled === false) continue;
      if (!hasCustomMessage(item)) {
        activeStarterBanners.push(String(item.id || 'item'));
      }
    }
  } else if (!hasCustomMessage(tb)) {
    activeStarterBanners.push(String(tb.id || 'site-announcement'));
  }

  return {
    enabled: true,
    activeStarterBanners,
  };
}

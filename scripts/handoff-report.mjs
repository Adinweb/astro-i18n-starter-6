#!/usr/bin/env node
/**
 * One-click client handoff report generator (`npm run handoff:report`).
 *
 * Inspects merged config, .env, locales, published/draft/noindex content routes,
 * contact form & analytics settings, redirects, deploy artifacts, and readiness checks
 * to produce a clean Markdown handoff report (`HANDOFF-REPORT.md` by default).
 *
 * Usage:
 *   npm run handoff:report [-- --out=HANDOFF-REPORT.md] [--stdout] [--json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readMergedConfig } from './lib/config.mjs';
import { getKnownTypes, readContentTypes } from './lib/content-types.mjs';
import { parseFrontmatter } from './lib/frontmatter.mjs';
import { readLocaleConfig } from './lib/locales.mjs';
import { readMergedMessages, stripSchema } from './lib/merge-messages.mjs';
import { validateRedirects } from './lib/redirects.mjs';
import { inspectApiConfigReadiness, inspectStarterTopBanner } from './lib/client-readiness.mjs';
import {
  isDefaultSiteAuthor,
  isPlaceholderSiteUrl,
  isPlaceholderSocialUrl,
  isStarterBrandName,
  isTruthyEnvFlag,
  readEffectiveEnvValue,
} from './lib/validate.mjs';

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function extractOrigin(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!/^https?:\/\//i.test(clean)) return '';
  try {
    return new URL(clean).origin;
  } catch {
    return '';
  }
}

function buildRecommendedCsp({ apiReadiness, analytics }) {
  const scriptHosts = new Set(["'self'", "'unsafe-inline'"]);
  const connectHosts = new Set(["'self'"]);
  const frameHosts = new Set();

  if (apiReadiness.turnstileSiteKey) {
    scriptHosts.add('https://challenges.cloudflare.com');
    frameHosts.add('https://challenges.cloudflare.com');
  }

  if (apiReadiness.provider === 'web3forms') {
    connectHosts.add('https://api.web3forms.com');
  } else if (apiReadiness.provider === 'formspree') {
    connectHosts.add('https://formspree.io');
  } else if (apiReadiness.provider === 'basin') {
    connectHosts.add('https://usebasin.com');
  }
  for (const candidate of [
    apiReadiness.apiBaseUrl,
    apiReadiness.contactEndpoint,
    apiReadiness.newsletterEndpoint,
  ]) {
    const origin = extractOrigin(candidate);
    if (origin) connectHosts.add(origin);
  }

  if (analytics?.ga4Id || analytics?.gtmId) {
    scriptHosts.add('https://www.googletagmanager.com');
    connectHosts.add('https://www.google-analytics.com');
    connectHosts.add('https://region1.google-analytics.com');
  }
  if (analytics?.clarityId) {
    scriptHosts.add('https://www.clarity.ms');
    connectHosts.add('https://www.clarity.ms');
  }
  if (analytics?.plausibleDomain) {
    const pOrigin = extractOrigin(analytics.plausibleSrc) || 'https://plausible.io';
    scriptHosts.add(pOrigin);
    connectHosts.add(pOrigin);
  }
  if (analytics?.umamiWebsiteId && analytics?.umamiSrc) {
    const uOrigin = extractOrigin(analytics.umamiSrc);
    if (uOrigin) {
      scriptHosts.add(uOrigin);
      connectHosts.add(uOrigin);
    }
  }

  const directives = [
    "default-src 'self'",
    `script-src ${Array.from(scriptHosts).join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    `connect-src ${Array.from(connectHosts).join(' ')}`,
    `frame-src ${frameHosts.size > 0 ? Array.from(frameHosts).join(' ') : "'none'"}`,
    "base-uri 'self'",
    "object-src 'none'",
  ];
  return directives.join('; ');
}

/**
 * Computes a complete client handoff summary and formatted Markdown report.
 */
export function buildHandoffReport(rootDir = defaultRootDir, options = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const env = options.env ?? process.env;
  const appConfig = readMergedConfig(resolvedRoot);
  const localeConfig = readLocaleConfig(resolvedRoot);
  const locales = localeConfig.locales ?? [];
  const defaultLocale = localeConfig.defaultLocale || locales[0] || 'en';
  const knownTypes = new Set(getKnownTypes(resolvedRoot));
  const contentTypes = readContentTypes(appConfig, resolvedRoot);

  const siteUrl = readEffectiveEnvValue(resolvedRoot, 'SITE_URL', env) || readEffectiveEnvValue(resolvedRoot, 'APP_URL', env);
  const stagingEnv = isTruthyEnvFlag(readEffectiveEnvValue(resolvedRoot, 'STAGING_NOINDEX', env));
  const robotsPolicy = appConfig.site?.robotsPolicy || 'index';
  const stagingNoindex = stagingEnv || robotsPolicy === 'staging-noindex';

  const apiReadiness = inspectApiConfigReadiness(resolvedRoot, appConfig, env);
  const starterTopBanner = inspectStarterTopBanner(appConfig);
  const contactApiUrl =
    apiReadiness.contactEnvUrl ||
    (/^https?:\/\//i.test(apiReadiness.contactEndpoint) ? apiReadiness.contactEndpoint : '') ||
    apiReadiness.apiBaseUrl;
  const web3FormsKey = apiReadiness.web3formsKey;
  const turnstileKey = apiReadiness.turnstileSiteKey;

  const routesSummary = [];
  const noindexEntries = [];
  let totalPublished = 0;
  let totalDrafts = 0;
  let totalTodoEntries = 0;

  for (const type of contentTypes) {
    const typeDir = path.join(resolvedRoot, 'src', 'content', type.key);
    let published = 0;
    let drafts = 0;
    let noindexCount = 0;
    let groupsCount = 0;

    if (fs.existsSync(typeDir)) {
      const groups = fs
        .readdirSync(typeDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort();
      groupsCount = groups.length;

      for (const group of groups) {
        const groupDir = path.join(typeDir, group);
        for (const locale of locales) {
          const file = ['mdx', 'md']
            .map((ext) => path.join(groupDir, `${locale}.${ext}`))
            .find((candidate) => fs.existsSync(candidate));
          if (!file) continue;

          const raw = fs.readFileSync(file, 'utf-8');
          const { data } = parseFrontmatter(raw);
          const isDraft = data.draft === true;
          const isNoindex = data.noindex === true;
          if (raw.includes('[TODO:')) totalTodoEntries += 1;

          if (isDraft) {
            drafts += 1;
            totalDrafts += 1;
          } else {
            published += 1;
            totalPublished += 1;
          }

          if (isNoindex && !isDraft) {
            noindexCount += 1;
            noindexEntries.push({
              collection: type.key,
              group,
              locale,
              slug: typeof data.slug === 'string' ? data.slug : group,
              title: typeof data.title === 'string' ? data.title : group,
            });
          }
        }
      }
    }

    routesSummary.push({
      collection: type.key,
      enabled: type.enabled !== false,
      knownSchema: knownTypes.has(type.key),
      base: type.base || '/',
      groupsCount,
      published,
      drafts,
      noindexCount,
    });
  }

  let todoDictionaryKeys = 0;
  for (const loc of locales) {
    if (loc === defaultLocale) continue;
    try {
      const dict = stripSchema(readMergedMessages(loc, resolvedRoot));
      for (const val of Object.values(dict)) {
        if (typeof val === 'string' && val.includes('[TODO:')) todoDictionaryKeys += 1;
      }
    } catch {
      // Ignore missing dictionary here; reported in readiness notes.
    }
  }

  const redirects = Array.isArray(appConfig.redirects) ? appConfig.redirects : [];
  const redirectErrors = validateRedirects(redirects);
  const distBuilt = fs.existsSync(path.join(resolvedRoot, 'dist', 'index.html'));
  const deployFiles = ['nginx-headers.conf', '.htaccess-headers', 'nginx-redirects.conf', '.htaccess-redirects'].filter(
    (name) => fs.existsSync(path.join(resolvedRoot, 'deploy', name))
  );
  const deployReceivers = ['telegram-worker.js', 'contact-handler.php', 'nginx.conf'].filter((name) =>
    fs.existsSync(path.join(resolvedRoot, 'docs', 'deploy', name))
  );

  const analyticsProviders = [
    appConfig.analytics?.ga4Id ? `GA4 (${appConfig.analytics.ga4Id})` : null,
    appConfig.analytics?.gtmId ? `GTM (${appConfig.analytics.gtmId})` : null,
    appConfig.analytics?.clarityId ? `Clarity (${appConfig.analytics.clarityId})` : null,
    appConfig.analytics?.plausibleDomain ? `Plausible (${appConfig.analytics.plausibleDomain})` : null,
    appConfig.analytics?.umamiWebsiteId ? `Umami (${appConfig.analytics.umamiWebsiteId})` : null,
  ].filter(Boolean);

  const blockers = [];
  if (isStarterBrandName(appConfig.site?.name)) {
    blockers.push('Site name still uses the starter default.');
  }
  if (isDefaultSiteAuthor(appConfig.site?.author)) {
    blockers.push('site.author is still the starter default ("Astro Starter Team").');
  }
  if (!siteUrl || isPlaceholderSiteUrl(siteUrl)) {
    blockers.push(`SITE_URL is ${siteUrl ? `placeholder ("${siteUrl}")` : 'not configured'}.`);
  }
  if (stagingNoindex) {
    blockers.push('Staging noindex mode is active (`STAGING_NOINDEX` or `site.robotsPolicy: "staging-noindex"`).');
  }
  if (todoDictionaryKeys > 0) {
    blockers.push(`${todoDictionaryKeys} untranslated \`[TODO: ...]\` dictionary key(s) remain.`);
  }
  if (totalTodoEntries > 0) {
    blockers.push(`${totalTodoEntries} content entry file(s) still contain \`[TODO: ...]\`.`);
  }
  if (Object.values(appConfig.social ?? {}).some((u) => isPlaceholderSocialUrl(u))) {
    blockers.push('One or more social URLs still point at placeholder links.');
  }
  if (redirectErrors.length > 0) {
    blockers.push(...redirectErrors);
  }
  if (starterTopBanner.activeStarterBanners.length > 0) {
    blockers.push(
      `ui.topBanner is enabled with starter placeholder copy (${starterTopBanner.activeStarterBanners.join(', ')}).`
    );
  }
  if (!distBuilt) {
    blockers.push('Static `dist/` build has not been generated yet (`npm run build`).');
  }

  const formMode =
    apiReadiness.provider === 'web3forms' && web3FormsKey
      ? 'Web3Forms API (configured)'
      : contactApiUrl
        ? `${apiReadiness.provider || 'custom'} endpoint (${contactApiUrl})`
        : appConfig.site?.contactEmail
          ? `Mailto fallback (${appConfig.site.contactEmail})`
          : 'Unconfigured (no endpoint or contactEmail)';
  const newsletterMode =
    apiReadiness.provider === 'web3forms' && web3FormsKey
      ? 'Web3Forms API (configured)'
      : apiReadiness.newsletterEndpoint &&
          ( /^https?:\/\//i.test(apiReadiness.newsletterEndpoint) || apiReadiness.apiBaseUrl )
        ? `${apiReadiness.provider || 'custom'} (${/^https?:\/\//i.test(apiReadiness.newsletterEndpoint) ? apiReadiness.newsletterEndpoint : `${apiReadiness.apiBaseUrl}${apiReadiness.newsletterEndpoint}`})`
        : (apiReadiness.provider === 'formspree' || apiReadiness.provider === 'basin' || apiReadiness.provider === 'webhook') && apiReadiness.apiBaseUrl
          ? `${apiReadiness.provider} (${apiReadiness.apiBaseUrl})`
          : appConfig.site?.contactEmail
            ? `Mailto fallback (${appConfig.site.contactEmail})`
            : 'Unconfigured';
  const recommendedCsp = buildRecommendedCsp({ apiReadiness, analytics: appConfig.analytics });

  const generatedAt = options.generatedAt ?? new Date().toISOString();

  const summary = {
    siteName: appConfig.site?.name || '',
    shortName: appConfig.site?.shortName || '',
    author: appConfig.site?.author || '',
    siteUrl: siteUrl || '(not set)',
    stagingNoindex,
    robotsPolicy,
    locales,
    defaultLocale,
    soloMode: locales.length === 1,
    totalPublished,
    totalDrafts,
    noindexCount: noindexEntries.length,
    noindexEntries,
    routesSummary,
    formMode,
    newsletterMode,
    recommendedCsp,
    turnstileEnabled: Boolean(turnstileKey),
    analyticsProviders,
    cookiesEnabled: appConfig.cookies?.enabled !== false,
    requireConsent: appConfig.analytics?.requireConsent !== false,
    redirectsCount: redirects.length,
    deployFiles,
    distBuilt,
    todoDictionaryKeys,
    totalTodoEntries,
    blockers,
    handoffReady: blockers.length === 0,
  };

  const md = [
    `# Client Handoff Report — ${summary.siteName}`,
    '',
    `> Generated: ${generatedAt}`,
    '',
    '## 1. Site & Deployment Overview',
    '',
    '| Setting | Value |',
    '| :--- | :--- |',
    `| **Site Name** | ${summary.siteName} (\`${summary.shortName}\`) |`,
    `| **Production Origin (\`SITE_URL\`)** | \`${summary.siteUrl}\` |`,
    `| **Default Author** | ${summary.author} |`,
    `| **Search Indexing Mode** | ${stagingNoindex ? '**STAGING NOINDEX ACTIVE** (Blocked across all pages & robots.txt)' : 'Indexable (`index`, `robots.txt` allows crawling)'} |`,
    `| **Locales** | ${locales.map((l) => (l === defaultLocale ? `\`${l}\` (default, prefix-less)` : `\`${l}\` (/${l}/)`)).join(', ')} |`,
    `| **Theme & Brand** | preset=\`${appConfig.brand?.preset || 'custom'}\`, defaultTheme=\`${appConfig.brand?.defaultTheme || 'system'}\`, socialCardMode=\`${appConfig.brand?.socialCardMode || 'artwork'}\` |`,
    `| **Typography** | ${locales.map((l) => { const t = localeConfig.metadata?.[l]?.typography; return `\`${l}\`: ${t?.bodyPreset || 'system'}${t?.displayPreset && t.displayPreset !== t.bodyPreset ? ` / ${t.displayPreset}` : ''}${t?.ogFontPath ? ` (OG: \`${t.ogFontPath}\`)` : ''}`; }).join(', ')}${appConfig.brand?.ogFontPath ? ` · global OG=\`${appConfig.brand.ogFontPath}\`` : ''} |`,
    `| **Static Build (\`dist/\`)** | ${distBuilt ? 'Present' : 'Not built yet (`npm run build`)'} |`,
    '',
    '## 2. Content Collections & Indexable Routes',
    '',
    '| Collection | Status | Route Base | Groups | Published Entries | Draft Entries | `noindex` Entries |',
    '| :--- | :--- | :--- | :---: | :---: | :---: | :---: |',
    ...routesSummary.map(
      (r) =>
        `| \`${r.collection}\` | ${r.enabled ? 'Enabled' : 'Disabled'} | \`${r.base}\` | ${r.groupsCount} | ${r.published} | ${r.drafts} | ${r.noindexCount} |`
    ),
    '',
    `**Totals:** ${totalPublished} published entry locale(s), ${totalDrafts} draft(s), ${noindexEntries.length} \`noindex\` published entry locale(s).`,
    '',
  ];

  if (noindexEntries.length > 0) {
    md.push('### Pages Excluded from Search Engines (`noindex: true`)', '');
    for (const item of noindexEntries) {
      md.push(`- \`${item.collection}/${item.group}/${item.locale}\` (slug: \`${item.slug}\`) — ${item.title}`);
    }
    md.push('');
  }

  md.push(
    '## 3. Forms, Analytics & Privacy',
    '',
    `- **Contact Destination:** ${formMode}`,
    `- **Newsletter Destination:** ${newsletterMode}`,
    `- **Cloudflare Turnstile Spam Protection:** ${turnstileKey ? 'Enabled (`PUBLIC_TURNSTILE_SITE_KEY` configured)' : 'Disabled'}`,
    `- **Analytics Providers:** ${analyticsProviders.length > 0 ? analyticsProviders.join(', ') : 'None configured'}`,
    `- **Cookie Consent Banner:** ${summary.cookiesEnabled ? 'Enabled' : 'Disabled'} (requireConsent=\`${summary.requireConsent}\`)`,
    '',
    '## 4. Redirects, CMS & Hosting Artifacts',
    '',
    `- **URL Redirects:** ${redirects.length} rule(s) configured`,
    `- **Pages CMS Schema (\`.pages.yml\`):** ${fs.existsSync(path.join(resolvedRoot, '.pages.yml')) ? 'Present (`npm run content:sync` keeps collections in sync)' : 'Missing'}`,
    `- **Security Headers (\`public/_headers\`):** ${fs.existsSync(path.join(resolvedRoot, 'public', '_headers')) ? 'Present' : 'Missing'}`,
    `- **Suggested CSP for \`public/_headers\`:** \`${recommendedCsp}\``,
    `- **Generated Hosting Snippets (\`deploy/\`):** ${deployFiles.length > 0 ? deployFiles.map((f) => `\`deploy/${f}\``).join(', ') : 'None (run `npm run build` if URL redirects are configured)'}`,
    ...(deployReceivers.length > 0
      ? [`- **Deploy Receivers (\`docs/deploy/\`):** ${deployReceivers.map((f) => `\`docs/deploy/${f}\``).join(', ')}`]
      : []),
    '',
    '## 5. Pre-Handoff Readiness Checklist',
    ''
  );

  if (blockers.length === 0) {
    md.push('- All pre-handoff checks look clear. Run `npm run doctor:handoff && npm run preflight:full` (or `npm run preflight` without headless browser QA) for final verification.');
  } else {
    for (const blocker of blockers) {
      md.push(`- [ ] **Action needed:** ${blocker}`);
    }
    md.push('- After resolving the items above, run `npm run doctor:handoff && npm run preflight:full` to verify static checks, Playwright CLS/WCAG, and Lighthouse thresholds.');
  }

  md.push('');
  return {
    ok: blockers.length === 0,
    summary,
    markdown: md.join('\n'),
  };
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`Usage: npm run handoff:report [-- [options]]

Options:
  --out=<file>   Output Markdown path relative to project root (default: HANDOFF-REPORT.md)
  --stdout       Print Markdown report to stdout instead of writing a file
  --json         Print structured JSON report to stdout without writing a file
`);
    process.exit(0);
  }

  const wantsJson = args.includes('--json');
  const wantsStdout = args.includes('--stdout');
  const outArg = args.find((a) => a.startsWith('--out='))?.slice('--out='.length);
  const outRel = outArg ? outArg.trim() : 'HANDOFF-REPORT.md';

  const result = buildHandoffReport(defaultRootDir);

  if (wantsJson) {
    console.log(JSON.stringify(result, null, 2));
    process.exit(0);
  }

  if (wantsStdout) {
    console.log(result.markdown);
    process.exit(0);
  }

  const resolvedOut = path.resolve(defaultRootDir, outRel);
  if (!resolvedOut.startsWith(defaultRootDir + path.sep)) {
    console.error(`❌ Output path must stay inside project root: "${outRel}".`);
    process.exit(1);
  }

  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
  fs.writeFileSync(resolvedOut, result.markdown, 'utf-8');
  console.log(`✅ Handoff report written to ${path.relative(defaultRootDir, resolvedOut)}`);
  console.log(
    `   Published entries: ${result.summary.totalPublished} | Drafts: ${result.summary.totalDrafts} | Noindex: ${result.summary.noindexCount} | Blockers: ${result.summary.blockers.length}`
  );
}

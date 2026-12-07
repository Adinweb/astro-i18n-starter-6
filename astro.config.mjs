// @ts-check
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import mdx from '@astrojs/mdx';
import { codeInspectorPlugin } from 'code-inspector-plugin';

const require = createRequire(import.meta.url);

/**
 * The `components` directory of the installed `astro` package.
 *
 * `astro:transitions` is a *virtual* module, so the import it carries —
 * `astro/components/ClientRouter.astro` — is resolved with a virtual importer
 * that has no directory of its own. Vite then has to look up the `astro`
 * package to apply its `exports` map (`"./components/*"`) before it can reach
 * the file. When that package lookup comes up empty, the bare specifier
 * survives the SSR import analysis, the module runner hands the `.astro` file
 * to Node's native ESM loader, and the dev server dies with
 * `TypeError [ERR_UNKNOWN_FILE_EXTENSION]: Unknown file extension ".astro"`.
 *
 * Aliasing the prefix to the installed package turns the package lookup into a
 * plain file resolution, which cannot come up empty. The target is the very
 * path the `exports` map resolves to, so nothing else about the import
 * changes. `astro/package.json` is published by the package's `exports` map,
 * so resolving it is a supported lookup.
 */
const astroComponentsDir = path.join(
  path.dirname(require.resolve('astro/package.json')),
  'components',
);

const isBuild = process.env.npm_lifecycle_event === 'build' || process.argv.includes('build');
if (isBuild) {
  process.env.NODE_ENV = 'production';
}
const mode = isBuild ? 'production' : 'development';

import { readMergedConfig } from './scripts/lib/config.mjs';
import {
  injectFontPreloadsIntoDist,
  resolveLocaleFontPackages,
} from './scripts/lib/brand-fonts.mjs';
import {
  buildHtaccessRedirects,
  buildNetlifyRedirects,
  buildNginxRedirects,
  validateRedirects,
} from './scripts/lib/redirects.mjs';
import {
  buildHtaccessHeaders,
  buildNginxHeadersConf,
} from './scripts/lib/deploy-headers.mjs';
import { pruneUnusedAstroRawAssets } from './scripts/lib/dist-assets.mjs';
import { readLocaleConfig } from './scripts/lib/locales.mjs';
// Application-level values live in one merged config (`app.config.json` -> `client/config.json` -> `client/cms.json`).
// It is read here rather than imported via TS so the dev server, the fallback site
// origin, and the app all share the same port.
const rootDir = path.dirname(fileURLToPath(import.meta.url));
const appConfig = readMergedConfig(rootDir);
const themePresets = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src', 'libs', 'config', 'theme-presets.json'), 'utf-8')
);
const { host: serverHost, port: serverPort } = appConfig.server;
const fallbackSite = `http://localhost:${serverPort}`;

/**
 * @param {Record<string, { packages?: string[]; italicPackages?: string[]; opszPackages?: string[] }> | undefined} presetGroup
 */
function formatFontLoaderEntries(presetGroup) {
  return Object.entries(presetGroup ?? {})
    .map(([key, cfg]) => {
      const pkgs = [
        ...(Array.isArray(cfg?.packages) ? cfg.packages : []),
        ...(Array.isArray(cfg?.italicPackages) ? cfg.italicPackages : []),
        ...(Array.isArray(cfg?.opszPackages) ? cfg.opszPackages : []),
      ];
      if (pkgs.length === 0) return null;
      const uniquePkgs = [...new Set(pkgs)];
      const imports = uniquePkgs
        .map((/** @type {string} */ pkg) => `import(${JSON.stringify(pkg)})`)
        .join(', ');
      return `  ${JSON.stringify(key)}: () => Promise.all([${imports}]),`;
    })
    .filter(Boolean)
    .join('\n');
}

function brandFontsPlugin() {
  const virtualId = 'virtual:brand-fonts';
  const resolvedVirtualId = `\0${virtualId}`;
  const loadersId = 'virtual:brand-font-loaders';
  const resolvedLoadersId = `\0${loadersId}`;

  return {
    name: 'astro-brand-fonts',
    /** @param {string} id */
    resolveId(id) {
      if (id === virtualId) return resolvedVirtualId;
      if (id === loadersId) return resolvedLoadersId;
      return null;
    },
    /** @param {string} id */
    load(id) {
      if (id === resolvedVirtualId) {
        const devAllFonts = ['1', 'true', 'yes'].includes(
          String(process.env.DEV_ALL_FONTS ?? readEnvValue('DEV_ALL_FONTS') ?? '').toLowerCase()
        );
        const includeAll = !isBuild && devAllFonts;
        const localeConfig = readLocaleConfig(rootDir);
        const packages = resolveLocaleFontPackages(themePresets, localeConfig, includeAll);
        return packages.length > 0
          ? packages.map((pkg) => `import '${pkg}';`).join('\n')
          : '/* system font stack active; no external font packages required */';
      }
      if (id === resolvedLoadersId) {
        if (isBuild) {
          return 'export const typographyFontLoaders = {};';
        }
        return [
          'export const typographyFontLoaders = {',
          formatFontLoaderEntries(themePresets.typographyPresets),
          '};',
        ].join('\n');
      }
      return null;
    },
  };
}

function agencyRedirectsIntegration() {
  return {
    name: 'astro-agency-redirects',
    hooks: {
      /** @param {{ dir: URL }} ctx */
      'astro:build:done': ({ dir }) => {
        const rules = Array.isArray(appConfig.redirects) ? appConfig.redirects : [];
        const validationErrors = validateRedirects(rules);
        if (validationErrors.length > 0) {
          throw new Error(`Invalid redirects configuration:\n- ${validationErrors.join('\n- ')}`);
        }

        const outDir = fileURLToPath(dir);
        const distAiStudioDir = path.join(outDir, 'assets', 'aistudio');
        if (fs.existsSync(distAiStudioDir)) {
          fs.rmSync(distAiStudioDir, { recursive: true, force: true });
          const distAssetsDir = path.join(outDir, 'assets');
          if (fs.existsSync(distAssetsDir) && fs.readdirSync(distAssetsDir).length === 0) {
            fs.rmSync(distAssetsDir, { recursive: true, force: true });
          }
        }
        fs.rmSync(path.join(outDir, '__studio'), { recursive: true, force: true });
        injectFontPreloadsIntoDist(outDir, themePresets, readLocaleConfig(rootDir));
        pruneUnusedAstroRawAssets(outDir);

        const typesConfig = appConfig.content?.types ?? {};
        const rssDir = path.join(outDir, 'rss');
        const blogType = typesConfig.blog;
        const blogFeedEnabled =
          Boolean(blogType?.enabled ?? true) && Boolean(blogType?.feed ?? true);
        if (!blogFeedEnabled) {
          fs.rmSync(path.join(outDir, 'rss.xml'), { force: true });
          const { locales = [] } = readLocaleConfig(rootDir);
          for (const loc of locales) {
            fs.rmSync(path.join(rssDir, `${loc}.xml`), { force: true });
          }
        }

        for (const [key, cfg] of Object.entries(typesConfig)) {
          if (key === 'pages' || key === 'blog') continue;
          const base = cfg?.base || key;
          const enabled = Boolean(cfg?.enabled ?? false) && Boolean(cfg?.feed ?? false);
          if (!enabled) {
            fs.rmSync(path.join(rssDir, `${base}.xml`), { force: true });
            fs.rmSync(path.join(rssDir, base), { recursive: true, force: true });
          }
        }

        if (fs.existsSync(rssDir) && fs.readdirSync(rssDir).length === 0) {
          fs.rmSync(rssDir, { recursive: true, force: true });
        }

        const netlifyPath = path.join(outDir, '_redirects');
        const deployDir = path.join(rootDir, 'deploy');
        const nginxPath = path.join(deployDir, 'nginx-redirects.conf');
        const htaccessPath = path.join(deployDir, '.htaccess-redirects');
        const nginxHeadersPath = path.join(deployDir, 'nginx-headers.conf');
        const htaccessHeadersPath = path.join(deployDir, '.htaccess-headers');

        fs.mkdirSync(deployDir, { recursive: true });
        fs.writeFileSync(nginxHeadersPath, buildNginxHeadersConf(), 'utf-8');
        fs.writeFileSync(htaccessHeadersPath, buildHtaccessHeaders(), 'utf-8');

        if (rules.length === 0) {
          fs.rmSync(netlifyPath, { force: true });
          fs.rmSync(nginxPath, { force: true });
          fs.rmSync(htaccessPath, { force: true });
          return;
        }

        fs.writeFileSync(netlifyPath, buildNetlifyRedirects(rules), 'utf-8');
        fs.writeFileSync(nginxPath, buildNginxRedirects(rules), 'utf-8');
        fs.writeFileSync(htaccessPath, buildHtaccessRedirects(rules), 'utf-8');
      },
    },
  };
}

/**
 * Reads a variable from one `.env` file.
 *
 * A key may be defined more than once in one file. The last definition wins,
 * the way dotenv resolves it, so this reader never reports a value that Vite
 * would have overridden.
 *
 * @param {URL} fileUrl
 * @param {string} key
 * @returns {string | undefined}
 */
function readEnvFile(fileUrl, key) {
  let content;
  try {
    content = fs.readFileSync(fileUrl, 'utf-8');
  } catch {
    // The file does not exist; keep looking.
    return undefined;
  }

  let result;
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match || match[1] !== key) continue;

    const value = match[2].trim();
    const quote = value[0];
    if (value.length > 1 && (quote === '"' || quote === "'") && value.endsWith(quote)) {
      result = value.slice(1, -1);
      continue;
    }

    // An unquoted value ends at the first inline comment; a `#` that is part
    // of the value (a URL fragment) is kept.
    const comment = value.indexOf(' #');
    result = comment === -1 ? value : value.slice(0, comment).trim();
  }

  return result;
}

/**
 * Minimal `.env` reader. Astro injects the resolved `site` into
 * `import.meta.env.SITE`, so this is the only place that needs to read it.
 *
 * The file list and its precedence mirror Vite's, so a value that Vite would
 * see is seen here too: `.env` is overridden by `.env.local`, which is
 * overridden by `.env.<mode>`, which is overridden by `.env.<mode>.local`.
 * The shell environment always wins over every file.
 *
 * @param {string} key
 * @returns {string | undefined}
 */
function readEnvValue(key) {
  let value;
  for (const file of ['.env', '.env.local', `.env.${mode}`, `.env.${mode}.local`]) {
    const found = readEnvFile(new URL(file, import.meta.url), key);
    // A later file overrides an earlier one, so the highest priority file
    // that defines the key is the one that wins.
    if (found !== undefined) value = found;
  }
  return value;
}

const siteUrl = process.env.SITE_URL ?? readEnvValue('SITE_URL') ?? process.env.APP_URL;

/**
 * A build that will be **deployed** must know its public origin: the
 * canonical links, the sitemap and the feed are absolute. A local build is a
 * preview, where the origin is known, so it only warns. `CI` is the signal
 * (Astro sets `NODE_ENV=production` for every build, local ones included, so
 * it cannot tell the two apart), and `ASTRO_REQUIRE_SITE_URL` forces the
 * strict behaviour anywhere.
 */
const isDeployment =
  ['1', 'true', 'yes'].includes(String(process.env.CI ?? '').toLowerCase()) ||
  ['1', 'true', 'yes'].includes(String(process.env.ASTRO_REQUIRE_SITE_URL ?? '').toLowerCase());

if (isBuild && !siteUrl && isDeployment) {
  throw new Error(
    'SITE_URL is required for a deployment build. Add it to .env or set it in the environment ' +
      '(for example: SITE_URL=https://your-domain.com), then run the build again.'
  );
}

const site = siteUrl ?? fallbackSite;

if (isBuild && !siteUrl) {
  console.warn(
    `[astro] SITE_URL is not set — building with ${site}. ` +
      'Set SITE_URL in .env before deploying.'
  );
}

try {
  new URL(site);
} catch {
  throw new Error(`SITE_URL is not a valid absolute URL: "${site}"`);
}

const stagingNoindexEnv = process.env.STAGING_NOINDEX ?? readEnvValue('STAGING_NOINDEX');
if (process.env.STAGING_NOINDEX === undefined && stagingNoindexEnv !== undefined) {
  process.env.STAGING_NOINDEX = stagingNoindexEnv;
}

const disableHmr = ['1', 'true', 'yes'].includes(
  String(process.env.DISABLE_HMR ?? '').toLowerCase()
);

const disableStudio = ['1', 'true', 'yes'].includes(
  String(process.env.ASTRO_STUDIO_DISABLE ?? '').toLowerCase()
);

function studioDevPlugin() {
  return {
    name: 'astro-dev-studio',
    /** @param {import('vite').ViteDevServer} server */
    configureServer(server) {
      if (isBuild || disableStudio) return;
      const studioApiUrl = pathToFileURL(
        path.join(rootDir, 'scripts', 'lib', 'studio-api.mjs')
      ).href;
      /** @type {Promise<(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void>> | null} */
      let handlerPromise = null;
      const getHandler = () => {
        if (!handlerPromise) {
          handlerPromise = import(/* @vite-ignore */ studioApiUrl).then(({ createStudioHandler }) =>
            createStudioHandler({ rootDir })
          );
        }
        return handlerPromise;
      };
      server.middlewares.use('/__studio', (req, res, next) => {
        getHandler()
          .then((handler) => handler(req, res))
          .catch(next);
      });
    },
  };
}

// https://astro.build/config
export default defineConfig({
  site,
  // Canonical trailing slashes are enforced on all generated URLs by `localizeHref`
  // (`src/i18n/paths.ts`). Keeping `trailingSlash: 'ignore'` (per PRD §4) ensures
  // slash-less URLs (e.g. `/unknown`, `/fa/unknown`, `/404`) render the custom
  // `src/pages/404.astro` page instead of Astro's built-in trailing-slash 404 screen.
  trailingSlash: 'ignore',
  devToolbar: {
    enabled: !disableHmr,
  },
  build: {
    format: 'directory',
  },
  compressHTML: true,
  prefetch: false,
  integrations: [mdx(), agencyRedirectsIntegration()],
  vite: {
    plugins: [
      brandFontsPlugin(),
      tailwindcss(),
      ...(!isBuild ? [codeInspectorPlugin({ bundler: 'vite' })] : []),
      ...(!isBuild && !disableStudio ? [studioDevPlugin()] : []),
    ],
    resolve: {
      alias: {
        'astro/components': astroComponentsDir,
      },
    },
    server: {
      allowedHosts: true,
      hmr: disableHmr ? false : undefined,
    },
  },
  server: {
    host: serverHost,
    port: serverPort,
  },
});

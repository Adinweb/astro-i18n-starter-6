#!/usr/bin/env node
/**
 * Seeds or cleans the optional `starter-kit/` demo package into `src/content/` and `client/`.
 *
 * Usage:
 *   npm run starter:seed -- [--all|--pages|--blog|--projects|--assets|--nav|--messages] [--blueprint=corporate|agency|portfolio|medical] [--clean] [--force] [--yes]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyBlueprintToConfig, VALID_BLUEPRINTS } from './lib/blueprints.mjs';
import {
  deepMergeConfig,
  readClientConfig,
  readCoreAndClientConfig,
  readCoreConfig,
  writeClientConfig,
} from './lib/config.mjs';
import { MINIMAL_CLIENT_NAV, resetClientHookFiles } from './lib/client-templates.mjs';
import { compileMessages } from './lib/compile-messages.mjs';
import { syncCollections } from './content-sync.mjs';
import {
  readClientLocales,
  readClientMessages,
  readJsonIfExists,
  stripSchema,
  writeClientMessages,
} from './lib/merge-messages.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const starterDir = path.join(rootDir, 'starter-kit');

const rawArgs = process.argv.slice(2);
const args = new Set(rawArgs);
const blueprintArg = rawArgs.find((arg) => arg.startsWith('--blueprint='));
const blueprintKey = blueprintArg ? blueprintArg.slice('--blueprint='.length).trim() : null;
const isClean = args.has('--clean');
const force = args.has('--force') || args.has('--yes');
const keepAssets = args.has('--keep-assets');
const dryRun = args.has('--dry-run');

const selectiveFlags = [
  '--pages',
  '--blog',
  '--projects',
  '--assets',
  '--nav',
  '--messages',
  '--config',
  '--hooks',
];
const hasSelective = selectiveFlags.some((flag) => args.has(flag));
const seedAll = args.has('--all') || !hasSelective;

const wantPages = seedAll || args.has('--pages');
const wantBlog = seedAll || args.has('--blog');
const wantProjects = seedAll || args.has('--projects');
const wantAssets = seedAll || args.has('--assets');
const wantNav = seedAll || args.has('--nav');
const wantMessages = seedAll || args.has('--messages');
const wantConfig = seedAll || args.has('--config');
const wantHooks = seedAll || args.has('--hooks');

function listDirNames(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  return fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

const IMAGE_FILE_RE = /\.(?:png|jpe?g|webp|avif|gif|svg)$/i;

function copyGroupDirs(srcDir, dstDir, label, { skipImages = false } = {}) {
  let count = 0;
  fs.mkdirSync(dstDir, { recursive: true });
  for (const name of listDirNames(srcDir)) {
    const src = path.join(srcDir, name);
    const dst = path.join(dstDir, name);
    if (fs.existsSync(dst) && !force) {
      console.log(`⏭️  Skipped existing ${label}/${name} (pass --force to overwrite)`);
      continue;
    }
    fs.cpSync(src, dst, {
      recursive: true,
      force: true,
      ...(skipImages
        ? { filter: (entryPath) => !IMAGE_FILE_RE.test(entryPath) }
        : {}),
    });
    count += 1;
  }
  return count;
}

function removeGroupDirs(starterSubdir, targetSubdir, { dryRunMode = false } = {}) {
  let count = 0;
  for (const name of listDirNames(starterSubdir)) {
    const target = path.join(targetSubdir, name);
    if (fs.existsSync(target)) {
      if (dryRunMode) {
        console.log(`🧪 [dry-run] Would remove starter content directory: ${path.relative(rootDir, target).replace(/\\/g, '/')}`);
      } else {
        fs.rmSync(target, { recursive: true, force: true });
      }
      count += 1;
    }
  }
  return count;
}

function listFilesRecursive(dirPath, baseDir = dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full, baseDir));
    } else if (entry.isFile()) {
      results.push(path.relative(baseDir, full));
    }
  }
  return results;
}

function pruneEmptyDirs(dirPath) {
  if (!fs.existsSync(dirPath)) return;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      pruneEmptyDirs(path.join(dirPath, entry.name));
    }
  }
  if (fs.readdirSync(dirPath).length === 0) {
    fs.rmdirSync(dirPath);
  }
}

function removeStarterAssetFiles(starterSubdir, targetSubdir, { dryRunMode = false } = {}) {
  let removed = 0;
  let preserved = 0;
  const starterRelFiles = listFilesRecursive(starterSubdir);
  const starterFileSet = new Set(starterRelFiles);

  for (const rel of starterRelFiles) {
    const targetFile = path.join(targetSubdir, rel);
    if (fs.existsSync(targetFile) && fs.statSync(targetFile).isFile()) {
      if (dryRunMode) {
        console.log(`🧪 [dry-run] Would remove starter asset: ${path.relative(rootDir, targetFile).replace(/\\/g, '/')}`);
      } else {
        fs.unlinkSync(targetFile);
      }
      removed += 1;
    }
  }

  for (const rel of listFilesRecursive(targetSubdir)) {
    if (!starterFileSet.has(rel)) {
      preserved += 1;
    }
  }

  if (!dryRunMode && fs.existsSync(targetSubdir)) {
    pruneEmptyDirs(targetSubdir);
  }

  return { removed, preserved };
}

function seedStarterMessages(locales) {
  const starterMessagesDir = path.join(starterDir, 'messages');
  const enStarter = stripSchema(readJsonIfExists(path.join(starterMessagesDir, 'en.json')));

  for (const locale of locales) {
    const locFile = path.join(starterMessagesDir, `${locale}.json`);
    const locStarter = fs.existsSync(locFile)
      ? stripSchema(readJsonIfExists(locFile))
      : Object.fromEntries(
          Object.entries(enStarter).map(([k, v]) => [k, typeof v === 'string' ? `[TODO: ${locale}] ${v}` : v])
        );

    const currentClient = stripSchema(readClientMessages(locale, rootDir));
    const merged = { ...locStarter, ...currentClient };
    if (force) {
      Object.assign(merged, locStarter);
    }
    writeClientMessages(locale, merged, rootDir);
  }
}

function cleanStarterMessages(locales) {
  const enStarter = stripSchema(readJsonIfExists(path.join(starterDir, 'messages', 'en.json')));
  const demoKeys = new Set(Object.keys(enStarter));

  for (const locale of locales) {
    const currentClient = stripSchema(readClientMessages(locale, rootDir));
    let changed = false;
    for (const key of Object.keys(currentClient)) {
      if (demoKeys.has(key)) {
        delete currentClient[key];
        changed = true;
      }
    }
    if (changed) {
      writeClientMessages(locale, currentClient, rootDir);
    }
  }
}

if (!fs.existsSync(starterDir)) {
  console.error('❌ Missing starter-kit/ directory.');
  process.exit(1);
}

const { locales = ['en', 'fa'] } = readClientLocales(rootDir);

if (isClean) {
  const removedPages = wantPages
    ? removeGroupDirs(path.join(starterDir, 'content', 'pages'), path.join(rootDir, 'src', 'content', 'pages'), { dryRunMode: dryRun })
    : 0;
  const removedBlog = wantBlog
    ? removeGroupDirs(path.join(starterDir, 'content', 'blog'), path.join(rootDir, 'src', 'content', 'blog'), { dryRunMode: dryRun })
    : 0;
  const removedProjects = wantProjects
    ? removeGroupDirs(path.join(starterDir, 'content', 'projects'), path.join(rootDir, 'src', 'content', 'projects'), { dryRunMode: dryRun })
    : 0;

  let removedAssets = 0;
  let preservedAssets = 0;
  if (!keepAssets) {
    const assetPairs = [];
    if (wantPages || wantAssets) {
      assetPairs.push([
        path.join(starterDir, 'assets', 'content', 'pages'),
        path.join(rootDir, 'src', 'assets', 'content', 'pages'),
      ]);
    }
    if (wantBlog || wantAssets) {
      assetPairs.push([
        path.join(starterDir, 'assets', 'content', 'blog'),
        path.join(rootDir, 'src', 'assets', 'content', 'blog'),
      ]);
    }
    if (wantProjects || wantAssets) {
      assetPairs.push([
        path.join(starterDir, 'assets', 'content', 'projects'),
        path.join(rootDir, 'src', 'assets', 'content', 'projects'),
      ]);
    }
    if (wantAssets) {
      assetPairs.push([
        path.join(starterDir, 'assets', 'germancert'),
        path.join(rootDir, 'src', 'assets', 'germancert'),
      ]);
    }
    for (const [starterSubdir, targetSubdir] of assetPairs) {
      const statsResult = removeStarterAssetFiles(starterSubdir, targetSubdir, { dryRunMode: dryRun });
      removedAssets += statsResult.removed;
      preservedAssets += statsResult.preserved;
    }
  } else if (wantAssets) {
    console.log('ℹ️ Kept existing src/assets/ files (--keep-assets).');
  }

  if (wantNav) {
    if (dryRun) {
      console.log('🧪 [dry-run] Would reset client/navigation.ts to minimal navigation.');
    } else {
      fs.writeFileSync(path.join(rootDir, 'client', 'navigation.ts'), MINIMAL_CLIENT_NAV, 'utf-8');
    }
  }
  if (wantHooks) {
    if (dryRun) {
      console.log('🧪 [dry-run] Would reset client/LayoutHooks.astro and client/CollectionHooks.astro.');
    } else {
      resetClientHookFiles(rootDir);
    }
  }
  if (wantConfig) {
    const clientCfg = readClientConfig(rootDir);
    if (clientCfg?.ui && 'topBanner' in clientCfg.ui) {
      if (dryRun) {
        console.log('🧪 [dry-run] Would remove ui.topBanner from client/config.json.');
      } else {
        delete clientCfg.ui.topBanner;
        if (Object.keys(clientCfg.ui).length === 0) {
          delete clientCfg.ui;
        }
        writeClientConfig(deepMergeConfig(readCoreConfig(rootDir), clientCfg), {
          rootDir,
          sparse: true,
        });
      }
    }
  }
  if (wantMessages) {
    if (dryRun) {
      console.log(`🧪 [dry-run] Would remove starter message keys across locales (${locales.join(', ')}).`);
    } else {
      cleanStarterMessages(locales);
    }
  }

  if (!dryRun) {
    compileMessages(rootDir);
  }
  console.log(
    `${dryRun ? '🧪 [dry-run] Would clean' : '🧹 Cleaned'} starter-kit demo items (pages: ${removedPages}, blog: ${removedBlog}, projects: ${removedProjects}, starter assets removed: ${removedAssets}, custom assets preserved: ${preservedAssets}).`
  );
  process.exit(0);
}

const stats = {
  pages: wantPages
    ? copyGroupDirs(path.join(starterDir, 'content', 'pages'), path.join(rootDir, 'src', 'content', 'pages'), 'pages', { skipImages: true })
    : 0,
  blog: wantBlog
    ? copyGroupDirs(path.join(starterDir, 'content', 'blog'), path.join(rootDir, 'src', 'content', 'blog'), 'blog', { skipImages: true })
    : 0,
  projects: wantProjects
    ? copyGroupDirs(path.join(starterDir, 'content', 'projects'), path.join(rootDir, 'src', 'content', 'projects'), 'projects', { skipImages: true })
    : 0,
};

if (wantPages || wantAssets) {
  copyGroupDirs(path.join(starterDir, 'assets', 'content', 'pages'), path.join(rootDir, 'src', 'assets', 'content', 'pages'), 'assets/pages');
}
if (wantBlog || wantAssets) {
  copyGroupDirs(path.join(starterDir, 'assets', 'content', 'blog'), path.join(rootDir, 'src', 'assets', 'content', 'blog'), 'assets/blog');
}
if (wantProjects || wantAssets) {
  copyGroupDirs(path.join(starterDir, 'assets', 'content', 'projects'), path.join(rootDir, 'src', 'assets', 'content', 'projects'), 'assets/projects');
}

if (wantAssets && fs.existsSync(path.join(starterDir, 'assets', 'germancert'))) {
  fs.cpSync(path.join(starterDir, 'assets', 'germancert'), path.join(rootDir, 'src', 'assets', 'germancert'), {
    recursive: true,
    force: true,
  });
}

if (wantMessages) {
  seedStarterMessages(locales);
}

if (wantNav) {
  fs.copyFileSync(path.join(starterDir, 'navigation.ts'), path.join(rootDir, 'client', 'navigation.ts'));
}

const starterConfigPath = path.join(starterDir, 'config.json');
if (wantConfig && fs.existsSync(starterConfigPath)) {
  const starterCfg = JSON.parse(fs.readFileSync(starterConfigPath, 'utf-8'));
  const currentClient = readClientConfig(rootDir);
  const nextClient = force
    ? deepMergeConfig(currentClient, starterCfg)
    : deepMergeConfig(starterCfg, currentClient);
  writeClientConfig(deepMergeConfig(readCoreConfig(rootDir), nextClient), {
    rootDir,
    sparse: true,
  });
}

if (blueprintKey) {
  if (!VALID_BLUEPRINTS.includes(blueprintKey)) {
    console.error(
      `❌ Invalid --blueprint "${blueprintKey}". Valid: ${VALID_BLUEPRINTS.join(', ')}.`
    );
    process.exit(1);
  }
  const presetsPath = path.join(rootDir, 'src', 'libs', 'config', 'theme-presets.json');
  const rootPresets = JSON.parse(fs.readFileSync(presetsPath, 'utf-8'));
  const merged = readCoreAndClientConfig(rootDir);
  applyBlueprintToConfig(merged, blueprintKey, { rootPresets });
  writeClientConfig(merged, { rootDir, sparse: true });
  syncCollections(rootDir);
  console.log(`✅ Applied blueprint "${blueprintKey}" to client/config.json and synced collections.`);
}

compileMessages(rootDir);
console.log(
  `✅ Seeded starter-kit (pages: ${stats.pages}, blog: ${stats.blog}, projects: ${stats.projects}).`
);

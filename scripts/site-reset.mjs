#!/usr/bin/env node
/**
 * Cleanly resets client-level configuration overrides (`client/config.json`,
 * `client/cms.json`, `deploy/`, and `public/brand/`) back to `{}` so an agency
 * can start a fresh client project without touching core `app.config.json` or `src/`.
 *
 * Usage:
 *   npm run site:reset -- --yes [--backup] [--clean-starter]
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { syncCollections } from './content-sync.mjs';
import { compileMessages } from './lib/compile-messages.mjs';
import {
  resetClientExtensionFiles,
  resetClientHookFiles,
  resetClientNavigationFile,
} from './lib/client-templates.mjs';
import {
  clientConfigPathFor,
  cmsConfigPathFor,
  coreConfigPathFor,
} from './lib/config.mjs';
import { readLocaleConfig } from './lib/locales.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: npm run site:reset -- --yes [options]

Options:
  --yes / -y          Confirm resetting client/config.json, client/cms.json, deploy/, and public/brand/
  --dry-run           Preview everything that would be reset or deleted without modifying files
  --backup[=<dir>]    Save a timestamped backup under .backup/site-reset-<timestamp>/ (or custom relative dir) before resetting
  --clean-starter     Also run "npm run starter:seed -- --clean --yes" to strip demo pages/posts/projects and reset client/navigation.ts
  --clean-nav         Also reset client/navigation.ts back to the minimal Home navigation
  --keep-nav          Keep existing client/navigation.ts even when --clean-starter is passed
  --keep-assets       Keep existing src/assets/brand/, public/brand/, and starter-kit asset files intact
  --keep-client-code  Keep client/styles.css, hooks, content.ts, icons.ts, ClientIcons.astro, blocks/index.ts, and templates/index.ts
  --clean-uploads     Also clear src/assets/uploads/ and public/uploads/
  --clean-messages    Also reset client/messages/<locale>.json dictionaries back to {}
  --clean-aistudio    Also remove dev-only public/assets/aistudio/ reference folder
`);
  process.exit(0);
}

const dryRun = args.includes('--dry-run');
let confirmed = args.includes('--yes') || args.includes('-y') || args.includes('--force') || dryRun;
const cleanStarter = args.includes('--clean-starter');
const cleanNav = args.includes('--clean-nav');
const keepNav = args.includes('--keep-nav');
const keepAssets = args.includes('--keep-assets');
const shouldCleanNav = cleanNav || (cleanStarter && !keepNav);
const keepClientCode = args.includes('--keep-client-code');
const cleanUploads = args.includes('--clean-uploads');
const cleanMessages = args.includes('--clean-messages');
const cleanAiStudio = args.includes('--clean-aistudio');
const backupEqArg = args.find((arg) => arg.startsWith('--backup='));
const wantsBackup = args.includes('--backup') || Boolean(backupEqArg);

if (!confirmed && process.stdin.isTTY) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  confirmed = await new Promise((resolve) => {
    rl.question(
      '⚠️  Reset client/config.json, client/cms.json, deploy/, and public/brand/ back to clean defaults? (y/N): ',
      (answer) => {
        rl.close();
        resolve(/^y(es)?$/i.test(answer.trim()));
      }
    );
  });
}

if (!confirmed) {
  console.error('❌ Reset cancelled. Pass `-- --yes` to run non-interactively.');
  process.exit(1);
}

if (wantsBackup && !dryRun) {
  const isoStamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').replace('Z', '');
  const customRel = backupEqArg ? backupEqArg.slice('--backup='.length).trim() : '';
  const baseRel = customRel || path.join('.backup', `site-reset-${isoStamp}`);
  const resolvedRoot = path.resolve(rootDir);
  let targetBackupDir = path.resolve(resolvedRoot, baseRel);
  if (!targetBackupDir.startsWith(resolvedRoot + path.sep)) {
    console.error(`❌ Refusing backup path "${baseRel}" outside the workspace root.`);
    process.exit(1);
  }
  if (!customRel) {
    let suffix = 1;
    while (fs.existsSync(targetBackupDir)) {
      targetBackupDir = path.resolve(resolvedRoot, `${baseRel}-${suffix++}`);
    }
  }
  fs.mkdirSync(targetBackupDir, { recursive: true });

  const backupTargets = [
    'client',
    path.join('src', 'assets', 'brand'),
    path.join('public', 'brand'),
    'deploy',
    '.pages.yml',
    ...[
      path.join('src', 'assets', 'og-default.png'),
      path.join('public', 'favicon.ico'),
      path.join('public', 'favicon.svg'),
      path.join('public', 'apple-touch-icon.png'),
      path.join('public', 'icon-192.png'),
      path.join('public', 'icon-512.png'),
      path.join('public', 'og-default.png'),
    ].filter((rel) => fs.existsSync(path.join(resolvedRoot, rel))),
    ...(cleanUploads ? [path.join('src', 'assets', 'uploads'), path.join('public', 'uploads')] : []),
    ...(cleanStarter ? [path.join('src', 'content')] : []),
  ];

  const backedUp = [];
  for (const relTarget of backupTargets) {
    const srcPath = path.join(resolvedRoot, relTarget);
    if (!fs.existsSync(srcPath)) continue;
    const destPath = path.join(targetBackupDir, relTarget);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.cpSync(srcPath, destPath, { recursive: true, force: true });
    backedUp.push(relTarget.replace(/\\/g, '/'));
  }

  fs.writeFileSync(
    path.join(targetBackupDir, 'backup-manifest.json'),
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        options: {
          cleanStarter,
          cleanNav: shouldCleanNav,
          keepNav,
          keepAssets,
          keepClientCode,
          cleanUploads,
          cleanMessages,
          cleanAiStudio,
        },
        backedUp,
      },
      null,
      2
    ) + '\n',
    'utf-8'
  );

  const relDisplay = path.relative(resolvedRoot, targetBackupDir).replace(/\\/g, '/');
  console.log(`✅ Saved pre-reset backup to ${relDisplay}/ (${backedUp.length} item(s)).`);
} else if (wantsBackup && dryRun) {
  console.log('🧪 [dry-run] Would create pre-reset backup before applying changes.');
}

if (!dryRun) {
  for (const cfgPath of [clientConfigPathFor(rootDir), cmsConfigPathFor(rootDir)]) {
    fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
    fs.writeFileSync(cfgPath, '{}\n', 'utf-8');
  }

  const dirsToRemove = keepAssets
    ? ['deploy']
    : ['deploy', path.join('src', 'assets', 'brand'), path.join('public', 'brand')];
  for (const relDir of dirsToRemove) {
    fs.rmSync(path.join(rootDir, relDir), { recursive: true, force: true });
  }

  if (cleanUploads) {
    for (const relDir of [path.join('src', 'assets', 'uploads'), path.join('public', 'uploads')]) {
      fs.rmSync(path.join(rootDir, relDir), { recursive: true, force: true });
    }
  }

  if (!keepClientCode) {
    resetClientHookFiles(rootDir);
    resetClientExtensionFiles(rootDir);
  }
  if (shouldCleanNav) {
    resetClientNavigationFile(rootDir);
  }

  if (cleanMessages) {
    const clientMessagesDir = path.join(rootDir, 'client', 'messages');
    let activeLocales = [];
    try {
      activeLocales = readLocaleConfig(rootDir).locales;
    } catch {
      activeLocales = [];
    }
    const msgFiles = new Set(activeLocales.map((loc) => `${loc}.json`));
    if (fs.existsSync(clientMessagesDir)) {
      for (const file of fs.readdirSync(clientMessagesDir)) {
        if (file.endsWith('.json')) msgFiles.add(file);
      }
    }
    fs.mkdirSync(clientMessagesDir, { recursive: true });
    for (const file of msgFiles) {
      fs.writeFileSync(path.join(clientMessagesDir, file), '{}\n', 'utf-8');
    }
    compileMessages(rootDir);
  }

  if (cleanAiStudio) {
    fs.rmSync(path.join(rootDir, 'public', 'assets', 'aistudio'), { recursive: true, force: true });
  }
}

if (cleanStarter) {
  const seedArgs = [path.join(rootDir, 'scripts', 'seed-starter.mjs'), '--clean', '--yes'];
  if (dryRun) seedArgs.push('--dry-run');
  if (keepAssets) seedArgs.push('--keep-assets');
  if (keepClientCode || keepNav) {
    seedArgs.push('--pages', '--blog', '--projects', '--assets', '--messages', '--config');
    if (!keepNav) seedArgs.push('--nav');
    if (!keepClientCode) seedArgs.push('--hooks');
  }
  execFileSync(process.execPath, seedArgs, {
    cwd: rootDir,
    stdio: 'inherit',
  });
}

if (!dryRun && fs.existsSync(coreConfigPathFor(rootDir)) && fs.existsSync(path.join(rootDir, '.pages.yml'))) {
  syncCollections(rootDir, { check: false });
}

const prefix = dryRun ? '🧪 [dry-run] Would reset' : '✅ Reset';
console.log(`${prefix} client/config.json and client/cms.json to \`{}\`.`);
if (!keepClientCode) {
  console.log(`${dryRun ? '🧪 [dry-run] Would restore' : '✅ Restored'} clean client/styles.css, LayoutHooks.astro, and CollectionHooks.astro templates.`);
  console.log(`${dryRun ? '🧪 [dry-run] Would restore' : '✅ Restored'} clean client/content.ts, icons.ts, ClientIcons.astro, blocks/index.ts, and templates/index.ts.`);
} else {
  console.log('ℹ️ Kept existing client/styles.css, hooks, and extension modules (--keep-client-code).');
}
if (shouldCleanNav) {
  console.log(`${dryRun ? '🧪 [dry-run] Would restore' : '✅ Restored'} minimal client/navigation.ts.`);
} else if (cleanStarter && keepNav) {
  console.log('ℹ️ Kept existing client/navigation.ts (--keep-nav).');
}
if (cleanMessages) {
  console.log(`${prefix} client/messages/*.json overrides to \`{}\` and recompile messages.`);
}
if (cleanUploads) {
  console.log(`${dryRun ? '🧪 [dry-run] Would clean' : '✅ Cleaned'} src/assets/uploads/ and public/uploads/.`);
}
if (keepAssets) {
  console.log('ℹ️ Kept existing src/assets/brand/, public/brand/, and starter asset files (--keep-assets).');
  console.log(`${dryRun ? '🧪 [dry-run] Would clean' : '✅ Cleaned'} generated deploy/ artifacts.`);
} else {
  console.log(`${dryRun ? '🧪 [dry-run] Would clean' : '✅ Cleaned'} generated deploy/, src/assets/brand/, and public/brand/ artifacts.`);
}
if (cleanAiStudio) {
  console.log(`${dryRun ? '🧪 [dry-run] Would remove' : '✅ Removed'} dev-only public/assets/aistudio/ reference folder.`);
}
if (!dryRun) {
  console.log('   Next: run `npm run client:bootstrap` or `npm run site:init` to configure a new client.');
}

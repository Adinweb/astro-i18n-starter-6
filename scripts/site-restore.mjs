#!/usr/bin/env node
/**
 * Restores a pre-reset snapshot created by `npm run site:reset -- --backup --yes`.
 *
 * Usage:
 *   npm run site:restore -- --list
 *   npm run site:restore -- --latest --yes [--dry-run]
 *   npm run site:restore -- --from=.backup/site-reset-2026-01-01_12-00-00-000 --yes
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { compileMessages } from './lib/compile-messages.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: npm run site:restore -- [options]

Options:
  --list          List available backup snapshots under .backup/
  --latest        Select the most recent snapshot under .backup/site-reset-*
  --from=<path>   Restore from a specific relative backup directory
  --dry-run       Preview items that would be restored without writing files
  --yes / -y      Confirm overwriting current files non-interactively
`);
  process.exit(0);
}

const backupRoot = path.join(rootDir, '.backup');
const listOnly = args.includes('--list');
const dryRun = args.includes('--dry-run');
const useLatest = args.includes('--latest');
const fromArg = args.find((arg) => arg.startsWith('--from='))?.slice('--from='.length).trim();
let confirmed = args.includes('--yes') || args.includes('-y') || args.includes('--force');

function listSnapshots() {
  if (!fs.existsSync(backupRoot)) return [];
  return fs
    .readdirSync(backupRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const fullPath = path.join(backupRoot, entry.name);
      const manifestPath = path.join(fullPath, 'backup-manifest.json');
      let manifest = null;
      if (fs.existsSync(manifestPath)) {
        try {
          manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        } catch {
          manifest = null;
        }
      }
      const stat = fs.statSync(fullPath);
      return {
        name: entry.name,
        relPath: path.join('.backup', entry.name).replace(/\\/g, '/'),
        fullPath,
        createdAt: manifest?.createdAt ?? stat.mtime.toISOString(),
        backedUp: Array.isArray(manifest?.backedUp) ? manifest.backedUp : null,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.name.localeCompare(a.name));
}

if (listOnly) {
  const snapshots = listSnapshots();
  if (snapshots.length === 0) {
    console.log('ℹ️  No backup snapshots found under .backup/.');
    process.exit(0);
  }
  console.log('📦 Available site-reset snapshots:');
  for (const snap of snapshots) {
    const items = snap.backedUp ? ` (${snap.backedUp.join(', ')})` : '';
    console.log(`  - ${snap.relPath} · ${snap.createdAt}${items}`);
  }
  process.exit(0);
}

const resolvedRoot = path.resolve(rootDir);
let targetDir = '';

if (fromArg) {
  const candidate = path.resolve(resolvedRoot, fromArg);
  if (!candidate.startsWith(resolvedRoot + path.sep)) {
    console.error(`❌ Refusing backup path "${fromArg}" outside workspace root.`);
    process.exit(1);
  }
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isDirectory()) {
    console.error(`❌ Backup directory "${fromArg}" does not exist.`);
    process.exit(1);
  }
  targetDir = candidate;
} else if (useLatest || process.stdin.isTTY) {
  const snapshots = listSnapshots();
  if (snapshots.length === 0) {
    console.error('❌ No backup snapshots found under .backup/. Run `npm run site:reset -- --backup --yes` first.');
    process.exit(1);
  }
  targetDir = snapshots[0].fullPath;
} else {
  console.error('❌ Specify `--latest` or `--from=<relative-backup-dir>` when running non-interactively.');
  process.exit(1);
}

const relDisplay = path.relative(resolvedRoot, targetDir).replace(/\\/g, '/');
const manifestPath = path.join(targetDir, 'backup-manifest.json');
let manifestItems = null;
if (fs.existsSync(manifestPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    if (Array.isArray(parsed.backedUp)) {
      manifestItems = parsed.backedUp.filter((item) => typeof item === 'string' && item.trim() !== '');
    }
  } catch {
    manifestItems = null;
  }
}

const itemsToRestore = manifestItems ??
  fs
    .readdirSync(targetDir, { withFileTypes: true })
    .filter((entry) => entry.name !== 'backup-manifest.json')
    .map((entry) => entry.name);

if (itemsToRestore.length === 0) {
  console.error(`❌ Backup snapshot "${relDisplay}" contains no restorable items.`);
  process.exit(1);
}

if (dryRun) {
  console.log(`🔍 [dry-run] Would restore ${itemsToRestore.length} item(s) from ${relDisplay}/:`);
  for (const item of itemsToRestore) {
    console.log(`  - ${item}`);
  }
  process.exit(0);
}

if (!confirmed && process.stdin.isTTY) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  confirmed = await new Promise((resolve) => {
    rl.question(
      `⚠️  Restore ${itemsToRestore.length} item(s) from ${relDisplay}/ and overwrite matching files? (y/N): `,
      (answer) => {
        rl.close();
        resolve(/^y(es)?$/i.test(answer.trim()));
      }
    );
  });
}

if (!confirmed) {
  console.error('❌ Restore cancelled. Pass `-- --yes` to run non-interactively.');
  process.exit(1);
}

const restored = [];
for (const relTarget of itemsToRestore) {
  const srcPath = path.resolve(targetDir, relTarget);
  const destPath = path.resolve(resolvedRoot, relTarget);
  if (
    !srcPath.startsWith(targetDir + path.sep) ||
    !destPath.startsWith(resolvedRoot + path.sep) ||
    !fs.existsSync(srcPath)
  ) {
    continue;
  }
  const stat = fs.statSync(srcPath);
  if (stat.isDirectory()) {
    fs.rmSync(destPath, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.cpSync(srcPath, destPath, { recursive: true, force: true });
  } else {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.copyFileSync(srcPath, destPath);
  }
  restored.push(relTarget);
}

console.log(`✅ Restored ${restored.length} item(s) from ${relDisplay}/: ${restored.join(', ')}`);

if (fs.existsSync(path.join(resolvedRoot, 'client', 'locales.json'))) {
  try {
    compileMessages(resolvedRoot);
    console.log('✅ Recompiled Paraglide messages.');
  } catch (err) {
    console.warn(`⚠️  Restored files, but message compilation failed: ${err.message}`);
  }
}

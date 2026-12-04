#!/usr/bin/env node
/**
 * Syncs upstream core template files into a client repository without touching
 * client-owned files (`client/`, `src/content/`, `src/assets/`, `public/`,
 * `.pages.yml`, `.env*`, `package.json`, or lockfiles).
 *
 * Usage:
 *   npm run upstream:sync -- [--remote=upstream] [--branch=main] [--ref=<git-ref>] [--dry-run] [--yes] [--force] [--skip-checks]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { syncCollections } from './content-sync.mjs';
import { compileMessages } from './lib/compile-messages.mjs';
import { runScriptCmd } from './lib/pkg-manager.mjs';
import { askYesNo } from './lib/prompt.mjs';

export const CORE_SYNC_PATHS = Object.freeze([
  'src/components/',
  'src/layouts/',
  'src/libs/',
  'src/views/',
  'src/pages/',
  'src/styles/',
  'src/i18n/',
  'src/scripts/',
  'src/content.config.ts',
  'src/middleware.ts',
  'src/env.d.ts',
  'scripts/',
  'messages/core/',
  'app.config.json',
  'astro.config.mjs',
  'knip.json',
  'tsconfig.json',
  'tsconfig.check.json',
  'starter-kit/',
  'docs/',
  'docs-client/',
  'docs-human/',
  '.agents/',
  '.github/',
  '.gitattributes',
  'bunfig.toml',
]);

export const PROTECTED_CLIENT_PATHS = Object.freeze([
  'client/',
  'src/content/',
  'src/assets/',
  'public/',
  '.pages.yml',
  'package.json',
  'package-lock.json',
  'bun.lock',
  'bun.lockb',
  'pnpm-lock.yaml',
  'yarn.lock',
  '.env',
]);

function normalizeGitPath(relPath) {
  return String(relPath || '').replace(/\\/g, '/').replace(/^\.\//, '');
}

function matchesScopeList(relPath, entries) {
  const normalized = normalizeGitPath(relPath);
  if (!normalized || normalized.startsWith('..')) return false;
  return entries.some((entry) =>
    entry.endsWith('/') ? normalized.startsWith(entry) : normalized === entry
  );
}

function isProtectedClientPath(relPath) {
  const normalized = normalizeGitPath(relPath);
  if (normalized === '.env' || normalized.startsWith('.env.')) return true;
  return matchesScopeList(normalized, PROTECTED_CLIENT_PATHS);
}

function isCoreSyncPath(relPath) {
  const normalized = normalizeGitPath(relPath);
  if (isProtectedClientPath(normalized)) return false;
  return matchesScopeList(normalized, CORE_SYNC_PATHS);
}

function runGit(rootDir, gitArgs, { encoding = 'utf-8' } = {}) {
  return execFileSync('git', gitArgs, {
    cwd: rootDir,
    encoding,
    maxBuffer: 32 * 1024 * 1024,
  });
}

function gitBlobSha1(buffer) {
  const header = Buffer.from(`blob ${buffer.length}\0`, 'utf-8');
  return crypto.createHash('sha1').update(header).update(buffer).digest('hex');
}

function parseLsTreeRecords(rawBuffer) {
  const records = new Map();
  const text = rawBuffer.toString('utf-8');
  for (const entry of text.split('\0')) {
    if (!entry) continue;
    const tabIdx = entry.indexOf('\t');
    if (tabIdx === -1) continue;
    const meta = entry.slice(0, tabIdx);
    const filePath = normalizeGitPath(entry.slice(tabIdx + 1));
    const parts = meta.split(/\s+/);
    const mode = parts[0] || '100644';
    const type = parts[1] || 'blob';
    const sha = parts[2] || '';
    if (type === 'blob' && filePath) {
      records.set(filePath, { mode, sha });
    }
  }
  return records;
}

function diffPackageJsonObjects(localPkg, upstreamPkg) {
  const sections = ['scripts', 'dependencies', 'devDependencies'];
  const diff = {
    scripts: [],
    dependencies: [],
    devDependencies: [],
    hasChanges: false,
  };

  for (const section of sections) {
    const localMap = localPkg?.[section] && typeof localPkg[section] === 'object' ? localPkg[section] : {};
    const upstreamMap =
      upstreamPkg?.[section] && typeof upstreamPkg[section] === 'object' ? upstreamPkg[section] : {};

    for (const [key, upstreamVal] of Object.entries(upstreamMap).sort(([a], [b]) => a.localeCompare(b))) {
      if (!(key in localMap)) {
        diff[section].push({ name: key, kind: 'added', local: null, upstream: String(upstreamVal) });
        diff.hasChanges = true;
      } else if (localMap[key] !== upstreamVal) {
        diff[section].push({
          name: key,
          kind: 'updated',
          local: String(localMap[key]),
          upstream: String(upstreamVal),
        });
        diff.hasChanges = true;
      }
    }
  }

  return diff;
}

function inspectPackageJsonAdvisory(rootDir, ref) {
  const localPath = path.join(rootDir, 'package.json');
  if (!fs.existsSync(localPath)) return null;
  try {
    const upstreamRaw = runGit(rootDir, ['show', `${ref}:package.json`], { encoding: 'utf-8' });
    const localPkg = JSON.parse(fs.readFileSync(localPath, 'utf-8'));
    const upstreamPkg = JSON.parse(upstreamRaw);
    return diffPackageJsonObjects(localPkg, upstreamPkg);
  } catch {
    return null;
  }
}

function removeEmptyParentDirs(startDir, stopDir) {
  let current = startDir;
  const resolvedStop = path.resolve(stopDir);
  while (current && path.resolve(current) !== resolvedStop && path.resolve(current).startsWith(resolvedStop + path.sep)) {
    if (!fs.existsSync(current)) {
      current = path.dirname(current);
      continue;
    }
    if (fs.readdirSync(current).length > 0) break;
    fs.rmdirSync(current);
    current = path.dirname(current);
  }
}

/**
 * Inspects core files between the local repo and an upstream git ref without modifying disk.
 *
 * @param {object} options
 * @param {string} [options.rootDir]
 * @param {string} options.ref
 */
export function listChangedCorePaths({ rootDir = process.cwd(), ref }) {
  if (!ref) {
    throw new Error('listChangedCorePaths requires a valid git ref.');
  }

  const resolvedRef = runGit(rootDir, ['rev-parse', '--verify', ref]).trim();
  const upstreamTreeBuf = runGit(rootDir, ['ls-tree', '-r', '-z', resolvedRef], { encoding: 'buffer' });
  const upstreamRecords = parseLsTreeRecords(upstreamTreeBuf);

  const localTrackedBuf = runGit(rootDir, ['ls-files', '-z'], { encoding: 'buffer' });
  const localTrackedFiles = localTrackedBuf
    .toString('utf-8')
    .split('\0')
    .map(normalizeGitPath)
    .filter(Boolean);

  const added = [];
  const updated = [];
  const deleted = [];
  const unchanged = [];
  const modes = new Map();

  for (const [relPath, record] of upstreamRecords.entries()) {
    if (!isCoreSyncPath(relPath)) continue;
    modes.set(relPath, record.mode);
    const localAbs = path.join(rootDir, relPath);
    if (!fs.existsSync(localAbs)) {
      added.push(relPath);
      continue;
    }
    const localBuf = fs.readFileSync(localAbs);
    const localSha = gitBlobSha1(localBuf);
    if (localSha !== record.sha) {
      updated.push(relPath);
    } else {
      unchanged.push(relPath);
    }
  }

  for (const relPath of localTrackedFiles) {
    if (!isCoreSyncPath(relPath)) continue;
    if (!upstreamRecords.has(relPath) && fs.existsSync(path.join(rootDir, relPath))) {
      deleted.push(relPath);
    }
  }

  added.sort();
  updated.sort();
  deleted.sort();

  const packageDiff = inspectPackageJsonAdvisory(rootDir, resolvedRef);

  return {
    ref,
    resolvedRef,
    added,
    updated,
    deleted,
    unchangedCount: unchanged.length,
    modes,
    packageDiff,
  };
}

/**
 * Applies core template updates from a resolved git ref onto `rootDir`, preserving
 * all `client/`, content, assets, `.pages.yml`, `.env*`, and `package.json` files.
 *
 * @param {object} options
 * @param {string} [options.rootDir]
 * @param {string} options.ref
 * @param {boolean} [options.dryRun]
 */
export function syncFromUpstreamRef({ rootDir = process.cwd(), ref, dryRun = false }) {
  const plan = listChangedCorePaths({ rootDir, ref });
  const totalChanges = plan.added.length + plan.updated.length + plan.deleted.length;

  if (dryRun || totalChanges === 0) {
    return {
      ...plan,
      applied: false,
    };
  }

  for (const relPath of [...plan.added, ...plan.updated]) {
    const destAbs = path.join(rootDir, relPath);
    const contentBuf = runGit(rootDir, ['show', `${plan.resolvedRef}:${relPath}`], {
      encoding: 'buffer',
    });
    fs.mkdirSync(path.dirname(destAbs), { recursive: true });
    fs.writeFileSync(destAbs, contentBuf);
    if (plan.modes.get(relPath) === '100755') {
      fs.chmodSync(destAbs, 0o755);
    }
  }

  for (const relPath of plan.deleted) {
    const targetAbs = path.join(rootDir, relPath);
    if (fs.existsSync(targetAbs)) {
      fs.rmSync(targetAbs, { force: true });
      removeEmptyParentDirs(path.dirname(targetAbs), rootDir);
    }
  }

  return {
    ...plan,
    applied: true,
  };
}

function parseCliArgs(argv) {
  const getValue = (prefix) => {
    const match = argv.find((arg) => arg.startsWith(prefix));
    return match ? match.slice(prefix.length).trim() : '';
  };

  return {
    help: argv.includes('--help') || argv.includes('-h'),
    dryRun: argv.includes('--dry-run'),
    yes: argv.includes('--yes') || argv.includes('-y'),
    force: argv.includes('--force'),
    skipChecks: argv.includes('--skip-checks'),
    remote: getValue('--remote=') || 'upstream',
    branch: getValue('--branch=') || 'main',
    ref: getValue('--ref='),
  };
}

function printPackageAdvisory(packageDiff) {
  if (!packageDiff?.hasChanges) return;
  console.log('\nℹ️  Upstream package.json differences (left untouched for manual review):');
  for (const section of ['scripts', 'dependencies', 'devDependencies']) {
    const items = packageDiff[section] || [];
    if (items.length === 0) continue;
    console.log(`   [${section}]`);
    for (const item of items) {
      if (item.kind === 'added') {
        console.log(`     + ${item.name}: ${item.upstream}`);
      } else {
        console.log(`     ~ ${item.name}: ${item.local} -> ${item.upstream}`);
      }
    }
  }
}

async function runCli() {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const opts = parseCliArgs(process.argv.slice(2));

  if (opts.help) {
    console.log(`Usage: ${runScriptCmd('upstream:sync', '-- [options]')}

Syncs upstream core files (${CORE_SYNC_PATHS.slice(0, 6).join(', ')}, ...) without touching
client/, src/content/, src/assets/, public/, .pages.yml, .env*, or package.json.

Options:
  --remote=<name>   Git remote to fetch from (default: upstream)
  --branch=<name>   Remote branch to sync from (default: main)
  --ref=<git-ref>   Sync from an existing local/remote git ref without fetching
  --dry-run         Preview core additions/updates/deletions without modifying files
  --yes / -y        Apply changes without interactive confirmation
  --force           Allow syncing even when the working tree has uncommitted changes
  --skip-checks     Skip post-sync messages:compile, content:sync, and upstream:check
`);
    process.exit(0);
  }

  try {
    runGit(rootDir, ['rev-parse', '--is-inside-work-tree']);
  } catch {
    console.error('❌ This workspace is not a Git repository. Initialize git before running upstream:sync.');
    process.exit(1);
  }

  if (!opts.dryRun && !opts.force) {
    const status = runGit(rootDir, ['status', '--porcelain']).trim();
    if (status) {
      console.error(
        '❌ Working tree has uncommitted changes. Commit or stash your changes first, or pass `-- --force` / `-- --dry-run`.'
      );
      process.exit(1);
    }
  }

  let targetRef = opts.ref;
  if (!targetRef) {
    try {
      runGit(rootDir, ['remote', 'get-url', opts.remote]);
    } catch {
      console.error(
        `❌ Git remote "${opts.remote}" is not configured. Add it with \`git remote add ${opts.remote} <url>\` or pass \`-- --ref=<git-ref>\`.`
      );
      process.exit(1);
    }

    console.log(`🔄 Fetching ${opts.remote}/${opts.branch}...`);
    execFileSync('git', ['fetch', opts.remote, opts.branch], {
      cwd: rootDir,
      stdio: 'inherit',
    });
    targetRef = `${opts.remote}/${opts.branch}`;
    try {
      runGit(rootDir, ['rev-parse', '--verify', targetRef]);
    } catch {
      targetRef = 'FETCH_HEAD';
    }
  }

  const preview = listChangedCorePaths({ rootDir, ref: targetRef });
  const totalChanges = preview.added.length + preview.updated.length + preview.deleted.length;

  console.log(
    `📦 Upstream core preview (${preview.ref} -> ${preview.resolvedRef.slice(0, 8)}): +${preview.added.length} added, ~${preview.updated.length} updated, -${preview.deleted.length} deleted (${preview.unchangedCount} unchanged).`
  );

  for (const rel of preview.added) console.log(`   + ${rel}`);
  for (const rel of preview.updated) console.log(`   ~ ${rel}`);
  for (const rel of preview.deleted) console.log(`   - ${rel}`);

  printPackageAdvisory(preview.packageDiff);

  if (totalChanges === 0) {
    console.log('✅ Core template files are already up to date with upstream.');
    return;
  }

  if (opts.dryRun) {
    console.log('\n🧪 [dry-run] No files modified.');
    return;
  }

  let confirmed = opts.yes;
  if (!confirmed && process.stdin.isTTY) {
    confirmed = await askYesNo(
      `\nApply ${totalChanges} core file update(s) while preserving client/, content, and assets? (y/N): `
    );
  }
  if (!confirmed) {
    console.error('❌ Sync cancelled. Pass `-- --yes` to apply core updates non-interactively.');
    process.exit(1);
  }

  syncFromUpstreamRef({ rootDir, ref: preview.resolvedRef, dryRun: false });
  console.log(`✅ Applied ${totalChanges} upstream core update(s).`);

  if (!opts.skipChecks) {
    console.log('\n🔧 Running post-sync checks (messages:compile, content:sync, upstream:check)...');
    compileMessages(rootDir);
    if (fs.existsSync(path.join(rootDir, '.pages.yml'))) {
      syncCollections(rootDir, { check: false });
    }
    execFileSync(process.execPath, [path.join(rootDir, 'scripts', 'upstream-check.mjs')], {
      cwd: rootDir,
      stdio: 'inherit',
    });
  }

  console.log(`\nNext: review \`git status\`, run \`${runScriptCmd('check:client')}\`, and commit the core sync.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runCli();
}

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { localeConfigPathFor, readLocaleConfig } from './locales.mjs';
import { prepareParaglideWorkspace } from './merge-messages.mjs';

export const PARAGLIDE_STAMP_FILENAME = '.build-stamp.json';

/**
 * Computes a deterministic SHA-256 hash of `client/locales.json` plus all
 * core and client message dictionaries relevant to active locales.
 *
 * @param {string} [rootDir=process.cwd()]
 * @returns {string}
 */
export function computeMessagesSourceHash(rootDir = process.cwd()) {
  const hash = crypto.createHash('sha256');
  const localeConfigFile = localeConfigPathFor(rootDir);
  let locales = ['en'];
  if (fs.existsSync(localeConfigFile)) {
    const rawLocales = fs.readFileSync(localeConfigFile, 'utf-8');
    hash.update(`locales:${rawLocales}\n`);
    try {
      locales = readLocaleConfig(rootDir).locales;
    } catch {
      locales = ['en'];
    }
  }

  const coreDir = path.join(rootDir, 'messages', 'core');
  const coreFiles = fs.existsSync(coreDir)
    ? fs
        .readdirSync(coreDir)
        .filter((f) => f.endsWith('.json'))
        .sort()
        .map((f) => path.join(coreDir, f))
    : [];

  const seen = new Set();
  const candidates = [
    ...coreFiles,
    ...locales.map((locale) => path.join(rootDir, 'messages', 'core', `${locale}.json`)),
    ...locales.map((locale) => path.join(rootDir, 'client', 'messages', `${locale}.json`)),
  ];

  for (const file of candidates) {
    if (seen.has(file)) continue;
    seen.add(file);
    const rel = path.relative(rootDir, file).split(path.sep).join('/');
    if (fs.existsSync(file)) {
      hash.update(`file:${rel}:${fs.readFileSync(file, 'utf-8')}\n`);
    } else {
      hash.update(`missing:${rel}\n`);
    }
  }

  return hash.digest('hex');
}

/**
 * Resolves the installed `@inlang/paraglide-js` CLI entry point by walking up
 * from `startDir`, supporting both flat `node_modules` and hoisted workspaces.
 *
 * @param {string} [startDir=process.cwd()]
 * @returns {string | null}
 */
export function findParaglideBin(startDir = process.cwd()) {
  if (process.env.PARAGLIDE_BIN && fs.existsSync(process.env.PARAGLIDE_BIN)) {
    return process.env.PARAGLIDE_BIN;
  }

  const starts = [path.resolve(startDir), path.resolve(import.meta.dirname, '..', '..')];
  for (const start of starts) {
    let dir = start;
    while (true) {
      const candidate = path.join(dir, 'node_modules', '@inlang', 'paraglide-js', 'bin', 'run.js');
      if (fs.existsSync(candidate)) return candidate;
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }

  return null;
}

function writeBuildStamp(rootDir, outdirPath) {
  if (!fs.existsSync(outdirPath)) return;
  const stamp = {
    hash: computeMessagesSourceHash(rootDir),
    compiledAt: new Date().toISOString(),
  };
  fs.writeFileSync(
    path.join(outdirPath, PARAGLIDE_STAMP_FILENAME),
    `${JSON.stringify(stamp, null, 2)}\n`,
    'utf-8'
  );
}

/**
 * Merges core + client dictionaries into `.paraglide-work/` and compiles
 * Paraglide output into `src/paraglide/`.
 *
 * @param {string} [rootDir=process.cwd()]
 */
export function compileMessages(rootDir = process.cwd()) {
  const { inlangDir } = prepareParaglideWorkspace(rootDir);
  const compilerBin = findParaglideBin(rootDir);
  const outdirPath = path.join(rootDir, 'src', 'paraglide');

  if (compilerBin) {
    execFileSync(
      process.execPath,
      [compilerBin, 'compile', '--project', inlangDir, '--outdir', outdirPath],
      { cwd: rootDir, stdio: 'inherit' }
    );
    writeBuildStamp(rootDir, outdirPath);
    return;
  }

  const runPackageScript = (manager) =>
    execFileSync(manager, ['run', 'messages:compile'], {
      cwd: rootDir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });

  try {
    runPackageScript('npm');
    writeBuildStamp(rootDir, outdirPath);
  } catch (err) {
    if (err && (err.code === 'ENOENT' || err.code === 'EINVAL')) {
      runPackageScript('pnpm');
      writeBuildStamp(rootDir, outdirPath);
      return;
    }
    throw err;
  }
}

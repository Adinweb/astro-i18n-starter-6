/**
 * Detects the active Node package manager (`npm` | `pnpm` | `bun` | `yarn`)
 * from environment hints or workspace lockfiles, defaulting cleanly to `npm`.
 */
import fs from 'node:fs';
import path from 'node:path';

export function detectPkgManager(rootDir = process.cwd(), env = process.env) {
  const ua = String(env?.npm_config_user_agent || '').toLowerCase();
  const execPath = String(env?.npm_execpath || '').toLowerCase();

  if (ua.startsWith('pnpm/') || execPath.includes('pnpm')) return 'pnpm';
  if (ua.startsWith('bun/') || execPath.includes('bun')) return 'bun';
  if (ua.startsWith('yarn/') || execPath.includes('yarn')) return 'yarn';
  if (ua.startsWith('npm/') || execPath.includes('npm')) return 'npm';

  if (rootDir) {
    if (fs.existsSync(path.join(rootDir, 'package-lock.json'))) return 'npm';
    if (fs.existsSync(path.join(rootDir, 'pnpm-lock.yaml'))) return 'pnpm';
    if (
      fs.existsSync(path.join(rootDir, 'bun.lock')) ||
      fs.existsSync(path.join(rootDir, 'bun.lockb'))
    ) {
      return 'bun';
    }
    if (fs.existsSync(path.join(rootDir, 'yarn.lock'))) return 'yarn';
  }

  return 'npm';
}

export function runScriptCmd(script, extraArgs = '', pm = detectPkgManager()) {
  const suffix = extraArgs ? ` ${String(extraArgs).trim()}` : '';
  if (pm === 'yarn') return `yarn ${script}${suffix}`;
  if (pm === 'bun') return `bun run ${script}${suffix}`;
  return `${pm} run ${script}${suffix}`;
}

export function installDepsCmd(pm = detectPkgManager()) {
  return `${pm} install`;
}

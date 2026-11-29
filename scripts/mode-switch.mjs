#!/usr/bin/env node
/**
 * Switches repository documentation, AGENTS.md, and `.agents/skills/` between
 * `template-dev` mode (upstream starter maintenance) and `client` mode
 * (token-optimized client website creation).
 *
 * Usage:
 *   npm run mode:client [-- --dry-run] [-- --yes] [-- --no-backup] [-- --prune-source] [-- --reset] [-- --json]
 *   npm run mode:template [-- --dry-run] [-- --yes] [-- --json]
 *   npm run mode:status [-- --json]
 */
import path from 'node:path';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  getModeStatus,
  restoreTemplateMode,
  switchToClientMode,
} from './lib/docs-mode.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: node scripts/mode-switch.mjs <client|template|status> [options]

Commands:
  client           Activate /docs-client as active AGENTS.md, .agents/skills/, and docs/
  template         Restore template-dev AGENTS.md, .agents/skills/, and docs/ from backup
  status           Show active documentation mode and installed docs/skills

Options:
  --dry-run        Preview actions without modifying files
  --yes / -y       Run without interactive confirmation
  --force          Re-apply client mode even if already active
  --no-backup      Do not save .template-docs-backup/ before replacing template docs
  --prune-source   Remove /docs-client after installing into root/docs/.agents
  --reset          Also run \`npm run site:reset -- --clean-starter --yes\` when switching to client mode
  --json           Emit structured JSON output
`);
  process.exit(0);
}

const subcommand = args.find((a) => !a.startsWith('-')) || 'status';
const dryRun = args.includes('--dry-run');
const yes = args.includes('--yes') || args.includes('-y') || args.includes('--force');
const force = args.includes('--force');
const backup = !args.includes('--no-backup');
const pruneSource = args.includes('--prune-source');
const withReset = args.includes('--reset');
const json = args.includes('--json');

async function confirmPrompt(message) {
  if (yes || dryRun || !process.stdin.isTTY) return true;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(`${message} (y/N): `, (ans) => {
      rl.close();
      resolve(/^y(es)?$/i.test(ans.trim()));
    });
  });
}

try {
  if (subcommand === 'status') {
    const status = getModeStatus(rootDir);
    if (json) {
      console.log(JSON.stringify({ ok: true, ...status }, null, 2));
    } else {
      console.log(`Documentation Mode: ${status.mode}`);
      console.log(`Active AGENTS.md: ${status.rootAgentsBytes} bytes`);
      console.log(`Active Skills: ${status.activeSkills.join(', ') || '(none)'}`);
      console.log(`Active Docs: ${status.activeDocs.join(', ') || '(none)'}`);
      console.log(`Source /docs-client present: ${status.hasClientSource ? 'yes' : 'no'}`);
      console.log(`Template backup present: ${status.hasBackup ? 'yes' : 'no'}`);
    }
    process.exit(0);
  }

  if (subcommand === 'client') {
    const preview = switchToClientMode(rootDir, {
      dryRun: true,
      backup,
      pruneSource,
      force,
    });
    if (preview.alreadyActive) {
      if (json) console.log(JSON.stringify(preview, null, 2));
      else console.log('✅ Already in client mode (pass --force to re-apply).');
      process.exit(0);
    }

    const promptMsg = pruneSource
      ? '⚠️  Switch to client-build mode AND permanently delete /docs-client (--prune-source)?'
      : '⚠️  Switch repo docs & skills to client-build mode?';
    if (!dryRun && !(await confirmPrompt(promptMsg))) {
      console.error('❌ Mode switch cancelled. Pass --yes to confirm non-interactively.');
      process.exit(1);
    }

    const result = switchToClientMode(rootDir, {
      dryRun,
      backup,
      pruneSource,
      force,
    });

    if (withReset && !dryRun) {
      execFileSync(
        process.execPath,
        [path.join(rootDir, 'scripts', 'site-reset.mjs'), '--clean-starter', '--yes'],
        { cwd: rootDir, stdio: json ? 'ignore' : 'inherit' }
      );
      result.actions.push('Cleaned starter demo content via site:reset --clean-starter');
    } else if (withReset && dryRun) {
      result.actions.push('[dry-run] Would run site:reset --clean-starter --yes');
    }

    if (json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(dryRun ? '🔍 Dry-run client mode plan:' : '✅ Switched to client-build mode:');
      for (const action of result.actions) {
        console.log(`   - ${action}`);
      }
    }
    process.exit(0);
  }

  if (subcommand === 'template') {
    if (!dryRun && !(await confirmPrompt('⚠️  Restore template-dev docs & skills from backup?'))) {
      console.error('❌ Restore cancelled.');
      process.exit(1);
    }
    const result = restoreTemplateMode(rootDir, { dryRun });
    if (json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(dryRun ? '🔍 Dry-run restore plan:' : '✅ Restored template-dev mode:');
      for (const action of result.actions) {
        console.log(`   - ${action}`);
      }
    }
    process.exit(0);
  }

  console.error(`❌ Unknown subcommand "${subcommand}". Use client, template, or status.`);
  process.exit(1);
} catch (error) {
  if (json) {
    console.log(
      JSON.stringify({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      })
    );
  } else {
    console.error(`❌ ${error instanceof Error ? error.message : String(error)}`);
  }
  process.exit(1);
}

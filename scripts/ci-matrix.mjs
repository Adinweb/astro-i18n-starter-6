#!/usr/bin/env node
/**
 * Release CI Matrix Runner (Phase 6 Gate).
 *
 * Verifies all 6 lifecycle stages across the 3 required locale configurations:
 *   - Matrix 1 (`default-en-fa`): `en + fa` (bilingual LTR + RTL default)
 *   - Matrix 2 (`multi-de-en-fr-es-ar`): `de + en + fr + es + ar` (no `fa`, `editorial`/`outfit` italic+opsz, standalone Arabic)
 *   - Matrix 3 (`solo-de`, `solo-fa`): single-locale independence in both LTR and RTL
 *
 * Stages run per profile:
 *   1. `audit:i18n`
 *   2. Typecheck (`lint`: messages:compile + astro check + tsc --noEmit)
 *   3. Isolated unit tests (`vitest run --no-isolate`)
 *   4. Production build (`build`: compile + audit + astro build + pagefind)
 *   5. Smoke check (`smoke`)
 *   6. Internal link check (`link:check`)
 *
 * Runs inside an isolated temp sandbox by default so the workspace stays untouched.
 * Pass `--in-place` on ephemeral CI runners to execute directly in `process.cwd()`.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const rootDir = process.cwd();
const args = process.argv.slice(2);
const profileArg = args.find((a) => a.startsWith('--profile='));
const requestedProfile = profileArg ? profileArg.slice('--profile='.length).trim() : 'all';
const inPlace = args.includes('--in-place');
const wantsJson = args.includes('--json');

const PROFILES = {
  'default-en-fa': {
    matrix: '1 (en + fa)',
    description: 'Default bilingual LTR + RTL',
    setup: [],
  },
  'multi-de-en-fr-es-ar': {
    matrix: '2 (de + en + fr + es + ar)',
    description: 'Multilingual without fa (editorial/outfit opsz+italic + standalone ar)',
    setup: [
      [
        'scripts/add-language.mjs',
        'de',
        '--name=Deutsch',
        '--dir=ltr',
        '--body-font=editorial',
        '--display-font=editorial',
        '--from=en',
        '--with-content',
        '--draft=false',
      ],
      [
        'scripts/add-language.mjs',
        'fr',
        '--name=Français',
        '--dir=ltr',
        '--body-font=outfit',
        '--display-font=outfit',
        '--from=en',
        '--with-content',
        '--draft=false',
      ],
      [
        'scripts/add-language.mjs',
        'es',
        '--name=Español',
        '--dir=ltr',
        '--body-font=jakarta',
        '--display-font=jakarta',
        '--from=en',
        '--with-content',
        '--draft=false',
      ],
      [
        'scripts/add-language.mjs',
        'ar',
        '--name=العربية',
        '--dir=rtl',
        '--body-font=noto-arabic',
        '--display-font=noto-arabic',
        '--calendar=islamic-umalqura',
        '--from=en',
        '--with-content',
        '--draft=false',
      ],
      ['scripts/set-default-language.mjs', 'de'],
      ['scripts/remove-language.mjs', 'fa', '--with-content', '--force'],
    ],
  },
  'solo-de': {
    matrix: '3a (solo de)',
    description: 'Single-locale LTR independence (de)',
    setup: [
      [
        'scripts/add-language.mjs',
        'de',
        '--name=Deutsch',
        '--dir=ltr',
        '--body-font=editorial',
        '--display-font=editorial',
        '--from=en',
        '--with-content',
        '--draft=false',
      ],
      ['scripts/set-language-mode.mjs', 'de', '--delete-content', '--force'],
    ],
  },
  'solo-fa': {
    matrix: '3b (solo fa)',
    description: 'Single-locale RTL independence (fa)',
    setup: [['scripts/set-language-mode.mjs', 'fa', '--delete-content', '--force']],
  },
};

const selectedProfiles =
  requestedProfile === 'all' ? Object.keys(PROFILES) : [requestedProfile];

for (const name of selectedProfiles) {
  if (!PROFILES[name]) {
    console.error(
      `❌ Unknown matrix profile "${name}". Available: all, ${Object.keys(PROFILES).join(', ')}`
    );
    process.exit(1);
  }
}

if (inPlace && selectedProfiles.length > 1) {
  console.error('❌ --in-place can only be used with a single --profile=<name>.');
  process.exit(1);
}

const SANDBOX_COPY_ENTRIES = [
  '.gitignore',
  '.pages.yml',
  'app.config.json',
  'astro.config.mjs',
  'bunfig.toml',
  'knip.json',
  'package.json',
  'tsconfig.json',
  'tsconfig.check.json',
  'vitest.config.ts',
  'client',
  'messages',
  'scripts',
  'public',
  'src',
];

function createSandbox(sourceDir) {
  const sandboxRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'astro-ci-matrix-'));
  for (const entry of SANDBOX_COPY_ENTRIES) {
    const src = path.join(sourceDir, entry);
    if (!fs.existsSync(src)) continue;
    fs.cpSync(src, path.join(sandboxRoot, entry), {
      recursive: true,
      filter: (itemPath) => {
        const rel = path.relative(sourceDir, itemPath).split(path.sep).join('/');
        if (rel === 'public/assets/aistudio' || rel.startsWith('public/assets/aistudio/')) {
          return false;
        }
        if (rel === 'src/paraglide' || rel.startsWith('src/paraglide/')) {
          return false;
        }
        return true;
      },
    });
  }
  const nmSrc = path.join(sourceDir, 'node_modules');
  const nmDest = path.join(sandboxRoot, 'node_modules');
  if (fs.existsSync(nmSrc)) {
    fs.symlinkSync(nmSrc, nmDest, 'dir');
  }
  return sandboxRoot;
}

function runCmd(cwd, cmd, cmdArgs) {
  const started = Date.now();
  const res = spawnSync(cmd, cmdArgs, {
    cwd,
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      CI: '1',
      SITE_URL: process.env.SITE_URL || 'https://example.com',
      PARAGLIDE_BIN: path.join(rootDir, 'node_modules', '@inlang', 'paraglide-js', 'bin', 'run.js'),
    },
  });
  return {
    ok: res.status === 0,
    code: res.status ?? 1,
    durationMs: Date.now() - started,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
  };
}

const results = [];

for (const profileName of selectedProfiles) {
  const profile = PROFILES[profileName];
  const targetDir = inPlace ? rootDir : createSandbox(rootDir);
  const binDir = path.join(targetDir, 'node_modules', '.bin');
  const vitestBin = path.join(binDir, 'vitest');
  const astroBin = path.join(binDir, 'astro');
  const tscBin = path.join(binDir, 'tsc');

  if (!wantsJson) {
    console.log(`\n═══════════════════════════════════════════════════════════════`);
    console.log(`🚀 Matrix ${profile.matrix} — ${profileName}: ${profile.description}`);
    console.log(`   Workspace: ${inPlace ? '(in-place)' : targetDir}`);
    console.log(`═══════════════════════════════════════════════════════════════`);
  }

  const stageResults = [];
  let profileOk = true;

  try {
    // 0. Setup locale profile
    for (const setupArgs of profile.setup) {
      const label = `setup: ${setupArgs[0]} ${setupArgs[1] ?? ''}`.trim();
      const out = runCmd(targetDir, process.execPath, setupArgs);
      if (!out.ok) {
        profileOk = false;
        stageResults.push({ stage: label, ok: false, durationMs: out.durationMs });
        if (!wantsJson) {
          console.error(`❌ ${label} failed (exit ${out.code})`);
          if (out.stdout) console.error(out.stdout.slice(-1500));
          if (out.stderr) console.error(out.stderr.slice(-1500));
        }
        break;
      }
      if (!wantsJson) console.log(`  ✅ ${label} (${out.durationMs}ms)`);
    }

    if (profileOk) {
      const stages = [
        {
          name: 'audit:i18n',
          steps: [[process.execPath, ['scripts/audit-i18n.mjs']]],
        },
        {
          name: 'typecheck',
          steps: [
            [process.execPath, ['scripts/messages-compile.mjs']],
            [astroBin, ['check']],
            [tscBin, ['--noEmit']],
          ],
        },
        {
          name: 'vitest',
          steps: [
            [process.execPath, ['scripts/messages-compile.mjs']],
            [vitestBin, ['run', '--no-isolate']],
          ],
        },
        {
          name: 'build',
          steps: [
            [process.execPath, ['scripts/messages-compile.mjs']],
            [process.execPath, ['scripts/audit-i18n.mjs']],
            [astroBin, ['build']],
            [process.execPath, ['scripts/index-pagefind.mjs']],
          ],
        },
        {
          name: 'smoke',
          steps: [[process.execPath, ['scripts/smoke.mjs']]],
        },
        {
          name: 'link:check',
          steps: [[process.execPath, ['scripts/link-check.mjs']]],
        },
      ];

      for (const stage of stages) {
        let stageOk = true;
        let stageMs = 0;
        let failureLog = '';

        for (const [cmd, cmdArgs] of stage.steps) {
          const out = runCmd(targetDir, cmd, cmdArgs);
          stageMs += out.durationMs;
          if (!out.ok) {
            stageOk = false;
            failureLog = `${out.stdout}\n${out.stderr}`.trim().slice(-2500);
            break;
          }
        }

        stageResults.push({ stage: stage.name, ok: stageOk, durationMs: stageMs });
        if (!wantsJson) {
          console.log(
            `  ${stageOk ? '✅' : '❌'} Stage [${stage.name}] ${stageOk ? 'passed' : 'FAILED'} (${stageMs}ms)`
          );
          if (!stageOk && failureLog) {
            console.error(`\n--- ${profileName} :: ${stage.name} output ---\n${failureLog}\n`);
          }
        }
        if (!stageOk) {
          profileOk = false;
          break;
        }
      }
    }
  } finally {
    if (!inPlace) {
      fs.rmSync(targetDir, { recursive: true, force: true });
    }
  }

  results.push({
    profile: profileName,
    matrix: profile.matrix,
    ok: profileOk,
    stages: stageResults,
  });
}

const allPassed = results.every((r) => r.ok);

if (wantsJson) {
  console.log(JSON.stringify({ ok: allPassed, results }, null, 2));
} else {
  console.log('\n📋 Release CI Matrix Summary:');
  for (const r of results) {
    console.log(
      `  ${r.ok ? '✅' : '❌'} ${r.profile} [${r.matrix}]: ${r.stages.filter((s) => s.ok).length}/6 stages passed`
    );
  }
}

process.exit(allPassed ? 0 : 1);

#!/usr/bin/env node
/**
 * Compares overridden blocks in `client/blocks/*.astro` against their upstream
 * counterparts in `src/components/blocks/` using embedded provenance metadata
 * (`@upstream-block`, `@upstream-sha256`) and line-level diff summaries.
 *
 * Usage:
 *   npm run upstream:diff [-- [--block=<BlockName>] [--json]]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseProvenanceHeader,
  sha256Hex,
  stripProvenanceHeader,
} from './block-override.mjs';
import { runScriptCmd } from './lib/pkg-manager.mjs';

/**
 * Computes added/removed line counts between two strings using line-level LCS
 * (falling back cleanly to multiset line diff for very large files).
 * @param {string} upstreamText
 * @param {string} clientText
 */
export function summarizeLineDiff(upstreamText, clientText) {
  const a = upstreamText.replace(/\r\n/g, '\n').split('\n');
  const b = clientText.replace(/\r\n/g, '\n').split('\n');

  if (a.length * b.length <= 250000) {
    const dp = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i -= 1) {
      for (let j = b.length - 1; j >= 0; j -= 1) {
        dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const common = dp[0][0];
    return {
      removedLines: a.length - common,
      addedLines: b.length - common,
    };
  }

  const upstreamCounts = new Map();
  for (const line of a) {
    upstreamCounts.set(line, (upstreamCounts.get(line) ?? 0) + 1);
  }
  let shared = 0;
  for (const line of b) {
    const count = upstreamCounts.get(line) ?? 0;
    if (count > 0) {
      shared += 1;
      upstreamCounts.set(line, count - 1);
    }
  }
  return {
    removedLines: a.length - shared,
    addedLines: b.length - shared,
  };
}

/**
 * Inspects all `client/blocks/*.astro` files against `src/components/blocks/`.
 *
 * @param {object} [options]
 * @param {string} [options.rootDir]
 * @param {string} [options.blockFilter]
 */
export function computeUpstreamDiff({ rootDir = process.cwd(), blockFilter = '' } = {}) {
  const clientBlocksDir = path.join(rootDir, 'client', 'blocks');
  const upstreamBlocksDir = path.join(rootDir, 'src', 'components', 'blocks');

  if (!fs.existsSync(clientBlocksDir)) {
    return { ok: true, total: 0, entries: [], summary: {} };
  }

  const normalizedFilter = blockFilter.trim().replace(/\.astro$/i, '');
  const files = fs
    .readdirSync(clientBlocksDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.astro'))
    .map((entry) => entry.name)
    .sort();

  const entries = [];
  for (const fileName of files) {
    const baseName = fileName.slice(0, -'.astro'.length);
    if (normalizedFilter && baseName !== normalizedFilter) continue;

    const clientPath = path.join(clientBlocksDir, fileName);
    const clientRaw = fs.readFileSync(clientPath, 'utf-8');
    const provenance = parseProvenanceHeader(clientRaw);
    const upstreamName = provenance?.blockName ?? baseName;
    const upstreamPath = path.join(upstreamBlocksDir, `${upstreamName}.astro`);

    if (!fs.existsSync(upstreamPath)) {
      entries.push({
        blockName: baseName,
        upstreamName,
        clientPath: path.relative(rootDir, clientPath),
        upstreamPath: null,
        hasProvenance: Boolean(provenance),
        copiedAt: provenance?.copiedAt ?? null,
        status: 'custom-only',
        addedLines: 0,
        removedLines: 0,
        hint: 'Pure custom client block (no upstream counterpart).',
      });
      continue;
    }

    const upstreamRaw = fs.readFileSync(upstreamPath, 'utf-8');
    const clientStripped = stripProvenanceHeader(clientRaw);
    const currentUpstreamSha = sha256Hex(upstreamRaw);
    const clientSha = sha256Hex(clientStripped);
    const matchesCurrentUpstream = clientSha === currentUpstreamSha;

    let status;
    let hint;

    if (provenance?.sha256) {
      const upstreamChanged = currentUpstreamSha !== provenance.sha256;
      const clientChanged = clientSha !== provenance.sha256;

      if (!upstreamChanged && !clientChanged) {
        status = 'clean-upstream';
        hint = 'Matches copied upstream revision; no local edits yet.';
      } else if (upstreamChanged && !clientChanged) {
        status = 'upstream-updated';
        hint = `Upstream changed since copy while local override is unmodified. Refresh safely via: ${runScriptCmd('block:override', `-- ${upstreamName} --force`)}`;
      } else if (!upstreamChanged && clientChanged) {
        status = 'customized';
        hint = 'Customized locally; upstream block has not changed since copy.';
      } else if (matchesCurrentUpstream) {
        status = 'clean-upstream';
        hint = 'Local file matches current upstream block.';
      } else {
        status = 'diverged';
        hint = `Both client override and src/components/blocks/${upstreamName}.astro changed since copy; review diff before merging.`;
      }
    } else if (matchesCurrentUpstream) {
      status = 'clean-upstream';
      hint = 'Matches current upstream block (no provenance header found).';
    } else {
      status = 'customized';
      hint = 'Overrides built-in block (no @upstream-sha256 header; diffed against current upstream).';
    }

    const { addedLines, removedLines } = matchesCurrentUpstream
      ? { addedLines: 0, removedLines: 0 }
      : summarizeLineDiff(upstreamRaw, clientStripped);

    entries.push({
      blockName: baseName,
      upstreamName,
      clientPath: path.relative(rootDir, clientPath),
      upstreamPath: path.relative(rootDir, upstreamPath),
      hasProvenance: Boolean(provenance),
      copiedAt: provenance?.copiedAt ?? null,
      baselineSha256: provenance?.sha256 ?? null,
      currentUpstreamSha256: currentUpstreamSha,
      status,
      addedLines,
      removedLines,
      hint,
    });
  }

  const summary = {
    'clean-upstream': 0,
    'upstream-updated': 0,
    customized: 0,
    diverged: 0,
    'custom-only': 0,
  };
  for (const entry of entries) {
    summary[entry.status] = (summary[entry.status] ?? 0) + 1;
  }

  return {
    ok: true,
    total: entries.length,
    entries,
    summary,
  };
}

function formatStatusBadge(status) {
  switch (status) {
    case 'clean-upstream':
      return 'CLEAN     ';
    case 'upstream-updated':
      return 'UPSTREAM↑ ';
    case 'customized':
      return 'CUSTOMIZED';
    case 'diverged':
      return 'DIVERGED! ';
    case 'custom-only':
      return 'CUSTOM    ';
    default:
      return status.toUpperCase();
  }
}

function runCli() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`Usage: ${runScriptCmd('upstream:diff', '-- [--block=<BlockName>] [--json]')}

Compares client/blocks/*.astro overrides against src/components/blocks/*.astro
using embedded @upstream-sha256 provenance metadata.

Options:
  --block=<Name>   Inspect only a single client block
  --json           Emit machine-readable JSON report
`);
    process.exit(0);
  }

  const blockArg = args.find((arg) => arg.startsWith('--block='));
  const blockFilter = blockArg ? blockArg.slice('--block='.length).trim() : '';
  const json = args.includes('--json');

  const report = computeUpstreamDiff({ rootDir: process.cwd(), blockFilter });
  if (json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  if (report.total === 0) {
    console.log(
      `ℹ️  No overridden or custom blocks found in client/blocks/. Create one with: ${runScriptCmd('block:override', '-- <BlockName>')}`
    );
    return;
  }

  for (const entry of report.entries) {
    const diffStat =
      entry.status === 'custom-only' || entry.status === 'clean-upstream'
        ? ''
        : ` (+${entry.addedLines} / -${entry.removedLines} lines)`;
    console.log(`[${formatStatusBadge(entry.status)}] ${entry.clientPath}${diffStat}`);
    console.log(`   ${entry.hint}`);
  }

  console.log(
    `\nUpstream diff summary: ${report.total} block(s) — clean: ${report.summary['clean-upstream']}, upstream-updated: ${report.summary['upstream-updated']}, customized: ${report.summary.customized}, diverged: ${report.summary.diverged}, custom-only: ${report.summary['custom-only']}.`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli();
}

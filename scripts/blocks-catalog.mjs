#!/usr/bin/env node
/**
 * Generates or validates AST-backed component & block catalogs:
 *   - `docs/BLOCKS-API.md` (< 5 KB compact index for template-dev mode)
 *   - `docs-client/BLOCKS-REFERENCE.md` (and `docs/BLOCKS-REFERENCE.md` in client mode)
 *
 * Usage:
 *   npm run blocks:catalog [-- --check] [-- --core-only] [-- --client-only] [-- --json] [-- --quiet]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  generateBlocksApi,
  generateClientBlocksReference,
  MAX_BLOCKS_API_BYTES,
} from './lib/blocks-catalog.mjs';
import { getDocsMode } from './lib/docs-mode.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const check = args.has('--check');
const json = args.has('--json');
const quiet = args.has('--quiet');
const coreOnly = args.has('--core-only');
const clientOnly = args.has('--client-only');
const mode = getDocsMode(rootDir);

const shouldRunCore = !clientOnly && (coreOnly || mode === 'template-dev');
const shouldRunClient = !coreOnly;

const outputs = [];
const errors = [];
let counts = null;

if (shouldRunCore) {
  const coreRes = generateBlocksApi({ rootDir, check });
  counts = coreRes.counts;
  outputs.push({
    file: path.relative(rootDir, coreRes.outPath),
    bytes: coreRes.bytes,
    changed: coreRes.changed,
    overBudget: coreRes.overBudget,
  });
  if (coreRes.overBudget) {
    errors.push(
      `docs/BLOCKS-API.md (${coreRes.bytes} bytes) exceeds ${MAX_BLOCKS_API_BYTES} bytes.`
    );
  }
  if (check && coreRes.changed) {
    errors.push('docs/BLOCKS-API.md is out of date. Run `npm run blocks:catalog`.');
  }
}

if (shouldRunClient) {
  const clientTargets = [];
  if (mode === 'client') {
    clientTargets.push(path.join(rootDir, 'docs', 'BLOCKS-REFERENCE.md'));
    if (fs.existsSync(path.join(rootDir, 'docs-client'))) {
      clientTargets.push(path.join(rootDir, 'docs-client', 'BLOCKS-REFERENCE.md'));
    }
  } else {
    clientTargets.push(path.join(rootDir, 'docs-client', 'BLOCKS-REFERENCE.md'));
  }

  for (const outPath of clientTargets) {
    const res = generateClientBlocksReference({ rootDir, check, outPath });
    if (!counts) counts = res.counts;
    const rel = path.relative(rootDir, res.outPath);
    outputs.push({ file: rel, bytes: res.bytes, changed: res.changed });
    if (check && res.changed) {
      errors.push(`${rel} is out of date. Run \`npm run blocks:catalog\`.`);
    }
  }
}

if (errors.length > 0) {
  if (json) {
    console.log(JSON.stringify({ ok: false, mode, errors, outputs, counts }));
  } else {
    for (const err of errors) console.error(`❌ ${err}`);
  }
  process.exit(1);
}

if (json) {
  console.log(JSON.stringify({ ok: true, mode, outputs, counts }));
  process.exit(0);
}

if (!quiet && counts) {
  const total = counts.heroes + counts.sections + counts.showcases + (counts.chrome ?? 0) + counts.core + counts.ui;
  for (const out of outputs) {
    const verb = check ? 'verified' : out.changed ? 'updated' : 'up to date';
    console.log(`✅ ${out.file} ${verb} (${total} components, ${out.bytes} bytes).`);
  }
}

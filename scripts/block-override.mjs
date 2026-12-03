#!/usr/bin/env node
/**
 * Safely copies a built-in section block from `src/components/blocks/` into
 * `client/blocks/` with an upstream SHA-256 provenance header and registers it
 * inside `client/blocks/index.ts` (`CLIENT_BLOCKS` + optional `CLIENT_HERO_BLOCKS`).
 *
 * Usage:
 *   npm run block:override -- <BlockName> [--hero] [--force] [--dry-run] [--json]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLEAN_CLIENT_BLOCKS, inspectClientBlockRegistrations } from './lib/client-templates.mjs';
import { runScriptCmd } from './lib/pkg-manager.mjs';
import { ALL_SECTION_BLOCK_NAMES, HERO_SECTION_NAMES } from './lib/schema-rules.mjs';

const HERO_SET = new Set(HERO_SECTION_NAMES);
const BLOCK_NAME_RE = /^[A-Za-z][A-Za-z0-9]*$/;
const PROVENANCE_RE =
  /^\/\*\s*@upstream-block\s+([A-Za-z0-9_-]+)\s+@upstream-sha256\s+([a-f0-9]{64})(?:\s+@copied-at\s+([^\s*]+))?\s*\*\/\r?\n?/m;

/**
 * Computes lowercase SHA-256 hex digest of UTF-8 text.
 * @param {string} content
 */
export function sha256Hex(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * Injects `@upstream-block` provenance comment right after opening `---` frontmatter fence.
 * @param {string} source
 * @param {string} blockName
 * @param {string} sha256
 * @param {string} copiedAt
 */
export function injectProvenanceHeader(source, blockName, sha256, copiedAt = new Date().toISOString()) {
  const normalized = stripProvenanceHeader(source);
  const headerLine = `/* @upstream-block ${blockName} @upstream-sha256 ${sha256} @copied-at ${copiedAt} */`;
  const fenceMatch = normalized.match(/^---\r?\n/);
  if (fenceMatch) {
    const lineEnd = normalized.startsWith('---\r\n') ? '\r\n' : '\n';
    return `---${lineEnd}${headerLine}${lineEnd}${normalized.slice(fenceMatch[0].length)}`;
  }
  return `---\n${headerLine}\n---\n${normalized}`;
}

/**
 * Removes provenance header comment if present.
 * @param {string} source
 */
export function stripProvenanceHeader(source) {
  const fenceMatch = source.match(/^---\r?\n/);
  if (!fenceMatch) {
    return source.replace(PROVENANCE_RE, '');
  }
  const rest = source.slice(fenceMatch[0].length);
  if (!PROVENANCE_RE.test(rest)) {
    return source;
  }
  return fenceMatch[0] + rest.replace(PROVENANCE_RE, '');
}

/**
 * Parses provenance metadata from a `client/blocks/*.astro` file.
 * @param {string} source
 */
export function parseProvenanceHeader(source) {
  const match = source.match(PROVENANCE_RE);
  if (!match) return null;
  return {
    blockName: match[1],
    sha256: match[2],
    copiedAt: match[3] || null,
  };
}

function addImportToClientBlocksIndex(source, blockName) {
  const importPattern = new RegExp(`import\\s+${blockName}\\s+from\\s+['"]\\./${blockName}\\.astro['"]\\s*;?`);
  if (importPattern.test(source)) return source;

  const importStatement = `import ${blockName} from './${blockName}.astro';`;
  const importMatches = [...source.matchAll(/^import\s+[^\n]+;?\r?\n/gm)];
  if (importMatches.length > 0) {
    const last = importMatches[importMatches.length - 1];
    const insertPos = last.index + last[0].length;
    return `${source.slice(0, insertPos)}${importStatement}\n${source.slice(insertPos)}`;
  }
  return `${importStatement}\n${source}`;
}

function addKeyToObjectExport(source, exportName, entryLine) {
  const assignRe = new RegExp(
    `((?:export\\s+)?(?:const|let|var)\\s+${exportName}(?:\\s*:[^=]+)?\\s*=\\s*\\{)([\\s\\S]*?)(\\})`
  );
  const match = assignRe.exec(source);
  if (!match) {
    throw new Error(`Could not locate \`${exportName}\` object export in client/blocks/index.ts.`);
  }
  const [full, open, body, close] = match;
  const trimmedBody = body.trim();
  const nextBody =
    trimmedBody.length === 0
      ? `\n  ${entryLine}\n`
      : `\n  ${trimmedBody.replace(/,\s*$/, '')},\n  ${entryLine}\n`;
  return source.replace(full, `${open}${nextBody}${close}`);
}

function addItemToArrayExport(source, exportName, itemLiteral) {
  const assignRe = new RegExp(
    `((?:export\\s+)?(?:const|let|var)\\s+${exportName}(?:\\s*:[^=]+)?\\s*=\\s*\\[)([\\s\\S]*?)(\\])`
  );
  const match = assignRe.exec(source);
  if (!match) {
    throw new Error(`Could not locate \`${exportName}\` array export in client/blocks/index.ts.`);
  }
  const [full, open, body, close] = match;
  const trimmedBody = body.trim();
  const nextBody =
    trimmedBody.length === 0
      ? `\n  ${itemLiteral},\n`
      : `\n  ${trimmedBody.replace(/,\s*$/, '')},\n  ${itemLiteral},\n`;
  return source.replace(full, `${open}${nextBody}${close}`);
}

/**
 * Copies a built-in block to `client/blocks/<BlockName>.astro` and registers it in `client/blocks/index.ts`.
 *
 * @param {object} options
 * @param {string} [options.rootDir]
 * @param {string} options.blockName
 * @param {boolean} [options.hero]
 * @param {boolean} [options.force]
 * @param {boolean} [options.dryRun]
 * @param {string} [options.copiedAt]
 */
export function overrideBlock({
  rootDir = process.cwd(),
  blockName: rawBlockName,
  hero = false,
  force = false,
  dryRun = false,
  copiedAt,
}) {
  const blockName = String(rawBlockName ?? '')
    .trim()
    .replace(/\.astro$/i, '');

  if (!BLOCK_NAME_RE.test(blockName)) {
    throw new Error(
      `Invalid block name "${rawBlockName}". Expected PascalCase identifier (e.g. HeroCenteredEditorial).`
    );
  }

  const upstreamPath = path.join(rootDir, 'src', 'components', 'blocks', `${blockName}.astro`);
  if (!fs.existsSync(upstreamPath)) {
    const knownList = ALL_SECTION_BLOCK_NAMES.join(', ');
    throw new Error(
      `Upstream block "${blockName}" not found at src/components/blocks/${blockName}.astro. Built-in blocks: ${knownList}`
    );
  }

  const clientBlocksDir = path.join(rootDir, 'client', 'blocks');
  const targetPath = path.join(clientBlocksDir, `${blockName}.astro`);
  const indexPath = path.join(clientBlocksDir, 'index.ts');
  const existed = fs.existsSync(targetPath);

  if (existed && !force) {
    throw new Error(
      `Override already exists at client/blocks/${blockName}.astro. Re-run with --force to overwrite.`
    );
  }

  const upstreamSource = fs.readFileSync(upstreamPath, 'utf-8');
  const upstreamSha256 = sha256Hex(upstreamSource);
  const overriddenSource = injectProvenanceHeader(upstreamSource, blockName, upstreamSha256, copiedAt);

  const isHero = Boolean(hero) || HERO_SET.has(blockName);
  const currentIndexSource = fs.existsSync(indexPath)
    ? fs.readFileSync(indexPath, 'utf-8')
    : CLEAN_CLIENT_BLOCKS;
  const registrations = inspectClientBlockRegistrations(rootDir);

  let nextIndexSource = addImportToClientBlocksIndex(currentIndexSource, blockName);
  let registeredBlock = registrations.blockKeys.has(blockName);
  if (!registeredBlock) {
    nextIndexSource = addKeyToObjectExport(nextIndexSource, 'CLIENT_BLOCKS', `${blockName},`);
    registeredBlock = true;
  }

  let registeredHero = registrations.heroKeys.has(blockName);
  if (isHero && !registeredHero) {
    nextIndexSource = addItemToArrayExport(nextIndexSource, 'CLIENT_HERO_BLOCKS', `'${blockName}'`);
    registeredHero = true;
  }

  const indexChanged = nextIndexSource !== currentIndexSource;

  if (!dryRun) {
    fs.mkdirSync(clientBlocksDir, { recursive: true });
    fs.writeFileSync(targetPath, overriddenSource, 'utf-8');
    if (indexChanged || !fs.existsSync(indexPath)) {
      fs.writeFileSync(indexPath, nextIndexSource, 'utf-8');
    }
  }

  return {
    ok: true,
    blockName,
    isHero,
    overwritten: existed,
    dryRun,
    upstreamPath: path.relative(rootDir, upstreamPath),
    targetPath: path.relative(rootDir, targetPath),
    indexPath: path.relative(rootDir, indexPath),
    indexChanged,
    upstreamSha256,
    registeredBlock,
    registeredHero,
  };
}

function runCli() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`Usage: ${runScriptCmd('block:override', '-- <BlockName> [--hero] [--force] [--dry-run] [--json]')}

Copies a built-in block from src/components/blocks/<BlockName>.astro into
client/blocks/<BlockName>.astro with upstream SHA-256 provenance tracking
and registers it in client/blocks/index.ts.

Options:
  --hero       Also register block name in CLIENT_HERO_BLOCKS (auto-enabled for built-in heroes)
  --force      Overwrite an existing client/blocks/<BlockName>.astro override
  --dry-run    Preview planned changes without writing files
  --json       Emit machine-readable JSON summary
`);
    process.exit(0);
  }

  const blockArg = args.find((arg) => arg.startsWith('--block='));
  const positional = args.find((arg) => !arg.startsWith('--'));
  const blockName = blockArg ? blockArg.slice('--block='.length).trim() : positional;
  const hero = args.includes('--hero');
  const force = args.includes('--force');
  const dryRun = args.includes('--dry-run');
  const json = args.includes('--json');

  if (!blockName) {
    const msg = `Missing block name. Usage: ${runScriptCmd('block:override', '-- <BlockName> [--hero] [--force] [--dry-run]')}`;
    if (json) {
      console.log(JSON.stringify({ ok: false, error: msg }));
    } else {
      console.error(`❌ ${msg}`);
    }
    process.exit(1);
  }

  try {
    const result = overrideBlock({ rootDir: process.cwd(), blockName, hero, force, dryRun });
    if (json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      const prefix = dryRun ? '[dry-run] Would override' : '✅ Overrode';
      console.log(`${prefix} ${result.blockName} -> ${result.targetPath}`);
      console.log(`   Upstream SHA-256: ${result.upstreamSha256}`);
      if (result.indexChanged) {
        console.log(
          `   ${dryRun ? 'Would register' : 'Registered'} in ${result.indexPath}${result.isHero ? ' (CLIENT_BLOCKS + CLIENT_HERO_BLOCKS)' : ' (CLIENT_BLOCKS)'}`
        );
      }
      console.log(`   Track future upstream updates with: ${runScriptCmd('upstream:diff')}`);
    }
  } catch (error) {
    if (json) {
      console.log(JSON.stringify({ ok: false, error: error.message }));
    } else {
      console.error(`❌ ${error.message}`);
    }
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli();
}

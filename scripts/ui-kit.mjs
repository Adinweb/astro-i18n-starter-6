#!/usr/bin/env node
/**
 * Token-efficient AI-coding-agent CLI for discovering, inspecting, scaffolding,
 * and validating project UI primitives, section blocks, chrome templates, and icons.
 *
 * Usage:
 *   ui-kit list [library] [--json]
 *   ui-kit search <query> [--category=...] [--json]
 *   ui-kit get <name> [--source] [--format=mdx|yaml] [--variant=...] [--json]
 *   ui-kit docs <name> [--json]
 *   ui-kit inspect <name> [--include-shared] [--json]
 *   ui-kit example <name> [--variant=...] [--format=mdx|yaml|astro] [--json]
 *   ui-kit options [kind] [--query=...] [--json]
 *   ui-kit validate (--mdx=<str|file> | --sections=<json|file>) [--json]
 *   ui-kit mcp
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getComponent,
  getComponentDocs,
  getComponentExample,
  inspectComponentApi,
  listLibraries,
  listThemeAndIconOptions,
  searchComponents,
  validatePageSections,
} from './lib/ui-kit.mjs';
import { startUiKitMcpServer } from './ui-kit-mcp.mjs';

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--') continue;
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      if (eqIdx !== -1) {
        flags[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('-')) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else if (token === '-h') {
      flags.help = true;
    } else if (token === '-j') {
      flags.json = true;
    } else {
      positionals.push(token);
    }
  }
  return { positionals, flags };
}

function printHelp() {
  console.log(`ui-kit — Component & Block Discovery CLI for AI Agents and Developers

Usage:
  ui-kit list [library]               List available libraries or components in one library
  ui-kit search <query>               Search components, blocks, props, and icons
  ui-kit get <name> [--source]        Get ready-to-use snippet (or full .astro --source)
  ui-kit docs <name>                  Get structured docs, slots, RTL & a11y rules
  ui-kit inspect <name>               Inspect live TypeScript Props API, enums & nested fields
  ui-kit example <name> [--variant=]  Get variant-specific usage example
  ui-kit options [kind] [--query=]    List surfaces, backdrops, spacing, presets, and icons
  ui-kit validate --mdx=..|--sections=..  Pre-validate section names, props, enums & assets
  ui-kit mcp                          Start zero-dependency local stdio MCP server

Options:
  --json                              Emit structured JSON output
  --category=<name>                   Filter search (heroes|sections|ui|core|chrome|client|all)
  --variant=<name>                    Select example variant (e.g. --variant=responsive)
  --format=<mdx|yaml|astro|config>    Preferred output snippet format
  --source                            Return full component source code on \`get\`
  --include-shared                    Include shared section/hero wrapper props on \`inspect\``);
}

function formatListHuman(res) {
  if (!res.ok) return `Error: ${res.error}`;
  if (res.mode === 'libraries') {
    const lines = [
      `Available Component Libraries (${res.totalComponents} components, ${res.totalIcons} icons):`,
      '',
    ];
    for (const lib of res.libraries) {
      lines.push(`- ${lib.id.padEnd(9)} (${String(lib.count).padStart(2)}) — ${lib.title}`);
      lines.push(`  ${lib.description}`);
      if (lib.samples?.length) lines.push(`  e.g. ${lib.samples.join(', ')}`);
    }
    lines.push('', 'Tip: run `ui-kit list <library>` or `ui-kit search <keyword>`');
    return lines.join('\n');
  }
  if (res.library === 'icons') {
    return [
      `Icons (${res.count} total: ${res.coreCount} core + ${res.clientCount} client)`,
      `Directional (auto RTL flip): ${res.directional.join(', ')}`,
      '',
      res.icons.join(', '),
    ].join('\n');
  }
  const lines = [`Library: ${res.library} (${res.count})`, ''];
  for (const item of res.items || []) {
    const tag = item.mdxAutoInjected ? '[MDX]' : '[Astro]';
    const vars = item.variants?.length ? ` (variants: ${item.variants.slice(0, 5).join('|')})` : '';
    lines.push(`- ${item.name} ${tag}${vars}`);
    lines.push(`  ${item.summary}`);
  }
  return lines.join('\n');
}

function formatSearchHuman(res) {
  if (!res.ok) return `Error: ${res.error}`;
  if (res.mode) return formatListHuman(res);
  const lines = [`Search "${res.query}" (${res.count} matches):`, ''];
  for (const r of res.results) {
    const vars = r.variants?.length ? ` | variants: ${r.variants.join(', ')}` : '';
    lines.push(`- ${r.name} [${r.library}${r.mdxAutoInjected ? ', MDX' : ''}]${vars}`);
    lines.push(`  ${r.summary}`);
    if (r.keyProps?.length) lines.push(`  props: ${r.keyProps.join(', ')}`);
  }
  if (res.matchingIcons?.length) {
    lines.push('', `Matching icons: ${res.matchingIcons.join(', ')}`);
  }
  if (res.results[0]) {
    lines.push('', `Next: ui-kit inspect ${res.results[0].name} | ui-kit example ${res.results[0].name}`);
  }
  return lines.join('\n');
}

function formatGetHuman(res) {
  if (!res.ok) return `Error: ${res.error}`;
  const header = [
    `${res.name} [${res.library}]${res.aliasUsed ? ` (alias: ${res.aliasUsed})` : ''}`,
    res.mode === 'source'
      ? `Source (${res.lineCount} lines) — ${res.astroImport}`
      : res.importNote,
  ];
  if (res.variants?.length) {
    header.push(`Variants: ${res.variants.join(', ')}`);
  }
  if (res.alsoMatching?.length) {
    header.push(`Related: ${res.alsoMatching.map((m) => `${m.name} [${m.library}]`).join(', ')}`);
  }
  return [...header, '', res.code].join('\n');
}

function formatDocsHuman(res) {
  if (!res.ok) return `Error: ${res.error}`;
  const lines = [
    `${res.name} [${res.library}]${res.aliasUsed ? ` (resolved from "${res.aliasUsed}")` : ''}`,
    res.summary,
    '',
    `Where to use: ${res.whereToUse}`,
  ];
  if (res.variants?.length) lines.push(`Variants: ${res.variants.join(', ')}`);
  if (res.slots?.length) lines.push(`Slots: ${res.slots.join(', ')}`);
  if (res.keyProps?.length) {
    lines.push('', 'Key Props:', ...res.keyProps.map((p) => `  - ${p}`));
  }
  if (res.sharedConventions) {
    lines.push(
      '',
      'Shared Section Conventions:',
      `  - Section props: ${res.sharedConventions.sharedSectionProps.join(', ')}`,
      ...(res.sharedConventions.heroProps ? [`  - Hero props: ${res.sharedConventions.heroProps.join(', ')}`] : []),
      `  - ${res.sharedConventions.imagesNote}`
    );
  }
  if (res.behaviorAndA11y?.length) {
    lines.push('', 'Behavior & Accessibility:', ...res.behaviorAndA11y.map((b) => `  - ${b}`));
  }
  if (res.related?.length) lines.push('', `Related components: ${res.related.join(', ')}`);
  if (res.nextCommands?.length) lines.push(`Next: ${res.nextCommands.join(' | ')}`);
  return lines.join('\n');
}

function formatInspectHuman(res) {
  if (!res.ok) return `Error: ${res.error}`;
  const lines = [
    `${res.name} API [${res.library}]${res.aliasUsed ? ` (alias: ${res.aliasUsed})` : ''}`,
    `MDX auto-injected: ${res.mdxAutoInjected ? 'yes (no import needed)' : 'no (import in .astro)'}`,
  ];
  if (res.variants?.length) lines.push(`Variants: ${res.variants.join(', ')}`);
  if (res.slots?.length) lines.push(`Slots: ${res.slots.join(', ')}`);
  lines.push('', 'Props:');
  if (res.props.length === 0) {
    lines.push('  (no custom own props)');
  } else {
    for (const p of res.props) {
      const req = p.required ? '' : '?';
      const enums = p.enumValues ? ` -> [${p.enumValues.join(' | ')}]` : '';
      const def = p.defaultValue !== undefined ? ` = ${p.defaultValue}` : '';
      const tags = [p.isImage ? 'image' : '', p.isIcon ? 'icon' : ''].filter(Boolean).join(',');
      const tagStr = tags ? ` (${tags})` : '';
      lines.push(`  - ${p.name}${req}: ${p.type}${enums}${def}${tagStr}`);
    }
  }
  const nestedEntries = Object.entries(res.nestedSchemas || {});
  if (nestedEntries.length > 0) {
    lines.push('', 'Nested Object / Array Item Schemas:');
    for (const [propName, schema] of nestedEntries) {
      const fields = (schema.fields || [])
        .map((f) => {
          const opt = f.optional ? '?' : '';
          const ft = f.kind === 'enum' && f.options ? f.options.join('|') : f.kind;
          return `${f.name}${opt}:${ft}`;
        })
        .join(', ');
      lines.push(`  - ${propName} (${schema.kind}): { ${fields} }`);
    }
  }
  if (res.sharedNote) lines.push('', res.sharedNote);
  if (res.alsoMatching?.length) {
    lines.push(`Related matches: ${res.alsoMatching.map((m) => `${m.name} [${m.library}]`).join(', ')}`);
  }
  return lines.join('\n');
}

function formatExampleHuman(res) {
  if (!res.ok) return `Error: ${res.error}`;
  const lines = [
    `${res.name} example (variant: ${res.variant}, format: ${res.format})${res.aliasUsed ? ` [alias: ${res.aliasUsed}]` : ''}`,
    res.description,
  ];
  if (res.availableVariants?.length) {
    lines.push(`Available variants: ${res.availableVariants.join(', ')}`);
  }
  if (!res.variantMatched) {
    lines.push('(Requested variant was not found cleanly; showing closest default.)');
  }
  lines.push('', res.code);
  return lines.join('\n');
}

function formatOptionsHuman(res) {
  if (!res.ok) return `Error: ${res.error}`;
  if (res.kind === 'icons') {
    return [
      `Icons (${res.total} total, showing ${res.names.length})`,
      `Directional (RTL flip): ${res.directional.join(', ')}`,
      '',
      res.names.join(', '),
    ].join('\n');
  }
  if (res.kind !== 'all') {
    return `${res.kind}: ${(res.values || []).join(', ')}`;
  }
  return [
    `surfaces: ${res.surfaces.join(', ')}`,
    `backdrops: ${res.backdrops.join(', ')}`,
    `spacing: ${res.spacing.join(', ')}`,
    `heroModes: ${res.heroModes.join(', ')}`,
    `heroBackgrounds: ${res.heroBackgrounds.join(', ')}`,
    `heroSurfaces: ${res.heroSurfaces.join(', ')}`,
    `heroOverlays: ${res.heroOverlays.join(', ')}`,
    `headerVariants: ${res.headerVariants.join(', ')}`,
    `surfaceStyles: ${res.surfaceStyles.join(', ')}`,
    `radiusPresets: ${res.radiusPresets.join(', ')}`,
    `motionPresets: ${res.motionPresets.join(', ')}`,
    `brandPresets: ${res.brandPresets.join(', ')}`,
    `icons (${res.icons.total} total): ${res.icons.names.slice(0, 20).join(', ')} ...`,
  ].join('\n');
}

function formatValidateHuman(res) {
  const status = res.ok ? 'PASS' : 'FAIL';
  const lines = [`Validation: ${status} (${res.checkedCount ?? 0} section(s) checked)`];
  if (res.errors?.length) lines.push('', 'Errors:', ...res.errors.map((e) => `  - ${e}`));
  if (res.warnings?.length) lines.push('', 'Warnings:', ...res.warnings.map((w) => `  - ${w}`));
  return lines.join('\n');
}

export async function runUiKitCli(argv = process.argv.slice(2), { rootDir = defaultRootDir } = {}) {
  const { positionals, flags } = parseArgs(argv);
  const sub = (positionals[0] || '').toLowerCase();
  const wantsJson = Boolean(flags.json);

  if (flags.help || !sub || sub === 'help') {
    printHelp();
    return 0;
  }

  if (sub === 'mcp') {
    startUiKitMcpServer({ rootDir });
    return null;
  }

  let result;
  let formatter;

  switch (sub) {
    case 'list': {
      result = listLibraries(positionals[1], { rootDir });
      formatter = formatListHuman;
      break;
    }
    case 'search': {
      const q = positionals.slice(1).join(' ');
      result = searchComponents(q, {
        category: typeof flags.category === 'string' ? flags.category : 'all',
        limit: flags.limit ? Number(flags.limit) : 12,
        rootDir,
      });
      formatter = formatSearchHuman;
      break;
    }
    case 'get': {
      const name = positionals[1];
      if (!name) {
        result = { ok: false, error: 'Missing component name. Usage: ui-kit get <name> [--source]' };
      } else {
        result = getComponent(name, {
          source: Boolean(flags.source),
          format: typeof flags.format === 'string' ? flags.format : 'mdx',
          variant: typeof flags.variant === 'string' ? flags.variant : undefined,
          rootDir,
        });
      }
      formatter = formatGetHuman;
      break;
    }
    case 'docs': {
      const name = positionals[1];
      if (!name) {
        result = { ok: false, error: 'Missing component name. Usage: ui-kit docs <name>' };
      } else {
        result = getComponentDocs(name, { rootDir });
      }
      formatter = formatDocsHuman;
      break;
    }
    case 'inspect': {
      const name = positionals[1];
      if (!name) {
        result = { ok: false, error: 'Missing component name. Usage: ui-kit inspect <name>' };
      } else {
        result = inspectComponentApi(name, {
          includeShared: Boolean(flags['include-shared'] || flags.includeShared),
          rootDir,
        });
      }
      formatter = formatInspectHuman;
      break;
    }
    case 'example': {
      const name = positionals[1];
      if (!name) {
        result = { ok: false, error: 'Missing component name. Usage: ui-kit example <name> [--variant=...]' };
      } else {
        result = getComponentExample(name, {
          variant: typeof flags.variant === 'string' ? flags.variant : undefined,
          format: typeof flags.format === 'string' ? flags.format : 'mdx',
          rootDir,
        });
      }
      formatter = formatExampleHuman;
      break;
    }
    case 'options': {
      result = listThemeAndIconOptions({
        kind: positionals[1] || 'all',
        query: typeof flags.query === 'string' ? flags.query : '',
        rootDir,
      });
      formatter = formatOptionsHuman;
      break;
    }
    case 'validate': {
      let mdxText = typeof flags.mdx === 'string' ? flags.mdx : undefined;
      let sectionsArr;
      if (mdxText && !mdxText.includes('<') && fs.existsSync(path.resolve(rootDir, mdxText))) {
        mdxText = fs.readFileSync(path.resolve(rootDir, mdxText), 'utf-8');
      }
      if (typeof flags.sections === 'string') {
        const rawSec = fs.existsSync(path.resolve(rootDir, flags.sections))
          ? fs.readFileSync(path.resolve(rootDir, flags.sections), 'utf-8')
          : flags.sections;
        sectionsArr = JSON.parse(rawSec);
      }
      result = validatePageSections({ mdx: mdxText, sections: sectionsArr }, { rootDir });
      formatter = formatValidateHuman;
      break;
    }
    default: {
      result = {
        ok: false,
        error: `Unknown command "${sub}". Supported: list, search, get, docs, inspect, example, options, validate, mcp`,
      };
      formatter = (r) => `Error: ${r.error}`;
    }
  }

  if (wantsJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatter(result));
  }
  return result?.ok === false ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runUiKitCli(process.argv.slice(2)).then((code) => {
    if (typeof code === 'number') process.exit(code);
  });
}

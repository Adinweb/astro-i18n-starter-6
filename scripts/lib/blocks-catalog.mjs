/**
 * Generates a compact (< 5 KB) Markdown component & Props reference (`docs/BLOCKS-API.md`)
 * directly from `interface Props` and `= Astro.props` defaults in
 * `src/components/{blocks,core,chrome,ui}/*.astro` using the TypeScript AST.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { SECTION_IMAGE_PROP_KEYS } from './image-reference.mjs';
import {
  ALL_SECTION_BLOCK_NAMES,
  HERO_SECTION_NAMES,
  STRUCTURAL_SECTION_NAMES,
} from './schema-rules.mjs';

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const MAX_BLOCKS_API_BYTES = 5120;

export const HERO_BLOCK_NAMES = HERO_SECTION_NAMES;
export { ALL_SECTION_BLOCK_NAMES, STRUCTURAL_SECTION_NAMES };

const HERO_NAMES = new Set(HERO_BLOCK_NAMES);

const SECTION_NAMES = new Set([
  'SectionComposer',
  ...STRUCTURAL_SECTION_NAMES,
]);

const SHOWCASE_NAMES = new Set();

const SHARED_SECTION_PROPS = new Set([
  'id',
  'locale',
  'surface',
  'backdrop',
  'spacing',
  'contained',
  'class',
]);
const HERO_WRAPPER_PROPS = new Set([
  'backdrop',
  'framedRails',
  'parallaxImage',
  'parallaxAlt',
  'parallaxSpeed',
  'parallaxOverlay',
  'topBanner',
  'showPreviewNav',
  'previewNavVariant',
  'previewBrand',
  'previewLinks',
  'previewCta',
  'compact',
]);

function extractFrontmatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return match ? match[1] : '';
}

function compactType(raw) {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/readonly\s+/g, '')
    .replace(/\s*\|\s*/g, '|')
    .replace(/(?:ContentImage|ImageMetadata)/g, 'Image')
    .replace(/Locale\s*\|\s*string/g, 'Locale')
    .trim();
}

function compactDefault(raw) {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (cleaned.length > 22) return '…';
  return cleaned;
}

export function extractPropsFromAstro(filePath) {
  const source = fs.readFileSync(filePath, 'utf-8');
  const frontmatter = extractFrontmatter(source);
  if (!frontmatter) return { props: [], defaults: {} };

  const sf = ts.createSourceFile(filePath, frontmatter, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const props = [];
  const defaults = {};

  function visit(node) {
    if (ts.isInterfaceDeclaration(node) && node.name.text === 'Props') {
      for (const member of node.members) {
        if (ts.isPropertySignature(member) && member.name) {
          const name = member.name.getText(sf);
          const optional = Boolean(member.questionToken);
          const typeText = member.type ? compactType(member.type.getText(sf)) : 'unknown';
          props.push({ name, optional, type: typeText });
        }
      }
    }

    if (ts.isVariableStatement(node)) {
      for (const decl of node.declarationList.declarations) {
        if (
          decl.initializer &&
          decl.initializer.getText(sf).replace(/\s+/g, ' ').includes('Astro.props') &&
          ts.isObjectBindingPattern(decl.name)
        ) {
          for (const el of decl.name.elements) {
            if (el.initializer) {
              const propName = (el.propertyName ?? el.name).getText(sf);
              defaults[propName] = compactDefault(el.initializer.getText(sf));
            }
          }
        }
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sf);

  const enriched = props.map((prop) => ({
    ...prop,
    defaultValue: defaults[prop.name],
  }));

  return { props: enriched, defaults };
}

function listAstroFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.astro'))
    .map((entry) => entry.name)
    .sort();
}

export function buildBlocksCatalog(rootDir = defaultRootDir) {
  const componentsDir = path.join(rootDir, 'src', 'components');
  const blocksDir = path.join(componentsDir, 'blocks');
  const coreDir = path.join(componentsDir, 'core');
  const chromeDir = path.join(componentsDir, 'chrome');
  const uiDir = path.join(componentsDir, 'ui');

  const sourceBuckets = [
    { dir: blocksDir, relPrefix: 'src/components/blocks' },
    { dir: coreDir, relPrefix: 'src/components/core' },
    { dir: chromeDir, relPrefix: 'src/components/chrome' },
  ];

  const uiFiles = listAstroFiles(uiDir);

  const catalog = {
    heroes: [],
    sections: [],
    showcases: [],
    chrome: [],
    core: [],
    ui: [],
  };

  for (const { dir, relPrefix } of sourceBuckets) {
    for (const file of listAstroFiles(dir)) {
      const name = file.replace(/\.astro$/, '');
      const relPath = `${relPrefix}/${file}`;
      const { props } = extractPropsFromAstro(path.join(dir, file));
      const entry = { name, path: relPath, props };

      if (relPrefix === 'src/components/chrome') catalog.chrome.push(entry);
      else if (HERO_NAMES.has(name)) catalog.heroes.push(entry);
      else if (SECTION_NAMES.has(name)) catalog.sections.push(entry);
      else if (SHOWCASE_NAMES.has(name)) catalog.showcases.push(entry);
      else catalog.core.push(entry);
    }
  }

  for (const file of uiFiles) {
    const name = file.replace(/\.astro$/, '');
    const relPath = `src/components/ui/${file}`;
    const { props } = extractPropsFromAstro(path.join(uiDir, file));
    catalog.ui.push({ name, path: relPath, props });
  }

  const byName = (a, b) => a.name.localeCompare(b.name);
  catalog.heroes.sort(byName);
  catalog.sections.sort(byName);
  catalog.showcases.sort(byName);
  catalog.chrome.sort(byName);
  catalog.core.sort(byName);
  catalog.ui.sort(byName);

  return catalog;
}

function formatCompactProp(prop) {
  const opt = prop.optional ? '?' : '';
  const type = prop.type
    .replace(/\s+/g, '')
    .replace(/Record<string,unknown>/g, 'obj')
    .replace(/readonly\s+/g, '');
  const shortType = type.length > 18 ? `${type.slice(0, 15)}…` : type;
  const def = prop.defaultValue !== undefined && prop.defaultValue !== '…' ? `=${prop.defaultValue}` : '';
  return `${prop.name}${opt}:${shortType}${def}`;
}

export const HERO_PRIORITY_PROPS = [
  'title',
  'titleLead',
  'titleAccent',
  'titleHighlight',
  'titleSecondary',
  'description',
  'eyebrow',
  'primaryCta',
  'secondaryCta',
  'image',
  'imageAlt',
];

export const TARGET_BLOCKS_API_BYTES = MAX_BLOCKS_API_BYTES - 1024;

function renderSectionLine(entry, maxProps = 8, typed = true, skipHeroWrapper = false, compact = false) {
  let filtered = entry.props.filter(
    (p) => !SHARED_SECTION_PROPS.has(p.name) && (!skipHeroWrapper || !HERO_WRAPPER_PROPS.has(p.name))
  );
  if (skipHeroWrapper) {
    filtered = [...filtered].sort((a, b) => {
      const ai = HERO_PRIORITY_PROPS.indexOf(a.name);
      const bi = HERO_PRIORITY_PROPS.indexOf(b.name);
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
      return 0;
    });
  }
  if (filtered.length === 0) return compact ? entry.name : `- \`${entry.name}\``;
  const shown = filtered
    .slice(0, maxProps)
    .map((p) => (typed ? formatCompactProp(p) : `${p.name}${p.optional ? '?' : ''}`));
  const more = filtered.length > maxProps ? `+${filtered.length - maxProps}` : '';
  if (compact) {
    return `${entry.name}: ${shown.join(',')}${more ? `,${more}` : ''}`;
  }
  return `- \`${entry.name}\`: ${shown.join(', ')}${more ? ` (${more})` : ''}`;
}

function renderPackedList(entries, { stripShared = false, maxProps = 3, compact = false } = {}) {
  return entries
    .map((entry) => {
      const filtered = stripShared
        ? entry.props.filter((p) => !SHARED_SECTION_PROPS.has(p.name))
        : entry.props;
      const shown = filtered.slice(0, maxProps).map((p) => `${p.name}${p.optional ? '?' : ''}`);
      const more = filtered.length > maxProps ? `+${filtered.length - maxProps}` : '';
      return shown.length
        ? `${entry.name}(${shown.join(',')}${more ? `,${more}` : ''})`
        : entry.name;
    })
    .join(compact ? ',' : ', ');
}

export function renderBlocksApiMarkdown(catalog) {
  const buildDoc = ({ heroMax, sectionMax, typed, packedMax, compact = false }) =>
    [
      '# BLOCKS-API',
      '',
      '> `npm run blocks:catalog`. Shared section props: `id?`,`locale?`,`surface?`(default|hero|surface|subtle),`backdrop?`,`spacing?`(sm|md|lg),`contained?`,`class?`.',
      '> Hero: `headingTag?`(h1|h2),`backdrop?`,`parallaxImage?`,`compact?`. Compose: `sections: [{block,props}]` or import-free MDX `<BlockName ... />`.',
      '',
      `## Heroes (${catalog.heroes.length})`,
      ...catalog.heroes.map((e) => renderSectionLine(e, heroMax, typed, true, compact)),
      '',
      `## Sections (${catalog.sections.length})`,
      ...catalog.sections.map((e) => renderSectionLine(e, sectionMax, typed, false, compact)),
      ...(catalog.showcases.length > 0
        ? [
            '',
            `## Showcases (${catalog.showcases.length})`,
            renderPackedList(catalog.showcases, { stripShared: true, maxProps: packedMax, compact }),
          ]
        : []),
      '',
      `## Chrome (${(catalog.chrome ?? []).length})`,
      renderPackedList(catalog.chrome ?? [], { stripShared: true, maxProps: packedMax, compact }),
      '',
      `## Core (${catalog.core.length})`,
      renderPackedList(catalog.core, { stripShared: true, maxProps: packedMax, compact }),
      '',
      `## UI (${catalog.ui.length})`,
      renderPackedList(catalog.ui, { stripShared: false, maxProps: packedMax, compact }),
      '',
    ].join('\n');

  const attempts = [
    { heroMax: 6, sectionMax: 6, typed: true, packedMax: 2, compact: true },
    { heroMax: 5, sectionMax: 5, typed: true, packedMax: 2, compact: true },
    { heroMax: 6, sectionMax: 5, typed: false, packedMax: 2, compact: true },
    { heroMax: 5, sectionMax: 5, typed: false, packedMax: 2, compact: true },
    { heroMax: 4, sectionMax: 4, typed: false, packedMax: 1, compact: true },
  ];

  // Prefer >1 KB headroom below MAX_BLOCKS_API_BYTES; fall back up to MAX_BLOCKS_API_BYTES if needed.
  for (const limit of [TARGET_BLOCKS_API_BYTES, MAX_BLOCKS_API_BYTES]) {
    for (const attempt of attempts) {
      const md = buildDoc(attempt);
      if (Buffer.byteLength(md, 'utf-8') < limit) {
        return md;
      }
    }
  }

  return buildDoc({ heroMax: 3, sectionMax: 3, typed: false, packedMax: 1, compact: true });
}

export function generateBlocksApi({ rootDir = defaultRootDir, check = false } = {}) {
  const catalog = buildBlocksCatalog(rootDir);
  const markdown = renderBlocksApiMarkdown(catalog);
  const bytes = Buffer.byteLength(markdown, 'utf-8');
  const outPath = path.join(rootDir, 'docs', 'BLOCKS-API.md');
  const existing = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf-8') : null;
  const changed = existing !== markdown;
  const overBudget = bytes >= MAX_BLOCKS_API_BYTES;

  if (!check && !overBudget && changed) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, markdown, 'utf-8');
  }

  return {
    outPath,
    bytes,
    overBudget,
    changed,
    counts: {
      heroes: catalog.heroes.length,
      sections: catalog.sections.length,
      showcases: catalog.showcases.length,
      chrome: catalog.chrome.length,
      core: catalog.core.length,
      ui: catalog.ui.length,
    },
    catalog,
    markdown,
  };
}

function parseModuleAst(filePath) {
  const source = fs.readFileSync(filePath, 'utf-8');
  const code = filePath.endsWith('.astro') ? extractFrontmatter(source) : source;
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const interfaces = new Map();
  const typeAliases = new Map();
  const imports = new Map();

  for (const stmt of sf.statements) {
    if (ts.isInterfaceDeclaration(stmt)) {
      interfaces.set(stmt.name.text, { node: stmt, sf });
    } else if (ts.isTypeAliasDeclaration(stmt)) {
      typeAliases.set(stmt.name.text, { node: stmt, sf });
    } else if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      const spec = stmt.moduleSpecifier.text;
      const clause = stmt.importClause;
      if (clause?.name) {
        imports.set(clause.name.text, { spec, importedName: 'default' });
      }
      if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const el of clause.namedBindings.elements) {
          const localName = el.name.text;
          const importedName = (el.propertyName ?? el.name).text;
          imports.set(localName, { spec, importedName });
        }
      }
    }
  }

  return { sf, interfaces, typeAliases, imports, filePath };
}

function resolveImportedFile(spec, currentFile, rootDir) {
  let baseCandidate = null;
  if (spec.startsWith('@/')) {
    const rel = spec.slice(2);
    const roots = rootDir === defaultRootDir ? [rootDir] : [rootDir, defaultRootDir];
    for (const r of roots) {
      for (const candidate of [
        path.join(r, 'src', rel),
        path.join(r, 'src', `${rel}.ts`),
        path.join(r, 'src', `${rel}.astro`),
        path.join(r, 'src', rel, 'index.ts'),
      ]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return candidate;
        }
      }
    }
    return null;
  }
  if (spec.startsWith('@client/')) {
    const rel = spec.slice(8);
    const roots = rootDir === defaultRootDir ? [rootDir] : [rootDir, defaultRootDir];
    for (const r of roots) {
      for (const candidate of [
        path.join(r, 'client', rel),
        path.join(r, 'client', `${rel}.ts`),
        path.join(r, 'client', `${rel}.astro`),
        path.join(r, 'client', rel, 'index.ts'),
      ]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return candidate;
        }
      }
    }
    return null;
  }
  if (spec.startsWith('.')) {
    baseCandidate = path.resolve(path.dirname(currentFile), spec);
    for (const candidate of [baseCandidate, `${baseCandidate}.ts`, `${baseCandidate}.astro`, path.join(baseCandidate, 'index.ts')]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
  }
  return null;
}

function unwrapTypeNode(node) {
  if (!node) return null;
  if (ts.isTypeOperatorNode(node) && node.operator === ts.SyntaxKind.ReadonlyKeyword) {
    return unwrapTypeNode(node.type);
  }
  if (ts.isParenthesizedTypeNode(node)) {
    return unwrapTypeNode(node.type);
  }
  if (ts.isUnionTypeNode(node)) {
    const nonNull = node.types.filter(
      (t) =>
        t.kind !== ts.SyntaxKind.NullKeyword &&
        t.kind !== ts.SyntaxKind.UndefinedKeyword &&
        !(ts.isLiteralTypeNode(t) && t.literal.kind === ts.SyntaxKind.NullKeyword)
    );
    if (nonNull.length === 1) return unwrapTypeNode(nonNull[0]);
  }
  return node;
}

function extractArrayElementTypeNode(typeNode) {
  const unwrapped = unwrapTypeNode(typeNode);
  if (!unwrapped) return null;
  if (ts.isArrayTypeNode(unwrapped)) {
    return unwrapTypeNode(unwrapped.elementType);
  }
  if (
    ts.isTypeReferenceNode(unwrapped) &&
    ['Array', 'ReadonlyArray'].includes(unwrapped.typeName.getText()) &&
    unwrapped.typeArguments?.length === 1
  ) {
    return unwrapTypeNode(unwrapped.typeArguments[0]);
  }
  return null;
}

function resolveTypeSymbol(typeName, mod, getMod, rootDir, depth = 0) {
  if (depth > 6 || !mod) return null;
  if (mod.interfaces.has(typeName)) {
    return { kind: 'interface', decl: mod.interfaces.get(typeName).node, mod };
  }
  if (mod.typeAliases.has(typeName)) {
    const alias = mod.typeAliases.get(typeName).node;
    return { kind: 'alias', decl: alias, mod };
  }
  if (mod.imports.has(typeName)) {
    const imp = mod.imports.get(typeName);
    const targetFile = resolveImportedFile(imp.spec, mod.filePath, rootDir);
    if (!targetFile) return null;
    return resolveTypeSymbol(imp.importedName, getMod(targetFile), getMod, rootDir, depth + 1);
  }
  return null;
}

function classifyFieldNode(propName, typeNode, mod, getMod, rootDir, depth = 0) {
  const unwrapped = unwrapTypeNode(typeNode);
  if (!unwrapped) return { kind: 'string' };
  const rawType = unwrapped.getText(mod.sf).replace(/\s+/g, ' ').trim();

  if (SECTION_IMAGE_PROP_KEYS.has(propName) || /\b(?:ContentImage|ImageMetadata)\b/.test(rawType)) {
    return { kind: 'string', isImage: true };
  }
  if (propName === 'icon' || propName.endsWith('Icon')) {
    return { kind: 'string', isIcon: true };
  }
  if (unwrapped.kind === ts.SyntaxKind.BooleanKeyword) {
    return { kind: 'boolean' };
  }
  if (unwrapped.kind === ts.SyntaxKind.NumberKeyword) {
    return { kind: 'number' };
  }
  if (unwrapped.kind === ts.SyntaxKind.StringKeyword) {
    return { kind: 'string' };
  }
  if (ts.isUnionTypeNode(unwrapped)) {
    const literals = unwrapped.types
      .filter((t) => ts.isLiteralTypeNode(t) && ts.isStringLiteral(t.literal))
      .map((t) => t.literal.text);
    if (literals.length > 0 && literals.length === unwrapped.types.length) {
      return { kind: 'enum', options: literals };
    }
    if (/\b(?:Date|string)\b/.test(rawType) && !rawType.includes('number') && !rawType.includes('boolean')) {
      return { kind: 'string' };
    }
  }

  const elemNode = extractArrayElementTypeNode(unwrapped);
  if (elemNode) {
    if (elemNode.kind === ts.SyntaxKind.StringKeyword) {
      return { kind: 'string[]' };
    }
    return { kind: 'json' };
  }

  if (depth < 2 && ts.isTypeReferenceNode(unwrapped)) {
    const symName = unwrapped.typeName.getText(mod.sf);
    const resolved = resolveTypeSymbol(symName, mod, getMod, rootDir, 0);
    if (resolved?.kind === 'interface') {
      const subFields = buildFieldsFromInterface(resolved.decl, resolved.mod, getMod, rootDir, depth + 1);
      return { kind: 'object', fields: subFields };
    }
    if (resolved?.kind === 'alias') {
      return classifyFieldNode(propName, resolved.decl.type, resolved.mod, getMod, rootDir, depth + 1);
    }
  }

  if (depth < 2 && ts.isTypeLiteralNode(unwrapped)) {
    const subFields = buildFieldsFromInterface(unwrapped, mod, getMod, rootDir, depth + 1);
    return { kind: 'object', fields: subFields };
  }

  return { kind: 'string' };
}

function buildFieldsFromInterface(node, mod, getMod, rootDir, depth = 0) {
  const fields = [];
  for (const member of node.members || []) {
    if (!ts.isPropertySignature(member) || !member.name) continue;
    const name = member.name.getText(mod.sf);
    const optional = Boolean(member.questionToken);
    const meta = classifyFieldNode(name, member.type, mod, getMod, rootDir, depth);
    fields.push({ name, optional, ...meta });
  }
  return fields;
}

function findComponentAstroPath(blockName, rootDir) {
  const subdirs = ['blocks', 'core', 'chrome', 'ui'];
  for (const baseRoot of [rootDir, defaultRootDir]) {
    for (const sub of subdirs) {
      const candidate = path.join(baseRoot, 'src', 'components', sub, `${blockName}.astro`);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
  }
  return null;
}

function extractArraySchemasForModule(mod, getMod, rootDir) {
  const propsEntry = mod.interfaces.get('Props');
  if (!propsEntry) return {};

  const blockSchemas = {};
  for (const member of propsEntry.node.members) {
    if (!ts.isPropertySignature(member) || !member.name || !member.type) continue;
    const propName = member.name.getText(mod.sf);
    let elemNode = extractArrayElementTypeNode(member.type);
    if (!elemNode) continue;

    let curMod = mod;
    for (let hop = 0; hop < 4 && elemNode && ts.isTypeReferenceNode(elemNode); hop++) {
      const refName = elemNode.typeName.getText(curMod.sf);
      const resolved = resolveTypeSymbol(refName, curMod, getMod, rootDir, 0);
      if (!resolved) break;
      if (resolved.kind === 'interface') {
        blockSchemas[propName] = {
          kind: 'object[]',
          fields: buildFieldsFromInterface(resolved.decl, resolved.mod, getMod, rootDir, 0),
        };
        elemNode = null;
        break;
      }
      curMod = resolved.mod;
      elemNode = unwrapTypeNode(resolved.decl.type);
    }

    if (!blockSchemas[propName] && elemNode) {
      if (elemNode.kind === ts.SyntaxKind.StringKeyword) {
        blockSchemas[propName] = { kind: 'string[]' };
      } else if (ts.isTypeLiteralNode(elemNode)) {
        blockSchemas[propName] = {
          kind: 'object[]',
          fields: buildFieldsFromInterface(elemNode, curMod, getMod, rootDir, 0),
        };
      }
    }
  }

  return blockSchemas;
}

export function extractSectionArraySchemas(rootDir = defaultRootDir) {
  const modCache = new Map();
  const getMod = (filePath) => {
    if (!modCache.has(filePath)) {
      modCache.set(filePath, parseModuleAst(filePath));
    }
    return modCache.get(filePath);
  };

  const schemas = {};
  for (const blockName of ALL_SECTION_BLOCK_NAMES) {
    const compPath = findComponentAstroPath(blockName, rootDir);
    if (!compPath) continue;

    const blockSchemas = extractArraySchemasForModule(getMod(compPath), getMod, rootDir);
    if (Object.keys(blockSchemas).length > 0) {
      schemas[blockName] = blockSchemas;
    }
  }

  return schemas;
}

/**
 * Inspects `client/blocks/index.ts` and extracts typed `Props` + `arraySchemas`
 * for any client-registered `.astro` components so Dev Studio renders real form
 * inputs instead of empty prop placeholders.
 */
export function extractClientBlockSchemas(rootDir = defaultRootDir) {
  const indexFile = path.join(rootDir, 'client', 'blocks', 'index.ts');
  if (!fs.existsSync(indexFile)) return {};

  const modCache = new Map();
  const getMod = (filePath) => {
    if (!modCache.has(filePath)) {
      modCache.set(filePath, parseModuleAst(filePath));
    }
    return modCache.get(filePath);
  };

  const indexMod = getMod(indexFile);
  const blockVarBindings = new Map();

  function recordObjBindings(objLiteral) {
    for (const prop of objLiteral.properties) {
      if (ts.isShorthandPropertyAssignment(prop)) {
        blockVarBindings.set(prop.name.text, prop.name.text);
      } else if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.initializer)) {
        const key = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)
          ? prop.name.text
          : null;
        if (key) blockVarBindings.set(key, prop.initializer.text);
      }
    }
  }

  for (const stmt of indexMod.sf.statements) {
    if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (
          ts.isIdentifier(decl.name) &&
          decl.name.text === 'CLIENT_BLOCKS' &&
          decl.initializer &&
          ts.isObjectLiteralExpression(decl.initializer)
        ) {
          recordObjBindings(decl.initializer);
        }
      }
    } else if (
      ts.isExpressionStatement(stmt) &&
      ts.isBinaryExpression(stmt.expression) &&
      stmt.expression.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isIdentifier(stmt.expression.right)
    ) {
      const lhs = stmt.expression.left;
      if (
        ts.isPropertyAccessExpression(lhs) &&
        ts.isIdentifier(lhs.expression) &&
        lhs.expression.text === 'CLIENT_BLOCKS'
      ) {
        blockVarBindings.set(lhs.name.text, stmt.expression.right.text);
      } else if (
        ts.isElementAccessExpression(lhs) &&
        ts.isIdentifier(lhs.expression) &&
        lhs.expression.text === 'CLIENT_BLOCKS' &&
        ts.isStringLiteral(lhs.argumentExpression)
      ) {
        blockVarBindings.set(lhs.argumentExpression.text, stmt.expression.right.text);
      }
    }
  }

  const out = {};
  for (const [blockName, varName] of blockVarBindings.entries()) {
    const imp = indexMod.imports.get(varName);
    if (!imp) continue;
    const compPath = resolveImportedFile(imp.spec, indexFile, rootDir);
    if (!compPath || !compPath.endsWith('.astro') || !fs.existsSync(compPath)) continue;
    const { props } = extractPropsFromAstro(compPath);
    const arraySchemas = extractArraySchemasForModule(getMod(compPath), getMod, rootDir);
    out[blockName] = { props, arraySchemas };
  }

  return out;
}

export function extractSectionDetailedSchemas(rootDir = defaultRootDir) {
  const modCache = new Map();
  const getMod = (filePath) => {
    if (!modCache.has(filePath)) {
      modCache.set(filePath, parseModuleAst(filePath));
    }
    return modCache.get(filePath);
  };

  const targetNames = [...ALL_SECTION_BLOCK_NAMES, ...SHOWCASE_NAMES, 'CollectionBrowser'];
  const details = {};

  for (const blockName of targetNames) {
    const compPath = findComponentAstroPath(blockName, rootDir);
    if (!compPath) continue;

    const mod = getMod(compPath);
    const propsEntry = mod.interfaces.get('Props');
    if (!propsEntry) continue;

    const nested = {};
    for (const member of propsEntry.node.members) {
      if (!ts.isPropertySignature(member) || !member.name || !member.type) continue;
      const propName = member.name.getText(mod.sf);
      if (SHARED_SECTION_PROPS.has(propName) || HERO_WRAPPER_PROPS.has(propName) || propName === 'headingTag') {
        continue;
      }

      const arrElem = extractArrayElementTypeNode(member.type);
      if (arrElem) {
        let curMod = mod;
        let elemNode = arrElem;
        let resolvedObj = null;
        for (let hop = 0; hop < 4 && elemNode && ts.isTypeReferenceNode(elemNode); hop++) {
          const refName = elemNode.typeName.getText(curMod.sf);
          const resolved = resolveTypeSymbol(refName, curMod, getMod, rootDir, 0);
          if (!resolved) break;
          if (resolved.kind === 'interface') {
            resolvedObj = {
              kind: 'object[]',
              fields: buildFieldsFromInterface(resolved.decl, resolved.mod, getMod, rootDir, 0),
            };
            break;
          }
          curMod = resolved.mod;
          elemNode = unwrapTypeNode(resolved.decl.type);
        }
        if (!resolvedObj && elemNode && ts.isTypeLiteralNode(elemNode)) {
          resolvedObj = {
            kind: 'object[]',
            fields: buildFieldsFromInterface(elemNode, curMod, getMod, rootDir, 0),
          };
        }
        if (resolvedObj) {
          nested[propName] = resolvedObj;
        }
        continue;
      }

      const classified = classifyFieldNode(propName, member.type, mod, getMod, rootDir, 0);
      if (classified.kind === 'object' && Array.isArray(classified.fields) && classified.fields.length > 0) {
        nested[propName] = classified;
      }
    }

    details[blockName] = nested;
  }

  return details;
}

export const CLIENT_SECTION_SUMMARIES = {
  LandingHeroSplit: 'Two-column hero with headline, CTAs, optional inline subscribe, feature strip, and media.',
  HeroCenteredEditorial: 'Centered editorial hero with optional feature cards, partner strip, and bottom showcase image.',
  HeroDashboardShowcase: 'Product/SaaS hero featuring a framed dashboard screenshot, live status bar, and KPI strip.',
  HeroCommandCli: 'Developer/technical hero with tabbed CLI command snippets and metadata pills.',
  HeroInteractivePrompt: 'Centered prompt/search/newsletter hero with stack tabs and suggestion chips.',
  HeroProofMarquee: 'Social-proof hero with avatar stack, star summary, and auto-scrolling partner marquee.',
  HeroFloatingOrbSplit: 'Split hero with orbital photo frame, floating feature/progress cards, and partner bar.',
  HomeHero: 'High-contrast hero band with kicker pill, accent headline, primary/secondary CTAs, and 3 proof highlights.',
  AboutSplitSection: 'Two-column story/about split with highlights checklist, stat tiles, CTAs, and media.',
  AuthFormCard: 'Sign-in / sign-up UI card (for client auth integration or interactive preview).',
  BentoCapabilities: 'Asymmetric numbered bento grid highlighting core product or service capabilities.',
  BentoGrid: 'Asymmetric 5-card feature showcase grid with metric orbital, radar icon, sparkline, chart window, and workflow stack.',
  CarouselSection: 'Multi-slide Embla carousel with badge, image, description, and optional slide CTA.',
  ComparisonTable: 'Feature-by-plan comparison matrix supporting boolean ticks and text cells.',
  ContactSplitSection: 'Split inquiry section pairing direct contact channels + lazy map with ContactForm.',
  CtaBanner: 'High-contrast conversion banner with eyebrow, headline, description, and dual CTAs.',
  FaqAccordion: 'Expandable FAQ list with optional FAQPage JSON-LD schema output (`emitSchema: true`).',
  FeatureCardGrid: '2/3/4-column card grid supporting icons or images, badges, tags, and card links.',
  FeatureTabsSection: 'Accessible tab switcher pairing tabbed navigation with rich detail panels and imagery.',
  ImageGallerySection: 'Filterable image gallery grid with built-in native `<dialog>` lightbox.',
  LatestPostsCarousel: 'Embla carousel of latest published blog posts with optional category filter and View All CTA.',
  LatestPostsSection: 'Auto-pulls latest published blog posts (or renders explicit `items` overrides).',
  NewsletterBanner: 'Email subscription band wired to `api.provider` with Turnstile and `redirectTo` support.',
  ParallaxSection: 'Full-width or card-framed ChronoTrig parallax image band with overlay and CTAs.',
  PartnerLogos: 'Client/partner logo strip supporting images or Tabler icons in 4–6 columns.',
  PricingSection: 'Pricing tiers grid with optional monthly/annual billing toggle and featured tier highlight.',
  ProcessSteps: 'Step-by-step workflow in `cards` or `timeline` layout with optional bottom CTA.',
  ProductShowcaseGrid: 'Filterable product/catalog grid emitting Product/Offer JSON-LD (`IRT` -> `IRR` x10).',
  PromoBanner: 'Compact inline promotional strip with badge, icon, message, and optional dismiss toggle.',
  ProofStatsRow: 'Key metrics/KPIs strip using locale-aware number formatting (`count` or `value`).',
  SwipeableTabs: 'Touch-swipeable Embla tabs with pill or underline navigation, bullet highlights, CTAs, and imagery.',
  TeamSection: 'Team member cards with role, bio, avatar photo, and social links.',
  TestimonialGrid: 'Customer quotes grid with star ratings, company/role, and optional avatars.',
  TestimonialMarquee: 'Continuous single- or dual-row auto-scrolling testimonial marquee powered by Embla AutoScroll.',
};

export const CLIENT_SECTION_YAML_EXAMPLES = {
  LandingHeroSplit: `  - block: LandingHeroSplit
    props:
      eyebrow: "Trusted Engineering"
      title: "Precision Industrial"
      titleAccent: "Automation"
      description: "Turnkey control systems built for reliability."
      primaryCta: { label: "Request Quote", href: "/contact/" }
      secondaryCta: { label: "Our Work", href: "/projects/" }
      image: "src/assets/uploads/hero.jpg"
      imageAlt: "Industrial control facility"
      featuresRow:
        - { icon: "shield", label: "ISO Certified" }
        - { icon: "bolt", label: "Fast Delivery" }`,
  HeroCenteredEditorial: `  - block: HeroCenteredEditorial
    props:
      eyebrow: "Modern Advisory"
      titleLead: "Clarity for Complex"
      titleAccent: "Decisions"
      description: "Strategic consulting for growing enterprises."
      primaryCta: { label: "Book Consultation", href: "/contact/" }
      bottomImage: "src/assets/uploads/overview.jpg"
      bottomImageAlt: "Advisory workshop"
      featureCards:
        - { icon: "compass", title: "Roadmaps", description: "Clear quarterly milestones" }`,
  HeroDashboardShowcase: `  - block: HeroDashboardShowcase
    props:
      badge: "v2.0 Platform"
      titleLead: "Real-Time Fleet"
      titleAccent: "Telemetry"
      description: "Monitor operations across every site from one console."
      primaryCta: { label: "Start Trial", href: "/pricing/" }
      windowTitle: "operations.example.com"
      statusText: "99.98% Uptime"
      image: "src/assets/uploads/dashboard.jpg"
      imageAlt: "Operations dashboard preview"
      stats:
        - { label: "Active Nodes", value: "1,420", accent: true }
        - { label: "Avg Latency", value: "18ms" }`,
  HeroCommandCli: `  - block: HeroCommandCli
    props:
      eyebrow: "Developer Platform"
      titleLead: "Deploy Static Edge"
      titleAccent: "In Seconds"
      description: "Zero-config CLI workflow for global teams."
      commands:
        - { label: "npm", command: "npx create-client-app@latest" }
      primaryCta: { label: "Get Started", href: "/contact/" }
      metaItems: ["MIT Licensed", "Zero Runtime Deps"]`,
  HeroInteractivePrompt: `  - block: HeroInteractivePrompt
    props:
      mode: "newsletter"
      badge: "Early Access"
      title: "Stay Ahead of Industry Shifts"
      description: "Monthly engineering notes and benchmarks."
      placeholder: "you@company.com"
      submitLabel: "Join List"
      chips: ["Architecture", "Compliance", "Benchmarks"]`,
  HeroProofMarquee: `  - block: HeroProofMarquee
    props:
      badge: "Rated 4.9/5"
      titleLead: "Trusted by Leading"
      titleAccent: "Manufacturers"
      description: "Delivering verified quality across 14 countries."
      primaryCta: { label: "Explore Cases", href: "/projects/" }
      marqueeLabel: "Selected Partners"
      partners:
        - { name: "Bavaria Precision", tag: "ISO 9001", icon: "award" }
        - { name: "Rhine Logistics", tag: "EMS", icon: "building" }`,
  HeroFloatingOrbSplit: `  - block: HeroFloatingOrbSplit
    props:
      rating: 5
      eyebrow: "Specialist Care"
      titleLead: "Digital Dental"
      titleHighlight: "Diagnostics"
      description: "Same-day 3D imaging and treatment planning."
      primaryCta: { label: "Book Visit", href: "/contact/" }
      image: "src/assets/uploads/clinic.jpg"
      imageAlt: "Modern dental clinic"
      topCard: { icon: "shield", eyebrow: "Sterilization", title: "Class-B Autoclave" }
      progressCard: { title: "Patient Satisfaction", label: "Verified Reviews", percent: 98 }`,
  HomeHero: `  - block: HomeHero
    props:
      eyebrow: "Trusted Engineering"
      titleLead: "Modern"
      titleAccent: "Infrastructure"
      description: "High-speed static delivery built for global multilingual teams."
      primaryCta: { label: "Get Started", href: "/contact/" }
      secondaryCta: { label: "Read Journal", href: "/blog/" }
      highlights:
        - { icon: "shield", title: "ISO Certified", description: "Audit-ready documentation included." }
        - { icon: "bolt", title: "Static Speed", description: "Zero runtime database latency." }`,
  AboutSplitSection: `  - block: AboutSplitSection
    props:
      surface: "surface"
      eyebrow: "About Us"
      heading: "Built on Measurable Standards"
      description: "Over 15 years delivering audited systems."
      highlights: ["Dedicated project lead", "Full bilingual documentation"]
      stats:
        - { count: 15, suffix: "+", label: "Years Active" }
        - { count: 240, suffix: "+", label: "Projects Delivered" }
      image: "src/assets/uploads/team.jpg"
      imageAlt: "Engineering team"`,
  AuthFormCard: `  - block: AuthFormCard
    props:
      surface: "surface"
      eyebrow: "Client Portal"
      heading: "Sign In to Your Workspace"
      mode: "login"
      allowModeSwitch: true
      showSocialButtons: false`,
  BentoCapabilities: `  - block: BentoCapabilities
    props:
      eyebrow: "Capabilities"
      heading: "Core Platform Pillars"
      items:
        - { icon: "shield", title: "Audit Ready", description: "Traceable logs by default", wide: true }
        - { icon: "bolt", title: "Low Latency", description: "Sub-50ms edge delivery" }`,
  BentoGrid: `  - block: BentoGrid
    props:
      layout: "classic"
      variant: "elevated"
      eyebrow: "Architecture"
      heading: "Built for Measurable Uptime"
      cards:
        - { slot: "metric", metric: "99.9%", title: "Audit Pass Rate", badge: "Verified" }
        - { slot: "security", title: "Strict Isolation", description: "Defense-in-depth defaults.", icon: "shield" }
        - { slot: "speed", title: "Instant TTFB", description: "Pre-rendered HTML on global edge.", icon: "bolt" }
        - { slot: "analytics", title: "Live Telemetry", description: "Track conversion and speed budgets.", icon: "sparkles" }
        - { slot: "collaboration", title: "Multilingual CMS", description: "Symmetrical editorial workflows.", icon: "users" }`,
  CarouselSection: `  - block: CarouselSection
    props:
      eyebrow: "Highlights"
      heading: "Facility Tour"
      slides:
        - { badge: "Lab 01", title: "Testing Bay", description: "Automated load verification.", image: "src/assets/uploads/lab.jpg", imageAlt: "Testing bay" }`,
  ComparisonTable: `  - block: ComparisonTable
    props:
      eyebrow: "Compare Plans"
      heading: "Service Tiers"
      featureColumnLabel: "Capability"
      columns:
        - { label: "Standard" }
        - { label: "Enterprise", featured: true }
      rows:
        - { feature: "SLA Response", values: ["24h", "2h Priority"] }
        - { feature: "Dedicated Auditor", values: [false, true] }`,
  ContactSplitSection: `  - block: ContactSplitSection
    props:
      eyebrow: "Get in Touch"
      heading: "Speak With Our Team"
      showQuickActions: true
      showMap: true
      channels:
        - { icon: "mail", label: "Email", value: "hello@client.com", href: "mailto:hello@client.com" }`,
  CtaBanner: `  - block: CtaBanner
    props:
      surface: "hero"
      eyebrow: "Ready to Start?"
      title: "Schedule Your Initial Assessment"
      description: "Receive a tailored scope and timeline within 48 hours."
      primaryCta: { label: "Contact Us", href: "/contact/" }`,
  FaqAccordion: `  - block: FaqAccordion
    props:
      eyebrow: "FAQ"
      heading: "Common Questions"
      openFirst: true
      emitSchema: true
      items:
        - { question: "How long does onboarding take?", answer: "Typically 2 to 4 weeks depending on scope." }`,
  FeatureCardGrid: `  - block: FeatureCardGrid
    props:
      surface: "surface"
      eyebrow: "Services"
      heading: "What We Deliver"
      columns: 3
      items:
        - { icon: "layers", title: "System Design", description: "End-to-end architecture.", tags: ["CAD", "QA"] }
        - { icon: "rocket", title: "Commissioning", description: "On-site deployment support." }`,
  FeatureTabsSection: `  - block: FeatureTabsSection
    props:
      eyebrow: "Workflow"
      heading: "Explore Modules"
      variant: "pills"
      tabs:
        - { label: "Planning", icon: "compass", title: "Structured Discovery", description: "Clear scope definition.", highlights: ["Site audit", "Risk matrix"] }`,
  ImageGallerySection: `  - block: ImageGallerySection
    props:
      surface: "surface"
      eyebrow: "Gallery"
      heading: "Selected Installations"
      columns: 3
      enableFilter: true
      enableLightbox: true
      items:
        - { title: "Munich Plant", category: "Industrial", image: "src/assets/uploads/plant.jpg", alt: "Munich plant" }`,
  LatestPostsCarousel: `  - block: LatestPostsCarousel
    props:
      eyebrow: "Journal"
      heading: "Recent Highlights"
      limit: 6
      viewAllHref: "/blog/"
      viewAllLabel: "All Articles"`,
  LatestPostsSection: `  - block: LatestPostsSection
    props:
      eyebrow: "Journal"
      heading: "Latest Insights"
      limit: 3
      viewAllHref: "/blog/"
      viewAllLabel: "All Articles"`,
  NewsletterBanner: `  - block: NewsletterBanner
    props:
      surface: "surface"
      eyebrow: "Newsletter"
      title: "Quarterly Technical Briefings"
      subtitle: "No spam — only release notes and case studies."`,
  ParallaxSection: `  - block: ParallaxSection
    props:
      variant: "full"
      height: "md"
      image: "src/assets/uploads/facility.jpg"
      imageAlt: "Production floor"
      title: "Engineered for Longevity"
      primaryCta: { label: "See Projects", href: "/projects/" }`,
  PartnerLogos: `  - block: PartnerLogos
    props:
      surface: "subtle"
      eyebrow: "Partners"
      heading: "Accredited Across Industries"
      columns: 4
      items:
        - { name: "EuroCert", tagline: "Auditing", icon: "shield" }
        - { name: "NordicGrid", tagline: "Energy", icon: "bolt" }`,
  PricingSection: `  - block: PricingSection
    props:
      eyebrow: "Pricing"
      heading: "Transparent Retainers"
      billingToggle: true
      tiers:
        - name: "Starter"
          price: "$1,200"
          annualPrice: "$990"
          period: "/mo"
          features: ["Monthly audit", "Email support"]
          cta: { label: "Choose Starter", href: "/contact/" }
        - name: "Growth"
          price: "$2,800"
          annualPrice: "$2,400"
          period: "/mo"
          featured: true
          badge: "Popular"
          features: ["Weekly sync", "Priority SLA"]
          cta: { label: "Choose Growth", href: "/contact/" }`,
  ProcessSteps: `  - block: ProcessSteps
    props:
      surface: "surface"
      eyebrow: "Methodology"
      heading: "How We Work"
      variant: "cards"
      steps:
        - { stepLabel: "01", icon: "compass", title: "Audit", description: "Assess current requirements." }
        - { stepLabel: "02", icon: "rocket", title: "Launch", description: "Deploy and verify quality." }`,
  ProductShowcaseGrid: `  - block: ProductShowcaseGrid
    props:
      eyebrow: "Catalog"
      heading: "Featured Equipment"
      columns: 3
      priceCurrency: "USD"
      emitSchema: true
      items:
        - title: "Sensor Unit X1"
          description: "IP67 industrial telemetry node."
          category: "Sensors"
          price: 450
          availability: "InStock"
          image: "src/assets/uploads/sensor.jpg"
          alt: "Sensor Unit X1"`,
  PromoBanner: `  - block: PromoBanner
    props:
      variant: "hero"
      badge: "New"
      icon: "sparkles"
      message: "2026 Compliance Audit Slots Now Open"
      cta: { label: "Reserve", href: "/contact/" }`,
  ProofStatsRow: `  - block: ProofStatsRow
    props:
      surface: "surface"
      eyebrow: "Track Record"
      items:
        - { count: 99, suffix: "%", label: "On-Time Delivery" }
        - { value: "ISO 9001", label: "Certified Quality" }`,
  SwipeableTabs: `  - block: SwipeableTabs
    props:
      eyebrow: "Platform"
      heading: "Swipeable Workflows"
      variant: "pills"
      tabs:
        - { label: "Audit", icon: "shield", title: "Automated QA Checks", description: "Verify links, SEO, and accessibility before deploy.", highlights: ["Zero broken links", "WCAG checks"] }
        - { label: "Deploy", icon: "rocket", title: "Global Edge Output", description: "Pure static output deployable anywhere.", highlights: ["Pagefind search", "Precompressed HTML"] }`,
  TeamSection: `  - block: TeamSection
    props:
      eyebrow: "Leadership"
      heading: "Meet the Principals"
      members:
        - { name: "Sara Rahimi", role: "Lead Architect", bio: "12 years in enterprise systems.", avatar: "src/assets/uploads/sara.jpg", avatarAlt: "Sara Rahimi" }`,
  TestimonialGrid: `  - block: TestimonialGrid
    props:
      eyebrow: "Testimonials"
      heading: "What Clients Say"
      items:
        - { quote: "Delivered ahead of schedule with zero defects.", author: "M. Weber", role: "CTO", company: "Bavaria Precision", rating: 5 }`,
  TestimonialMarquee: `  - block: TestimonialMarquee
    props:
      eyebrow: "Customer Proof"
      heading: "Trusted Across Industries"
      speed: 0.9
      direction: "start"
      items:
        - { quote: "Passed compliance audit on the first submission.", author: "Dr. H. Becker", role: "QA Director", rating: 5 }
      secondaryItems:
        - { quote: "Sub-second page transitions in both English and German.", author: "L. Weber", role: "Head of Digital", rating: 5 }`,
};

const SHARED_NESTED_FIELD_SIGNATURES = new Set([
  'label|href|icon|variant|external',
  'label|href|icon|external',
  'badge|badgeVariant|label|href|ctaLabel|pulse',
  'badge|label|href|badgeVariant',
  'name|image|alt',
  'icon|name|tag',
]);

function isSharedNestedShape(schema) {
  if (!schema?.fields?.length) return false;
  const sig = schema.fields.map((f) => f.name).join('|');
  return SHARED_NESTED_FIELD_SIGNATURES.has(sig);
}

function formatFieldInline(field) {
  const opt = field.optional ? '?' : '';
  let t = field.kind;
  if (field.kind === 'enum' && Array.isArray(field.options)) {
    t = field.options.map((o) => `'${o}'`).join('|');
  } else if (field.kind === 'object' && Array.isArray(field.fields)) {
    const subSig = field.fields.map((f) => f.name).join('|');
    if (subSig === 'label|href|icon|external') {
      t = 'ActionLink';
    } else if (subSig === 'label|href|icon|variant|external') {
      t = 'HeroCtaAction';
    } else {
      t = `{ ${field.fields.map((sub) => formatFieldInline(sub)).join(', ')} }`;
    }
  }
  const tag = field.isImage ? ' (image)' : field.isIcon ? ' (icon)' : '';
  return `\`${field.name}${opt}\`: \`${t}\`${tag}`;
}

const CLIENT_PUBLIC_UI_PRIMITIVES = new Set([
  'Button',
  'IconButton',
  'Icon',
  'ResponsiveImage',
  'Card',
  'UiBadge',
  'SectionHeader',
  'UiAlert',
]);

function compactClientPropType(rawType) {
  return rawType.replace(/\|null\b/g, '').trim();
}

function renderClientBlockSection(entry, detailedSchemas, { skipHeroWrapper = false } = {}) {
  const lines = [];
  lines.push(`### ${entry.name}`);
  const summary = CLIENT_SECTION_SUMMARIES[entry.name];
  if (summary) lines.push(summary);

  const ownProps = entry.props.filter(
    (p) =>
      !SHARED_SECTION_PROPS.has(p.name) &&
      (!skipHeroWrapper || !HERO_WRAPPER_PROPS.has(p.name))
  );

  if (ownProps.length > 0) {
    const propStr = ownProps
      .map((p) => {
        const opt = p.optional ? '?' : '';
        const cleanType = compactClientPropType(p.type);
        const def =
          p.defaultValue !== undefined &&
          p.defaultValue !== '…' &&
          p.defaultValue !== 'null' &&
          p.defaultValue !== "''"
            ? ` = ${p.defaultValue}`
            : '';
        return `\`${p.name}${opt}: ${cleanType}${def}\``;
      })
      .join(', ');
    lines.push(`- **Props**: ${propStr}`);
  }

  const nested = detailedSchemas[entry.name] || {};
  for (const [propName, schema] of Object.entries(nested)) {
    if (schema.fields?.length && !isSharedNestedShape(schema)) {
      lines.push(`- **\`${propName}\` items**: ${schema.fields.map((f) => formatFieldInline(f)).join(' · ')}`);
    }
  }

  const example = CLIENT_SECTION_YAML_EXAMPLES[entry.name];
  if (example) {
    lines.push('```yaml');
    lines.push(example);
    lines.push('```');
  }
  lines.push('');
  return lines.join('\n');
}

export function renderClientBlocksReferenceMarkdown(catalog, detailedSchemas) {
  const lines = [];
  lines.push('# Client Blocks Reference');
  lines.push('');
  lines.push('> Auto-generated from block `Props` (`npm run blocks:catalog`). Use inside `ui.homeSections` (`client/config.json`), frontmatter `sections:`, **or directly as import-free MDX JSX (`<BlockName ... />`)** — **do NOT read `src/components/` source files**.');
  lines.push('');
  lines.push('## Shared Conventions');
  lines.push('');
  lines.push(
    `- **Self-Injecting MDX Authoring (Zero Imports)**: Every ${ALL_SECTION_BLOCK_NAMES.length} built-in block, \`CLIENT_BLOCKS\`, \`<PageSection>\`, \`<CollectionBrowser />\`, and public UI primitive is auto-injected into \`.mdx\` pages. Write \`<FeatureCardGrid surface="surface" items={[...]} />\` directly without \`import\` lines or repetitive \`locale\` props — \`locale\`, sequential \`<h1>\`/\`<h2>\`, \`"src/assets/..."\`/\`./\` WebP optimization, and first-Hero \`<head>\` preload apply automatically. Studio (\`/__studio/\`) syncs cleanly between YAML \`sections:\` and clean MDX.`
  );
  lines.push(`- **Section Props (all ${ALL_SECTION_BLOCK_NAMES.length} blocks)**: \`id?: string\`, \`locale?: Locale\`, \`surface?: "default" | "hero" | "surface" | "subtle"\`, \`backdrop?: "glow" | "grid" | "dots" | "orbital" | "wash" | "noise" | "net" | "aurora" | "stripes" | "spotlight" | "none"\`, \`spacing?: "sm" | "md" | "lg"\`, \`contained?: boolean\`, \`class?: string\`. Alternate \`"default"\` with \`"surface"\`/\`"subtle"\` across adjacent sections. Optional copy/CTA props also accept \`null\` to suppress fallback text.`);
  lines.push(`- **Hero Props (all ${HERO_SECTION_NAMES.length} Heroes)**: \`headingTag?: "h1" | "h2"\` (default \`"h1"\`), \`backdrop?: "glow" | "grid" | "dots" | "orbital" | "wash" | "noise" | "net" | "aurora" | "stripes" | "spotlight" | "none"\`, \`framedRails?: "none" | "dashed" | "solid"\`, \`parallaxImage?: Image\`, \`parallaxAlt?: string\`, \`parallaxSpeed?: "subtle" | "medium" | "deep"\`, \`parallaxOverlay?: "hero" | "gradient" | "dark" | "subtle"\`, \`topBanner?: { badge?, label, href?, ctaLabel? }\`, \`showPreviewNav?: boolean\`, \`previewNavVariant?: "minimal" | "pill"\`, \`previewBrand?: string\`, \`previewLinks?: { label, href }[]\`, \`previewCta?: HeroCtaAction\`, \`compact?: boolean\`. First Hero emits \`<h1>\` automatically; subsequent Heroes emit \`<h2>\` (or override manually via \`headingTag: "h2"\`).`);
  lines.push('- **Collection & Page Top Heroes**: Configure per-collection index/entry heroes in `client/config.json` -> `content.types.<key>.hero.{index,entry}` (`mode`: `"default"|"minimal"|"split"|"none"`, `background`: `"image-blur"|"image"|"backdrop"|"none"`, `backdrop`, `surface`, `overlay`, `image`) or override per page/entry via frontmatter (`hero`, `heroBackground`, `heroBackdrop`, `heroSurface`, `heroOverlay`).');
  lines.push('- **Object Shapes**: `HeroCtaAction` (`{ label, href, icon?, variant?: "primary"|"secondary"|"outline"|"ghost", external? }`), `ActionLink` / `CtaAction` / `AboutCtaAction` / `ParallaxAction` / `ProcessCta` / `PromoBannerCta` (`{ label, href, icon?, external? }`), `HeroAnnouncement` (`{ badge?, badgeVariant?: "primary"|"accent"|"success"|"neutral", label, href?, ctaLabel?, pulse? }`), `AvatarItem` (`{ name, image?, alt? }`), `HeroPartnerPill` (`{ icon?, name, tag? }`).');
  lines.push('- **Images**: Store assets in `src/assets/` (`"src/assets/uploads/..."`, `"src/assets/content/..."`) or beside the `.mdx` file (`"./photo.jpg"`) for automatic WebP optimization.');
  lines.push('');

  lines.push(`## Hero Sections (${catalog.heroes.length})`);
  lines.push('');
  for (const hero of catalog.heroes) {
    lines.push(renderClientBlockSection(hero, detailedSchemas, { skipHeroWrapper: true }));
  }

  const structuralSections = catalog.sections.filter((s) => s.name !== 'SectionComposer');
  lines.push(`## Structural Sections (${structuralSections.length})`);
  lines.push('');
  for (const section of structuralSections) {
    lines.push(renderClientBlockSection(section, detailedSchemas));
  }

  const collectionBrowser = catalog.core.find((c) => c.name === 'CollectionBrowser');
  if (collectionBrowser) {
    lines.push('## Schema-Driven Listing (`CollectionBrowser`)');
    lines.push('');
    lines.push('Embed any enabled collection (`blog`, `projects`, or `content.types.<id>`) in MDX or `client/templates/*.astro` with search, filters, and pagination:');
    const cbProps = collectionBrowser.props
      .map((p) => {
        const cleanType = compactClientPropType(p.type);
        const def =
          p.defaultValue !== undefined && p.defaultValue !== '…' && p.defaultValue !== 'null'
            ? ` = ${p.defaultValue}`
            : '';
        return `\`${p.name}${p.optional ? '?' : ''}: ${cleanType}${def}\``;
      })
      .join(', ');
    lines.push(`- **Props**: ${cbProps}`);
    lines.push('```mdx');
    lines.push('<!-- Auto-injected in MDX pages (no import needed) -->');
    lines.push('<CollectionBrowser collection="projects" columns={3} contained />');
    lines.push('```');
    lines.push('');
  }

  if (catalog.showcases.length > 0) {
    lines.push(`## Interactive Showcases (${catalog.showcases.length})`);
    lines.push('');
    lines.push('For MDX or `client/templates/*.astro` (`@/components/blocks/<Name>.astro`):');
    for (const sc of catalog.showcases) {
      const scProps = sc.props
        .filter((p) => !SHARED_SECTION_PROPS.has(p.name))
        .map((p) => `\`${p.name}${p.optional ? '?' : ''}: ${compactClientPropType(p.type)}\``)
        .join(', ');
      lines.push(`- **\`${sc.name}\`**: ${scProps}`);
      const scNested = detailedSchemas[sc.name] || {};
      for (const [propName, schema] of Object.entries(scNested)) {
        if (schema.fields?.length && !isSharedNestedShape(schema)) {
          lines.push(`  - **\`${propName}\` items**: ${schema.fields.map((f) => formatFieldInline(f)).join(' · ')}`);
        }
      }
    }
    lines.push('');
  }

  lines.push('## Custom & Override Client Extensions (`client/`)');
  lines.push('');
  lines.push('- **Custom / Overridden Section Blocks (`client/blocks/index.ts`)**: Export components inside `CLIENT_BLOCKS` (and list hero names in `CLIENT_HERO_BLOCKS`) to use bespoke sections or override built-in blocks in `sections:`, `ui.homeSections`, and `site:apply`.');
  lines.push('- **Custom Chrome & Page Templates (`client/templates/index.ts`)**: Register `CLIENT_LAYOUT_TEMPLATES` (`header`, `mobileDrawer`, `footer`), `CLIENT_PAGE_TEMPLATES` (`"default"`, `"home"`, named templates), and `CLIENT_COLLECTION_TEMPLATES`.');
  lines.push('');

  const publicUi = catalog.ui.filter((u) => CLIENT_PUBLIC_UI_PRIMITIVES.has(u.name));
  lines.push(`## Public UI Helpers (${publicUi.length})`);
  lines.push('');
  lines.push('For custom `client/blocks/*.astro`, `client/templates/*.astro`, & `client/*Hooks.astro` (`@/components/ui/<Name>.astro`; never raw `<svg>`):');
  for (const ui of publicUi) {
    const shown = ui.props.slice(0, 6).map((p) => formatCompactProp(p)).join(', ');
    const more = ui.props.length > 6 ? `, +${ui.props.length - 6}` : '';
    lines.push(`- \`${ui.name}\`: ${shown}${more}`);
  }
  lines.push('');

  return lines.join('\n');
}

export function generateClientBlocksReference({
  rootDir = defaultRootDir,
  check = false,
  outPath = path.join(rootDir, 'docs-client', 'BLOCKS-REFERENCE.md'),
} = {}) {
  const catalog = buildBlocksCatalog(rootDir);
  const detailedSchemas = extractSectionDetailedSchemas(rootDir);
  const markdown = renderClientBlocksReferenceMarkdown(catalog, detailedSchemas);
  const bytes = Buffer.byteLength(markdown, 'utf-8');
  const existing = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf-8') : null;
  const changed = existing !== markdown;

  if (!check && changed) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, markdown, 'utf-8');
  }

  return {
    outPath,
    bytes,
    changed,
    counts: {
      heroes: catalog.heroes.length,
      sections: catalog.sections.length,
      showcases: catalog.showcases.length,
      core: catalog.core.length,
      ui: catalog.ui.length,
    },
    catalog,
    detailedSchemas,
    markdown,
  };
}


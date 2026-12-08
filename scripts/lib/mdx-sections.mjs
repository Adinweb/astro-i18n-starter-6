/**
 * Shared MDX <-> Declarative Sections parser, serializer, and asset collector.
 *
 * Used by:
 * - Astro runtime views (`PageView`, `HomePageTemplate`) to extract a first-section Hero
 *   from clean MDX bodies for `<link rel="preload" as="image">` LCP optimization.
 * - Dev Studio (`handlers-content.mjs`, `studio-ui.html`) for bidirectional reading and
 *   optional synchronization between YAML `sections:` and import-free MDX JSX.
 * - Validation scripts (`doctor.mjs`, `audit-i18n.mjs`) to validate image references
 *   inside import-free MDX bodies without requiring static `import` statements.
 */
import { collectSectionAssetRefs } from './image-reference.mjs';
import { ALL_SECTION_BLOCK_NAMES } from './schema-rules.mjs';

const BUILTIN_SECTION_SET = new Set(ALL_SECTION_BLOCK_NAMES);

function buildKnownBlockSet(knownBlocks) {
  if (!knownBlocks) return BUILTIN_SECTION_SET;
  if (knownBlocks instanceof Set) return new Set([...BUILTIN_SECTION_SET, ...knownBlocks]);
  if (Array.isArray(knownBlocks)) return new Set([...BUILTIN_SECTION_SET, ...knownBlocks]);
  return BUILTIN_SECTION_SET;
}

/**
 * Strips fenced code blocks (` ```...``` ` / `~~~...~~~`) so code examples inside
 * MDX documentation are never treated as live rendered JSX blocks or asset paths.
 */
function stripFencedCodeBlocks(source) {
  return String(source ?? '').replace(
    /^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1[ \t]*$/gm,
    ''
  );
}

/**
 * Removes top-level ESM `import ... from '...';` / `import '...';` lines and `{/* ... *\/}` MDX comments.
 */
function stripImportsAndComments(source) {
  let text = String(source ?? '');
  let hasImports = false;

  // Strip MDX comments `{/* ... */}` outside quoted strings sequentially
  text = text.replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

  // Strip top-of-body or standalone ESM import statements cleanly (multi-line supported)
  const lines = text.split(/\r?\n/);
  const kept = [];
  let inImport = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!inImport) {
      if (/^import\s+/.test(trimmed)) {
        hasImports = true;
        if (!/from\s+['"][^'"]+['"]\s*;?\s*$/.test(trimmed) && !/^import\s+['"][^'"]+['"]\s*;?\s*$/.test(trimmed)) {
          inImport = true;
        }
        continue;
      }
      kept.push(line);
    } else {
      if (/from\s+['"][^'"]+['"]\s*;?\s*$/.test(trimmed) || /;\s*$/.test(trimmed)) {
        inImport = false;
      }
    }
  }

  return {
    cleaned: kept.join('\n'),
    hasImports,
  };
}

function skipWsAndComments(src, pos) {
  let i = pos;
  const len = src.length;
  while (i < len) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      i += 2;
      while (i < len && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < len && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    break;
  }
  return i;
}

function parseJsString(src, pos) {
  const quote = src[pos];
  let i = pos + 1;
  let out = '';
  const len = src.length;
  while (i < len) {
    const ch = src[i];
    if (ch === '\\') {
      i++;
      if (i >= len) break;
      const esc = src[i];
      if (esc === 'n') out += '\n';
      else if (esc === 'r') out += '\r';
      else if (esc === 't') out += '\t';
      else if (esc === '\\') out += '\\';
      else if (esc === '\'' || esc === '"' || esc === '`') out += esc;
      else if (esc === 'u') {
        if (src[i + 1] === '{') {
          const end = src.indexOf('}', i + 2);
          if (end !== -1) {
            const cp = Number.parseInt(src.slice(i + 2, end), 16);
            if (Number.isFinite(cp)) out += String.fromCodePoint(cp);
            i = end;
          }
        } else {
          const hex = src.slice(i + 1, i + 5);
          if (/^[0-9a-fA-F]{4}$/.test(hex)) {
            out += String.fromCharCode(Number.parseInt(hex, 16));
            i += 4;
          }
        }
      } else if (esc === 'x') {
        const hex = src.slice(i + 1, i + 3);
        if (/^[0-9a-fA-F]{2}$/.test(hex)) {
          out += String.fromCharCode(Number.parseInt(hex, 16));
          i += 2;
        }
      } else {
        out += esc;
      }
      i++;
      continue;
    }
    if (quote === '`' && ch === '$' && src[i + 1] === '{') {
      return { ok: false, dynamic: true, pos };
    }
    if (ch === quote) {
      return { ok: true, value: out, pos: i + 1 };
    }
    out += ch;
    i++;
  }
  return { ok: false, dynamic: false, pos };
}

/**
 * Deterministic safe JS-literal parser (objects, arrays, strings, numbers, booleans,
 * `null`, `undefined`, single quotes, trailing commas, unquoted keys) without `eval()`.
 */
function parseJsLiteral(src, pos) {
  let i = skipWsAndComments(src, pos);
  if (i >= src.length) return { ok: false, pos: i };

  const ch = src[i];
  if (ch === '"' || ch === "'" || ch === '`') {
    return parseJsString(src, i);
  }

  if (ch === '[') {
    i++;
    const arr = [];
    while (true) {
      i = skipWsAndComments(src, i);
      if (i >= src.length) return { ok: false, pos: i };
      if (src[i] === ']') return { ok: true, value: arr, pos: i + 1 };
      const elem = parseJsLiteral(src, i);
      if (!elem.ok) return elem;
      arr.push(elem.value);
      i = skipWsAndComments(src, elem.pos);
      if (src[i] === ',') {
        i++;
      } else if (src[i] === ']') {
        return { ok: true, value: arr, pos: i + 1 };
      } else {
        return { ok: false, pos: i };
      }
    }
  }

  if (ch === '{') {
    i++;
    const obj = {};
    while (true) {
      i = skipWsAndComments(src, i);
      if (i >= src.length) return { ok: false, pos: i };
      if (src[i] === '}') return { ok: true, value: obj, pos: i + 1 };

      let key;
      if (src[i] === '"' || src[i] === "'") {
        const kRes = parseJsString(src, i);
        if (!kRes.ok) return kRes;
        key = kRes.value;
        i = kRes.pos;
      } else {
        const idMatch = src.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$-]*/);
        if (!idMatch) return { ok: false, pos: i };
        key = idMatch[0];
        i += key.length;
      }

      i = skipWsAndComments(src, i);
      if (src[i] === ':') {
        i++;
        const vRes = parseJsLiteral(src, i);
        if (!vRes.ok) return vRes;
        if (vRes.value !== undefined) {
          obj[key] = vRes.value;
        }
        i = skipWsAndComments(src, vRes.pos);
      } else {
        // Shorthand property like `{ foo }` implies dynamic identifier
        return { ok: false, dynamic: true, pos: i };
      }

      if (src[i] === ',') {
        i++;
      } else if (src[i] === '}') {
        return { ok: true, value: obj, pos: i + 1 };
      } else {
        return { ok: false, pos: i };
      }
    }
  }

  // Numbers
  const numMatch = src.slice(i).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?(?=[,\s\]}\)]|$)/);
  if (numMatch) {
    return { ok: true, value: Number(numMatch[0]), pos: i + numMatch[0].length };
  }

  // Keywords
  const kwMatch = src.slice(i).match(/^(true|false|null|undefined)(?=[,\s\]}\)]|$)/);
  if (kwMatch) {
    const kw = kwMatch[1];
    const value = kw === 'true' ? true : kw === 'false' ? false : kw === 'null' ? null : undefined;
    return { ok: true, value, pos: i + kw.length };
  }

  return { ok: false, dynamic: true, pos: i };
}

/**
 * Advances over a balanced `{ ... }` JSX expression starting at `pos` (`src[pos] === '{'`),
 * respecting strings, template literals, and comments. Returns index just after closing `}`.
 */
function findMatchingBraceEnd(src, pos) {
  let depth = 0;
  let i = pos;
  const len = src.length;
  while (i < len) {
    const ch = src[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      i++;
      while (i < len) {
        if (src[i] === '\\') {
          i += 2;
          continue;
        }
        if (ch === '`' && src[i] === '$' && src[i + 1] === '{') {
          i++;
          i = findMatchingBraceEnd(src, i);
          if (i === -1) return -1;
          continue;
        }
        if (src[i] === ch) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      i += 2;
      while (i < len && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < len && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i + 1;
    }
    i++;
  }
  return -1;
}

/**
 * Parses JSX attributes inside `<Tag ... >` or `<Tag ... />` starting right after `Tag`.
 */
function parseJsxAttributes(src, pos) {
  let i = pos;
  const len = src.length;
  const props = {};
  let hasDynamicExpr = false;
  const dynamicRefs = {};

  while (i < len) {
    i = skipWsAndComments(src, i);
    if (i >= len) return null;

    if (src[i] === '/' && src[i + 1] === '>') {
      return { props, selfClosing: true, endPos: i + 2, hasDynamicExpr, dynamicRefs };
    }
    if (src[i] === '>') {
      return { props, selfClosing: false, endPos: i + 1, hasDynamicExpr, dynamicRefs };
    }

    // Spread attributes `{...obj}`
    if (src[i] === '{' && src.slice(i, i + 4) === '{...') {
      const end = findMatchingBraceEnd(src, i);
      if (end === -1) return null;
      hasDynamicExpr = true;
      i = end;
      continue;
    }

    const attrMatch = src.slice(i).match(/^[A-Za-z_:][A-Za-z0-9_.:-]*/);
    if (!attrMatch) return null;
    const attrName = attrMatch[0];
    i += attrName.length;
    i = skipWsAndComments(src, i);

    if (src[i] !== '=') {
      // Shorthand boolean flag `<PricingSection billingToggle />`
      props[attrName] = true;
      continue;
    }

    i++; // consume '='
    i = skipWsAndComments(src, i);
    if (i >= len) return null;

    if (src[i] === '"' || src[i] === "'") {
      const strRes = parseJsString(src, i);
      if (!strRes.ok) return null;
      props[attrName] = strRes.value;
      i = strRes.pos;
    } else if (src[i] === '{') {
      const braceEnd = findMatchingBraceEnd(src, i);
      if (braceEnd === -1) return null;
      const inner = src.slice(i + 1, braceEnd - 1);
      const lit = parseJsLiteral(inner, 0);
      const after = lit.ok ? skipWsAndComments(inner, lit.pos) : -1;
      if (lit.ok && after === inner.length) {
        if (lit.value !== undefined) {
          props[attrName] = lit.value;
        }
      } else {
        hasDynamicExpr = true;
        dynamicRefs[attrName] = inner.trim();
      }
      i = braceEnd;
    } else {
      return null;
    }
  }

  return null;
}

/**
 * Parses an MDX body for composable section blocks (`<BlockName ... />`).
 *
 * Returns:
 * - `sections`: Array of `{ block, props, hasDynamicExpr, dynamicRefs }` for known composable blocks
 * - `isPureSections`: `true` if the body consists exclusively of known self-closing `<BlockName ... />` tags (plus optional imports/comments/whitespace) with no dynamic JS expressions or extra prose/JSX
 * - `hasCustomContent`: `true` if prose, headings, non-composable JSX wrappers, or unparseable syntax exist
 * - `startsWithSection`: `true` if the very first content node is a known composable self-closing block
 * - `hasImports`: `true` if static `import` lines were present
 * - `hasDynamicExpr`: `true` if any block used dynamic identifier props (e.g. `image={heroImg}`)
 * - `allAssetRefs`: Every image/asset string found in section props, other JSX tags, or Markdown images
 *
 * @param {string} body
 * @param {Set<string> | string[]} [knownBlocks]
 * @returns {{
 *   sections: Array<{ block: string; props: Record<string, any>; hasDynamicExpr?: boolean; dynamicRefs?: Record<string, string> }>;
 *   isPureSections: boolean;
 *   hasCustomContent: boolean;
 *   startsWithSection: boolean;
 *   hasImports: boolean;
 *   hasDynamicExpr: boolean;
 *   allAssetRefs: string[];
 * }}
 */
export function parseMdxSections(body, knownBlocks) {
  const blockSet = buildKnownBlockSet(knownBlocks);
  const withoutCode = stripFencedCodeBlocks(body);
  const { cleaned, hasImports } = stripImportsAndComments(withoutCode);

  /** @type {Array<{ block: string; props: Record<string, any>; hasDynamicExpr?: boolean; dynamicRefs?: Record<string, string> }>} */
  const sections = [];
  const allTagAssetRefs = [];
  let hasCustomContent = false;
  let hasDynamicExpr = false;
  let seenFirstNode = false;
  let startsWithSection = false;

  const VOID_HTML_TAGS = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
    'link', 'meta', 'param', 'source', 'track', 'wbr',
  ]);

  let i = 0;
  let jsxDepth = 0;
  const len = cleaned.length;

  while (i < len) {
    // Skip whitespace
    while (i < len && /\s/.test(cleaned[i])) i++;
    if (i >= len) break;

    if (cleaned[i] === '<') {
      // HTML comment
      if (cleaned.startsWith('<!--', i)) {
        const endComment = cleaned.indexOf('-->', i + 4);
        i = endComment === -1 ? len : endComment + 3;
        continue;
      }

      // Closing tag like `</PageSection>` or fragment `</>`
      const closeMatch = cleaned.slice(i).match(/^<\/[A-Za-z0-9.]*\s*>/);
      if (closeMatch) {
        if (jsxDepth > 0) jsxDepth--;
        hasCustomContent = true;
        i += closeMatch[0].length;
        continue;
      }

      // Fragment opening `<>`
      if (cleaned.startsWith('<>', i)) {
        if (!seenFirstNode) seenFirstNode = true;
        jsxDepth++;
        hasCustomContent = true;
        i += 2;
        continue;
      }

      const tagMatch = cleaned.slice(i).match(/^<([A-Za-z][A-Za-z0-9.]*)(?=[\s/>])/);
      if (tagMatch) {
        const tagName = tagMatch[1];
        const parsedTag = parseJsxAttributes(cleaned, i + 1 + tagName.length);
        if (parsedTag) {
          // Collect asset refs from ANY JSX tag (composable block or nested/UI helper)
          collectSectionAssetRefs(parsedTag.props, allTagAssetRefs);

          const isTopLevelComposable =
            jsxDepth === 0 && blockSet.has(tagName) && parsedTag.selfClosing;

          if (isTopLevelComposable) {
            if (!seenFirstNode) {
              startsWithSection = true;
              seenFirstNode = true;
            }
            if (parsedTag.hasDynamicExpr) hasDynamicExpr = true;
            sections.push({
              block: tagName,
              props: parsedTag.props,
              ...(parsedTag.hasDynamicExpr
                ? { hasDynamicExpr: true, dynamicRefs: parsedTag.dynamicRefs }
                : {}),
            });
            i = parsedTag.endPos;
            continue;
          }

          if (!seenFirstNode) {
            seenFirstNode = true;
          }
          hasCustomContent = true;
          if (!parsedTag.selfClosing && !VOID_HTML_TAGS.has(tagName.toLowerCase())) {
            jsxDepth++;
          }
          i = parsedTag.endPos;
          continue;
        }
      }
    }

    // Markdown prose / heading / image / expression
    if (!seenFirstNode) {
      seenFirstNode = true;
    }
    hasCustomContent = true;
    // Advance to next `<` or end of line so embedded inline JSX tags still scan for assets
    const nextLt = cleaned.indexOf('<', i + 1);
    const nextNl = cleaned.indexOf('\n', i + 1);
    if (nextLt !== -1 && (nextNl === -1 || nextLt < nextNl)) {
      i = nextLt;
    } else if (nextNl !== -1) {
      i = nextNl + 1;
    } else {
      break;
    }
  }

  // Also capture Markdown image syntax `![alt](src)` (ignoring remote/hash-only URLs unless checked)
  for (const mdImg of withoutCode.matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g)) {
    const ref = mdImg[1]?.trim();
    if (
      ref &&
      (/^\/?src\/assets\/|^\.\.?\//i.test(ref) ||
        /^\/?public\//i.test(ref) ||
        (ref.startsWith('/') && !ref.startsWith('//')))
    ) {
      allTagAssetRefs.push(ref);
    }
  }

  const isPureSections =
    sections.length > 0 && !hasCustomContent && !hasDynamicExpr;

  return {
    sections,
    isPureSections,
    hasCustomContent,
    startsWithSection,
    hasImports,
    hasDynamicExpr,
    allAssetRefs: [...new Set(allTagAssetRefs)],
  };
}

function isSimpleIdentifier(key) {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key);
}

function formatObjectEntriesInline(obj) {
  const parts = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    const formattedKey = isSimpleIdentifier(k) ? k : JSON.stringify(k);
    parts.push(`${formattedKey}: ${formatJsValueInline(v)}`);
  }
  return `{ ${parts.join(', ')} }`;
}

function formatJsValueInline(val) {
  if (val === null) return 'null';
  if (typeof val === 'string') return JSON.stringify(val);
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    return `[${val.filter((v) => v !== undefined).map(formatJsValueInline).join(', ')}]`;
  }
  if (typeof val === 'object') {
    return formatObjectEntriesInline(val);
  }
  return String(val);
}

function formatJsValue(val, indentLevel = 1) {
  const inline = formatJsValueInline(val);
  if (inline.length <= 84 || typeof val !== 'object' || val === null) {
    return inline;
  }

  const indent = '  '.repeat(indentLevel);
  const nextIndent = '  '.repeat(indentLevel + 1);

  if (Array.isArray(val)) {
    const items = val.filter((v) => v !== undefined);
    if (items.length === 0) return '[]';
    const lines = items.map((item) => `${nextIndent}${formatJsValue(item, indentLevel + 1)},`);
    return `[\n${lines.join('\n')}\n${indent}]`;
  }

  const entries = Object.entries(val).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return '{}';
  const lines = entries.map(([k, v]) => {
    const formattedKey = isSimpleIdentifier(k) ? k : JSON.stringify(k);
    return `${nextIndent}${formattedKey}: ${formatJsValue(v, indentLevel + 1)},`;
  });
  return `{\n${lines.join('\n')}\n${indent}}`;
}

/**
 * Serializes an array of composable `{ block, props }` section objects into
 * clean, idiomatic, import-free MDX JSX tags.
 */
export function serializeSectionsToMdx(sections, { omitLocale = true } = {}) {
  if (!Array.isArray(sections) || sections.length === 0) return '\n';

  const blocks = sections.map((section) => {
    const blockName = String(section?.block ?? '').trim();
    const rawProps =
      section?.props && typeof section.props === 'object' ? section.props : {};

    const entries = Object.entries(rawProps).filter(([key, val]) => {
      if (val === undefined) return false;
      if (omitLocale && key === 'locale') return false;
      return true;
    });

    if (entries.length === 0) {
      return `<${blockName} />`;
    }

    const propLines = entries.map(([key, val]) => {
      if (val === true) {
        return `  ${key}`;
      }
      if (typeof val === 'string') {
        if (!val.includes('\n')) {
          return `  ${key}=${JSON.stringify(val)}`;
        }
        return `  ${key}={${JSON.stringify(val)}}`;
      }
      return `  ${key}={${formatJsValue(val, 1)}}`;
    });

    return `<${blockName}\n${propLines.join('\n')}\n/>`;
  });

  return `\n${blocks.join('\n\n')}\n`;
}

/**
 * Extracts all asset image references inside an MDX body (across composable sections,
 * core/UI JSX primitives, and markdown image links).
 */
export function collectMdxAssetRefs(body) {
  return parseMdxSections(body).allAssetRefs;
}

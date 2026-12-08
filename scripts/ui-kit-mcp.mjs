#!/usr/bin/env node
/**
 * Zero-dependency local Model Context Protocol (MCP) server over stdio.
 * Exposes `ui-kit` discovery, documentation, API inspection, variant examples,
 * design token lookup, and section validation to AI coding agents without
 * reading large Markdown reference files.
 *
 * Supports both modern MCP newline-delimited JSON-RPC messages and
 * `Content-Length` LSP-style header framing cleanly.
 */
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

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const UI_KIT_MCP_TOOLS = [
  {
    name: 'ui_kit_list',
    description: 'List available UI & block component libraries (heroes, sections, ui, core, chrome, client, icons) or all entries inside a specific library.',
    inputSchema: {
      type: 'object',
      properties: {
        library: {
          type: 'string',
          description: 'Optional library filter: heroes | sections | ui | core | chrome | client | icons | all',
        },
      },
    },
  },
  {
    name: 'ui_kit_search',
    description: 'Search components, section blocks, aliases (e.g. button, modal, navbar, tabs), props, and sprite icons.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword or intent query (e.g. button, pricing, modal, hero)' },
        category: { type: 'string', description: 'Optional category: all | heroes | sections | ui | core | chrome | client' },
        limit: { type: 'number', description: 'Max number of results (default 12)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'ui_kit_get',
    description: 'Get ready-to-use component code/usage snippet, or raw .astro source implementation when source=true.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Component name or alias (e.g. button, modal, Accordion, LandingHeroSplit)' },
        source: { type: 'boolean', description: 'Set true to return full component .astro source implementation' },
        format: { type: 'string', enum: ['mdx', 'yaml', 'json'], description: 'Preferred snippet format (default mdx)' },
        variant: { type: 'string', description: 'Optional variant preset for snippet synthesis' },
      },
      required: ['name'],
    },
  },
  {
    name: 'ui_kit_docs',
    description: 'Get concise component documentation: where to use (MDX auto-inject vs Astro), slots, RTL behavior, a11y rules, and related components.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Component name or alias (e.g. modal, button, navbar, Accordion)' },
      },
      required: ['name'],
    },
  },
  {
    name: 'ui_kit_inspect',
    description: 'Inspect live TypeScript Props API, required/optional flags, literal enum options, defaults, slots, and nested object/array schemas.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Component name or alias (e.g. accordion, button, PricingSection)' },
        includeShared: { type: 'boolean', description: 'Include shared section/hero wrapper props (default false)' },
      },
      required: ['name'],
    },
  },
  {
    name: 'ui_kit_example',
    description: 'Generate a copy-ready usage example parameterized by variant and output format (e.g. navbar variant=responsive, button variant=hero).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Component name or alias (e.g. navbar, modal, cta, accordion)' },
        variant: { type: 'string', description: 'Named variant (e.g. responsive, floating, confirm, flush, cards, pills)' },
        format: { type: 'string', enum: ['mdx', 'yaml', 'astro', 'config'], description: 'Output format (default mdx)' },
      },
      required: ['name'],
    },
  },
  {
    name: 'ui_kit_options',
    description: 'List valid visual design options and SVG sprite icon names (surfaces, backdrops, spacing, heroBackgrounds, brandPresets, icons).',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', description: 'Filter kind (all, icons, surfaces, backdrops, headerVariants, brandPresets, ...)' },
        query: { type: 'string', description: 'Optional icon search filter' },
      },
    },
  },
  {
    name: 'ui_kit_validate',
    description: 'Validate proposed MDX JSX or declarative sections:[{block,props}] against live schemas, enum choices, icon registry, H1 rules, and local image assets.',
    inputSchema: {
      type: 'object',
      properties: {
        mdx: { type: 'string', description: 'Clean MDX body string containing <BlockName ... /> tags' },
        sections: {
          type: 'array',
          description: 'Declarative array of { block, props } section objects',
          items: { type: 'object' },
        },
      },
    },
  },
];

export function handleMcpRequest(req, { rootDir = defaultRootDir } = {}) {
  if (!req || typeof req !== 'object') return null;

  const { id, method, params } = req;

  // Notifications without `id` do not produce JSON-RPC responses
  if (method === 'notifications/initialized' || (id === undefined && typeof method === 'string' && method.startsWith('notifications/'))) {
    return null;
  }

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id: id ?? null,
      result: {
        protocolVersion: params?.protocolVersion || '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'ui-kit', version: '1.0.0' },
      },
    };
  }

  if (method === 'ping') {
    return { jsonrpc: '2.0', id: id ?? null, result: {} };
  }

  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id: id ?? null,
      result: { tools: UI_KIT_MCP_TOOLS },
    };
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const args = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};
    let payload;

    switch (toolName) {
      case 'ui_kit_list':
        payload = listLibraries(args.library, { rootDir });
        break;
      case 'ui_kit_search':
        payload = searchComponents(args.query ?? '', {
          category: args.category ?? 'all',
          limit: typeof args.limit === 'number' ? args.limit : 12,
          rootDir,
        });
        break;
      case 'ui_kit_get':
        payload = getComponent(args.name ?? '', {
          source: Boolean(args.source),
          format: args.format ?? 'mdx',
          variant: args.variant,
          rootDir,
        });
        break;
      case 'ui_kit_docs':
        payload = getComponentDocs(args.name ?? '', { rootDir });
        break;
      case 'ui_kit_inspect':
        payload = inspectComponentApi(args.name ?? '', {
          includeShared: Boolean(args.includeShared),
          rootDir,
        });
        break;
      case 'ui_kit_example':
        payload = getComponentExample(args.name ?? '', {
          variant: args.variant,
          format: args.format ?? 'mdx',
          rootDir,
        });
        break;
      case 'ui_kit_options':
        payload = listThemeAndIconOptions({
          kind: args.kind ?? 'all',
          query: args.query ?? '',
          rootDir,
        });
        break;
      case 'ui_kit_validate':
        payload = validatePageSections(
          { mdx: args.mdx, sections: args.sections },
          { rootDir }
        );
        break;
      default:
        return {
          jsonrpc: '2.0',
          id: id ?? null,
          error: { code: -32601, message: `Unknown tool "${toolName}"` },
        };
    }

    return {
      jsonrpc: '2.0',
      id: id ?? null,
      result: {
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
        isError: payload?.ok === false,
      },
    };
  }

  return {
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code: -32601, message: `Method not found: ${method}` },
  };
}

export function startUiKitMcpServer({
  rootDir = defaultRootDir,
  input = process.stdin,
  output = process.stdout,
} = {}) {
  let buffer = Buffer.alloc(0);
  let useContentLength = false;

  const writeMessage = (msg) => {
    const json = JSON.stringify(msg);
    if (useContentLength) {
      const len = Buffer.byteLength(json, 'utf-8');
      output.write(`Content-Length: ${len}\r\n\r\n${json}`);
    } else {
      output.write(`${json}\n`);
    }
  };

  const processBuffer = () => {
    while (buffer.length > 0) {
      const asStr = buffer.toString('utf-8');
      // Check LSP-style Content-Length framing first
      if (/^Content-Length:\s*\d+/i.test(asStr)) {
        const headerEnd = buffer.indexOf('\r\n\r\n');
        const altEnd = headerEnd === -1 ? buffer.indexOf('\n\n') : -1;
        const splitIdx = headerEnd !== -1 ? headerEnd : altEnd;
        const sepLen = headerEnd !== -1 ? 4 : 2;
        if (splitIdx === -1) break;

        useContentLength = true;
        const header = buffer.slice(0, splitIdx).toString('utf-8');
        const match = header.match(/Content-Length:\s*(\d+)/i);
        if (!match) {
          buffer = buffer.slice(splitIdx + sepLen);
          continue;
        }
        const contentLen = Number.parseInt(match[1], 10);
        const totalNeeded = splitIdx + sepLen + contentLen;
        if (buffer.length < totalNeeded) break;

        const bodyBuf = buffer.slice(splitIdx + sepLen, totalNeeded);
        buffer = buffer.slice(totalNeeded);
        try {
          const req = JSON.parse(bodyBuf.toString('utf-8'));
          const resp = handleMcpRequest(req, { rootDir });
          if (resp) writeMessage(resp);
        } catch {
          writeMessage({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
        }
        continue;
      }

      // Newline-delimited JSON-RPC (standard stdio MCP)
      const nlIdx = buffer.indexOf('\n');
      if (nlIdx === -1) break;
      const line = buffer.slice(0, nlIdx).toString('utf-8').trim();
      buffer = buffer.slice(nlIdx + 1);
      if (!line) continue;

      try {
        const req = JSON.parse(line);
        const resp = handleMcpRequest(req, { rootDir });
        if (resp) writeMessage(resp);
      } catch {
        writeMessage({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      }
    }
  };

  input.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)]);
    processBuffer();
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startUiKitMcpServer();
}

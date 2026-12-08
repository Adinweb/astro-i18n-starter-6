import { EventEmitter } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  getComponent,
  getComponentDocs,
  getComponentExample,
  inspectComponentApi,
  listLibraries,
  listThemeAndIconOptions,
  resolveComponentRef,
  searchComponents,
  validatePageSections,
} from '../../../scripts/lib/ui-kit.mjs';
import { runUiKitCli } from '../../../scripts/ui-kit.mjs';
import {
  UI_KIT_MCP_TOOLS,
  handleMcpRequest,
  startUiKitMcpServer,
} from '../../../scripts/ui-kit-mcp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../..');

describe('ui-kit engine & MCP server', () => {
  it('lists all component libraries with accurate counts', () => {
    const res = listLibraries(undefined, { rootDir });
    expect(res.ok).toBe(true);
    expect(res.mode).toBe('libraries');
    expect(res.totalComponents).toBeGreaterThanOrEqual(90);
    expect(res.totalIcons).toBeGreaterThanOrEqual(69);

    const ids = res.libraries.map((l: { id: string }) => l.id);
    expect(ids).toEqual(
      expect.arrayContaining(['heroes', 'sections', 'ui', 'core', 'chrome', 'client', 'icons'])
    );

    const uiLib = listLibraries('ui', { rootDir });
    expect(uiLib.ok).toBe(true);
    expect(uiLib.items.some((i: { name: string }) => i.name === 'Button')).toBe(true);

    const iconsLib = listLibraries('icons', { rootDir });
    expect(iconsLib.ok).toBe(true);
    expect(iconsLib.icons).toContain('arrow-right');
  });

  it('resolves aliases and ranks keyword searches cleanly', () => {
    expect(resolveComponentRef('modal', rootDir).entry?.name).toBe('UiModal');
    expect(resolveComponentRef('navbar', rootDir).entry?.name).toBe('DefaultHeader');
    expect(resolveComponentRef('accordion', rootDir).entry?.name).toBe('Accordion');
    expect(resolveComponentRef('button', rootDir).entry?.name).toBe('Button');

    const btnSearch = searchComponents('button', { rootDir });
    expect(btnSearch.ok).toBe(true);
    expect(btnSearch.results[0].name).toBe('Button');
    expect(btnSearch.results.some((r: { name: string }) => r.name === 'IconButton')).toBe(true);
  });

  it('returns usage snippet and raw source code via getComponent', () => {
    const usage = getComponent('button', { rootDir });
    expect(usage.ok).toBe(true);
    expect(usage.name).toBe('Button');
    expect(usage.mdxAutoInjected).toBe(true);
    expect(usage.code).toContain('<Button');

    const raw = getComponent('button', { source: true, rootDir });
    expect(raw.ok).toBe(true);
    expect(raw.mode).toBe('source');
    expect(raw.code).toContain('interface Props');
    expect(raw.code).toContain('buttonClasses');
  });

  it('returns structured component documentation for modal', () => {
    const docs = getComponentDocs('modal', { rootDir });
    expect(docs.ok).toBe(true);
    expect(docs.name).toBe('UiModal');
    expect(docs.aliasUsed).toBe('modal');
    expect(docs.slots).toEqual(expect.arrayContaining(['default', 'footer']));
    expect(docs.variants).toEqual(expect.arrayContaining(['default', 'confirm', 'danger']));
    expect(docs.behaviorAndA11y.some((line: string) => line.includes('<dialog>'))).toBe(true);
  });

  it('inspects live TypeScript Props API, imported enums, and nested array item schemas', () => {
    const acc = inspectComponentApi('accordion', { rootDir });
    expect(acc.ok).toBe(true);
    expect(acc.name).toBe('Accordion');
    expect(acc.slots).toContain('default');
    const variantProp = acc.props.find((p: { name: string }) => p.name === 'variant');
    expect(variantProp?.enumValues).toEqual(['cards', 'flush']);
    expect(acc.nestedSchemas.items?.fields?.some((f: { name: string }) => f.name === 'title')).toBe(true);

    const btn = inspectComponentApi('button', { rootDir });
    expect(btn.ok).toBe(true);
    const btnVariant = btn.props.find((p: { name: string }) => p.name === 'variant');
    expect(btnVariant?.enumValues).toEqual(['primary', 'secondary', 'hero', 'ghost', 'glass']);
  });

  it('generates variant-aware examples including navbar --variant=responsive', () => {
    const navEx = getComponentExample('navbar', { variant: 'responsive', rootDir });
    expect(navEx.ok).toBe(true);
    expect(navEx.name).toBe('DefaultHeader');
    expect(navEx.variant).toBe('responsive');
    expect(navEx.variantMatched).toBe(true);
    expect(navEx.code).toContain('headerVariant');
    expect(navEx.code).toContain('navigation');

    const ctaMdx = getComponentExample('cta', { format: 'mdx', rootDir });
    expect(ctaMdx.ok).toBe(true);
    expect(ctaMdx.code).toContain('<CtaBanner');

    const pricingYaml = getComponentExample('pricing', { format: 'yaml', rootDir });
    expect(pricingYaml.ok).toBe(true);
    expect(pricingYaml.code).toContain('- block: PricingSection');
  });

  it('lists design tokens and validates MDX/section structures accurately', () => {
    const opts = listThemeAndIconOptions({ kind: 'all', rootDir });
    expect(opts.ok).toBe(true);
    expect(opts.surfaces).toContain('surface');
    expect(opts.backdrops).toContain('aurora');

    const valid = validatePageSections(
      {
        sections: [
          {
            block: 'CtaBanner',
            props: {
              surface: 'hero',
              title: 'Schedule Consultation',
              primaryCta: { label: 'Contact', href: '/contact/' },
            },
          },
        ],
      },
      { rootDir }
    );
    expect(valid.ok).toBe(true);
    expect(valid.errors).toHaveLength(0);

    const invalid = validatePageSections(
      {
        mdx: '<NonExistentBlock foo="bar" />\n<CtaBanner surface="neon-pink" title="Bad" />',
      },
      { rootDir }
    );
    expect(invalid.ok).toBe(false);
    expect(invalid.errors.some((e: string) => e.includes('neon-pink'))).toBe(true);
  });

  it('handles CLI invocations for list, search, get, docs, inspect, and example', async () => {
    const logs: string[] = [];
    const origLog = console.log;
    console.log = (msg?: unknown) => logs.push(String(msg ?? ''));
    try {
      expect(await runUiKitCli(['list', '--json'], { rootDir })).toBe(0);
      expect(JSON.parse(logs.pop()!).mode).toBe('libraries');

      expect(await runUiKitCli(['search', 'button', '--json'], { rootDir })).toBe(0);
      expect(JSON.parse(logs.pop()!).results[0].name).toBe('Button');

      expect(await runUiKitCli(['get', 'button', '--json'], { rootDir })).toBe(0);
      expect(JSON.parse(logs.pop()!).name).toBe('Button');

      expect(await runUiKitCli(['docs', 'modal', '--json'], { rootDir })).toBe(0);
      expect(JSON.parse(logs.pop()!).name).toBe('UiModal');

      expect(await runUiKitCli(['inspect', 'accordion', '--json'], { rootDir })).toBe(0);
      expect(JSON.parse(logs.pop()!).name).toBe('Accordion');

      expect(
        await runUiKitCli(['example', 'navbar', '--variant=responsive', '--json'], { rootDir })
      ).toBe(0);
      const exJson = JSON.parse(logs.pop()!);
      expect(exJson.name).toBe('DefaultHeader');
      expect(exJson.variant).toBe('responsive');
    } finally {
      console.log = origLog;
    }
  });

  it('implements stdio MCP JSON-RPC protocol in both newline and Content-Length modes', () => {
    const init = handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, { rootDir });
    expect(init?.result?.serverInfo?.name).toBe('ui-kit');

    const toolsRes = handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { rootDir });
    expect(toolsRes?.result?.tools).toHaveLength(UI_KIT_MCP_TOOLS.length);

    const callRes = handleMcpRequest(
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'ui_kit_inspect', arguments: { name: 'accordion' } },
      },
      { rootDir }
    );
    expect(callRes?.result?.isError).toBe(false);
    const parsedToolPayload = JSON.parse(callRes?.result?.content?.[0]?.text ?? '{}');
    expect(parsedToolPayload.name).toBe('Accordion');

    // End-to-end stream framing check (newline JSON-RPC)
    const input = new EventEmitter();
    const outChunks: string[] = [];
    const output = { write: (chunk: string) => outChunks.push(chunk) };
    startUiKitMcpServer({ rootDir, input: input as any, output: output as any });

    input.emit('data', Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: 10, method: 'ping' }) + '\n'));
    expect(JSON.parse(outChunks[0]).id).toBe(10);

    // Content-Length framing check
    const msg = JSON.stringify({ jsonrpc: '2.0', id: 11, method: 'tools/list' });
    input.emit(
      'data',
      Buffer.from(`Content-Length: ${Buffer.byteLength(msg, 'utf-8')}\r\n\r\n${msg}`)
    );
    expect(outChunks[1]).toContain('Content-Length:');
    expect(outChunks[1]).toContain('ui_kit_example');
  });
});

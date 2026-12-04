import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scheduleOrInitLenis, initLenis, destroyLenis, getLenis, scrollToElement } from './lenis';
import { CLIENT_MOTION_CONFIG } from '@/libs/config/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

describe('Lenis Smooth Scroll Architecture', () => {
  afterEach(() => {
    destroyLenis();
    delete (globalThis as Record<string, unknown>).window;
    delete (globalThis as Record<string, unknown>).document;
  });

  it('safely no-ops in non-browser SSR/Node environments', () => {
    expect(() => initLenis()).not.toThrow();
    expect(getLenis()).toBeNull();
  });

  it('configures global.css with Lenis styles and scroll-behavior: auto', () => {
    const globalCss = fs.readFileSync(path.join(rootDir, 'src/styles/global.css'), 'utf-8');
    expect(globalCss).toContain("@import 'lenis/dist/lenis.css';");
    expect(globalCss).toMatch(/html\s*\{[^}]*scroll-behavior:\s*auto/);
  });

  it('wires BaseLayout.astro with early .js class, scrollend mitigation, and modal scroll isolation', () => {
    const layout = fs.readFileSync(path.join(rootDir, 'src/layouts/BaseLayout.astro'), 'utf-8');

    // No conflicting Tailwind scroll-smooth on <html>
    const htmlTag = layout.match(/<html\b[\s\S]*?>/)?.[0] ?? '';
    expect(htmlTag).not.toContain('scroll-smooth');

    // Early .js progressive enhancement class + View Transition swap preservation
    expect(layout).toContain("classList.add('js')");
    expect(layout).toContain('onscrollend');

    // Lenis script import
    expect(layout).toContain("import '@/scripts/lenis';");

    // Nested scroll prevention on mobile drawer
    const drawer = fs.readFileSync(
      path.join(rootDir, 'src/components/chrome/DefaultMobileDrawer.astro'),
      'utf-8'
    );
    expect(drawer).toContain('data-lenis-prevent');
  });

  it('scrollToElement safely no-ops for null and falls back to window.scrollTo honoring data-motion="reduced"', () => {
    expect(() => scrollToElement(null)).not.toThrow();

    let lastCall: { top: number; behavior: string } | null = null;
    (globalThis as Record<string, unknown>).document = {
      documentElement: { dataset: { motion: 'reduced' } },
      querySelector: () => null,
    };
    (globalThis as Record<string, unknown>).window = {
      scrollY: 100,
      scrollTo: (opts: { top: number; behavior: string }) => {
        lastCall = opts;
      },
    };

    const fakeEl = {
      getBoundingClientRect: () => ({ top: 240 }),
    } as unknown as HTMLElement;

    scrollToElement(fakeEl);
    expect(lastCall).toEqual({ top: 340, behavior: 'auto' });
  });

  it('disables Lenis scheduling when smoothScroll is false and schedules idle init on desktop when enabled', () => {
    const idleCalls: Array<() => void> = [];
    const listenerNames: string[] = [];

    (globalThis as Record<string, unknown>).document = {
      documentElement: { dataset: { motion: 'full' } },
      querySelector: () => null,
    };
    (globalThis as Record<string, unknown>).window = {
      matchMedia: (query: string) => ({
        matches: query.includes('min-width: 768px'),
      }),
      addEventListener: (name: string) => listenerNames.push(name),
      requestIdleCallback: (cb: () => void) => {
        idleCalls.push(cb);
        return idleCalls.length;
      },
      cancelIdleCallback: () => {},
    };

    expect(CLIENT_MOTION_CONFIG.smoothScroll).toBe(false);
    scheduleOrInitLenis();
    expect(idleCalls).toHaveLength(0);
    expect(listenerNames).toHaveLength(0);

    const prevSmoothScroll = CLIENT_MOTION_CONFIG.smoothScroll;
    CLIENT_MOTION_CONFIG.smoothScroll = true;
    try {
      ((globalThis as Record<string, unknown>).window as Record<string, unknown>).matchMedia = () => ({
        matches: false,
      });
      scheduleOrInitLenis();
      expect(idleCalls).toHaveLength(0);
      expect(listenerNames).toHaveLength(0);

      ((globalThis as Record<string, unknown>).window as Record<string, unknown>).matchMedia = (
        query: string
      ) => ({
        matches: query.includes('min-width: 768px'),
      });
      scheduleOrInitLenis();
      expect(idleCalls).toHaveLength(1);
      expect(listenerNames).toEqual(expect.arrayContaining(['wheel', 'scroll', 'keydown']));
    } finally {
      CLIENT_MOTION_CONFIG.smoothScroll = prevSmoothScroll;
    }
  });
});

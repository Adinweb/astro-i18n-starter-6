import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getViewportDevice,
  scheduleOrInitLenis,
  initLenis,
  destroyLenis,
  getLenis,
  scrollToElement,
} from './lenis';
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

  it('respects independent desktop, tablet, and mobile smoothScroll switches', () => {
    const idleCalls: Array<() => void> = [];
    const listenerNames: string[] = [];

    const mockMatch = (width: number) => (query: string) => {
      if (query.includes('min-width: 1024px')) return { matches: width >= 1024 };
      if (query.includes('min-width: 768px')) return { matches: width >= 768 };
      return { matches: false };
    };

    (globalThis as Record<string, unknown>).document = {
      documentElement: { dataset: { motion: 'full' } },
      querySelector: () => null,
    };
    (globalThis as Record<string, unknown>).window = {
      matchMedia: mockMatch(1280),
      addEventListener: (name: string) => listenerNames.push(name),
      requestIdleCallback: (cb: () => void) => {
        idleCalls.push(cb);
        return idleCalls.length;
      },
      cancelIdleCallback: () => {},
    };

    expect(getViewportDevice()).toBe('desktop');
    ((globalThis as Record<string, unknown>).window as Record<string, unknown>).matchMedia = mockMatch(820);
    expect(getViewportDevice()).toBe('tablet');
    ((globalThis as Record<string, unknown>).window as Record<string, unknown>).matchMedia = mockMatch(390);
    expect(getViewportDevice()).toBe('mobile');

    const prev = {
      smoothScroll: CLIENT_MOTION_CONFIG.smoothScroll,
      smoothScrollDesktop: CLIENT_MOTION_CONFIG.smoothScrollDesktop,
      smoothScrollTablet: CLIENT_MOTION_CONFIG.smoothScrollTablet,
      smoothScrollMobile: CLIENT_MOTION_CONFIG.smoothScrollMobile,
    };
    try {
      CLIENT_MOTION_CONFIG.smoothScroll = true;

      // Mobile opted-in
      CLIENT_MOTION_CONFIG.smoothScrollMobile = true;
      ((globalThis as Record<string, unknown>).window as Record<string, unknown>).matchMedia = mockMatch(390);
      scheduleOrInitLenis();
      expect(idleCalls).toHaveLength(1);
      destroyLenis();

      // Tablet disabled while Desktop enabled
      CLIENT_MOTION_CONFIG.smoothScrollTablet = false;
      ((globalThis as Record<string, unknown>).window as Record<string, unknown>).matchMedia = mockMatch(820);
      scheduleOrInitLenis();
      expect(idleCalls).toHaveLength(1);

      // Desktop disabled while enabled on mobile
      CLIENT_MOTION_CONFIG.smoothScrollDesktop = false;
      ((globalThis as Record<string, unknown>).window as Record<string, unknown>).matchMedia = mockMatch(1280);
      scheduleOrInitLenis();
      expect(idleCalls).toHaveLength(1);

      // Mobile animations disabled (data-motion="reduced") MUST NOT block Lenis if smoothScrollMobile is true
      CLIENT_MOTION_CONFIG.smoothScrollMobile = true;
      ((globalThis as Record<string, unknown>).document as { documentElement: { dataset: Record<string, string> } }).documentElement.dataset = {
        motion: 'reduced',
        animationsMobile: 'false',
        motionPreset: 'editorial',
      };
      ((globalThis as Record<string, unknown>).window as Record<string, unknown>).matchMedia = mockMatch(390);
      scheduleOrInitLenis();
      expect(idleCalls).toHaveLength(2);
      destroyLenis();

      // motionPreset="none" still blocks Lenis even if smoothScrollMobile is true
      ((globalThis as Record<string, unknown>).document as { documentElement: { dataset: Record<string, string> } }).documentElement.dataset = {
        motion: 'reduced',
        animationsMobile: 'false',
        motionPreset: 'none',
      };
      scheduleOrInitLenis();
      expect(idleCalls).toHaveLength(2);
    } finally {
      CLIENT_MOTION_CONFIG.smoothScroll = prev.smoothScroll;
      CLIENT_MOTION_CONFIG.smoothScrollDesktop = prev.smoothScrollDesktop;
      CLIENT_MOTION_CONFIG.smoothScrollTablet = prev.smoothScrollTablet;
      CLIENT_MOTION_CONFIG.smoothScrollMobile = prev.smoothScrollMobile;
    }
  });
});

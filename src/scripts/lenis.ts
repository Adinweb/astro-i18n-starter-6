import type Lenis from 'lenis';
import { CLIENT_MOTION_CONFIG } from '@/libs/config/client';

declare global {
  interface Window {
    __lenisInstance?: Lenis | null;
  }
}

let lenis: Lenis | null = null;
let activeDevice: 'desktop' | 'tablet' | 'mobile' | null = null;
let lenisCtorPromise: Promise<typeof Lenis | null> | null = null;
let lifecycleBound = false;
let interactionAbort: AbortController | null = null;
let hasScrollInteraction = false;
let idleHandle: number | null = null;
let idleUsesNative = false;
let initToken = 0;

function cancelPendingIdleInit(): void {
  if (idleHandle === null || typeof window === 'undefined') return;
  const idleWin = window as Window & { cancelIdleCallback?: (id: number) => void };
  if (idleUsesNative && typeof idleWin.cancelIdleCallback === 'function') {
    idleWin.cancelIdleCallback(idleHandle);
  } else {
    window.clearTimeout(idleHandle);
  }
  idleHandle = null;
  idleUsesNative = false;
}

function loadLenisCtor(): Promise<typeof Lenis | null> {
  if (!lenisCtorPromise) {
    lenisCtorPromise = import('lenis')
      .then((mod) => mod.default)
      .catch(() => null);
  }
  return lenisCtorPromise;
}

function getHeaderOffset(): number {
  if (typeof document === 'undefined') return 0;
  const header = document.querySelector<HTMLElement>('header[data-site-header]');
  if (!header) {
    return document.querySelector('.site-header[data-header-stuck="true"], header.fixed') ? -96 : 0;
  }
  if (header.dataset.stickyEnabled !== 'true') return 0;
  const stickyTop = Number.parseFloat(header.dataset.stickyTop ?? '12');
  const safeTop = Number.isFinite(stickyTop) && stickyTop >= 0 ? stickyTop : 12;
  const height = header.getBoundingClientRect().height || 64;
  return -1 * Math.round(height + safeTop + 16);
}

function prefersReducedMotion(): boolean {
  if (typeof document === 'undefined') return false;
  const explicit = document.documentElement.dataset.motion;
  if (explicit === 'reduced') return true;
  if (explicit === 'full') return false;
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export type ViewportDevice = 'desktop' | 'tablet' | 'mobile';

export function getViewportDevice(): ViewportDevice {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'desktop';
  }
  if (window.matchMedia('(min-width: 1024px)').matches) {
    return 'desktop';
  }
  if (window.matchMedia('(min-width: 768px)').matches) {
    return 'tablet';
  }
  return 'mobile';
}

function isLenisEnabledForDevice(device: ViewportDevice): boolean {
  if (device === 'desktop') return CLIENT_MOTION_CONFIG.smoothScrollDesktop !== false;
  if (device === 'tablet') return CLIENT_MOTION_CONFIG.smoothScrollTablet !== false;
  return Boolean(CLIENT_MOTION_CONFIG.smoothScrollMobile);
}

function isSystemOrPresetReduced(): boolean {
  if (typeof document === 'undefined') return false;
  const ds = document.documentElement.dataset;
  if (ds.motionPreset === 'none') return true;
  try {
    const stored = window.localStorage?.getItem('motion');
    if (stored === 'reduced') return true;
    if (stored === 'full') return false;
  } catch {
    // Ignore storage access errors in restricted frames
  }
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return true;
  }
  if (ds.motion === 'reduced') {
    const device = getViewportDevice();
    const animEnabled =
      device === 'desktop'
        ? ds.animationsDesktop !== 'false'
        : device === 'tablet'
          ? ds.animationsTablet !== 'false'
          : ds.animationsMobile !== 'false';
    if (animEnabled) return true;
  }
  return false;
}

function isLenisEnabled(): boolean {
  return (
    Boolean(CLIENT_MOTION_CONFIG.smoothScroll) &&
    isLenisEnabledForDevice(getViewportDevice()) &&
    !isSystemOrPresetReduced()
  );
}

export function getLenis(): Lenis | null {
  return lenis;
}

export function scrollToElement(destination: HTMLElement | null): void {
  if (!destination || typeof window === 'undefined') return;
  const headerOffset = getHeaderOffset();
  if (lenis) {
    lenis.scrollTo(destination, {
      offset: headerOffset,
      duration: 0.9,
    });
    return;
  }
  if (isLenisEnabled()) {
    hasScrollInteraction = true;
    scheduleOrInitLenis();
  }
  const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
  if (typeof window.scrollTo === 'function') {
    const top = destination.getBoundingClientRect().top + window.scrollY + headerOffset;
    window.scrollTo({
      top: Math.max(0, top),
      behavior,
    });
  } else {
    destination.scrollIntoView({ behavior, block: 'start' });
  }
}

export function destroyLenis(): void {
  initToken += 1;
  cancelPendingIdleInit();
  interactionAbort?.abort();
  interactionAbort = null;
  if (lenis) {
    lenis.destroy();
    lenis = null;
  }
  activeDevice = null;
  if (typeof window !== 'undefined') {
    window.__lenisInstance = null;
    window.chronoTrig?.setExternalScroll?.(false);
  }
}

/**
 * Intercepts same-page `#hash` links in the capture phase BEFORE Astro's
 * `<ClientRouter />` bubble listener can hijack them with an instant `navigate()`.
 */
function handleSamePageAnchorClick(event: MouseEvent): void {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }

  const target = event.target;
  if (!(target instanceof Element)) return;

  const anchor = target.closest('a[href]');
  if (!(anchor instanceof HTMLAnchorElement)) return;
  if (anchor.target && anchor.target !== '_self') return;
  if (anchor.hasAttribute('download')) return;

  let parsed: URL;
  try {
    parsed = new URL(anchor.href, window.location.href);
  } catch {
    return;
  }

  if (
    parsed.origin !== window.location.origin ||
    parsed.pathname !== window.location.pathname ||
    parsed.search !== window.location.search ||
    !parsed.hash ||
    parsed.hash === '#'
  ) {
    return;
  }

  const rawId = decodeURIComponent(parsed.hash.slice(1));
  const destination =
    document.getElementById(rawId) ?? document.querySelector<HTMLElement>(parsed.hash);
  if (!destination) return;

  event.preventDefault();
  event.stopPropagation();

  if (window.location.hash !== parsed.hash) {
    window.history.pushState(null, '', parsed.hash);
  }

  scrollToElement(destination);
}

export function initLenis(): void {
  // Destroy previous instance (critical for View Transitions)
  destroyLenis();

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  // Abort Lenis on mobile (<768px), if disabled in config, or reduced motion
  if (!isLenisEnabled()) {
    return;
  }

  const currentToken = ++initToken;
  void loadLenisCtor().then((LenisCtor) => {
    if (!LenisCtor || currentToken !== initToken || !isLenisEnabled()) {
      return;
    }

    const device = getViewportDevice();
    activeDevice = device;
    const anchorOffset = getHeaderOffset();
    const configuredLerp = Number.isFinite(CLIENT_MOTION_CONFIG.smoothScrollLerp)
      ? CLIENT_MOTION_CONFIG.smoothScrollLerp
      : 0.125;

    // Note: In Lenis v1.3+, passing `duration` + `easing` shadows `lerp` inside
    // `Animate.advance()`. Omitting `duration` here lets `lerp: 0.125` drive
    // responsive wheel inertia, while programmatic `scrollTo` uses `duration`.
    lenis = new LenisCtor({
      autoRaf: true,
      lerp: configuredLerp,
      wheelMultiplier: 1,
      touchMultiplier: 1.25,
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      syncTouch: device === 'mobile',
      anchors: anchorOffset !== 0 ? { offset: anchorOffset, duration: 0.9 } : { duration: 0.9 },
      allowNestedScroll: true,
      stopInertiaOnNavigate: true,
      respectReducedMotion: false,
      prevent: (node: HTMLElement) =>
        node.closest(
          '[data-lenis-prevent], [data-search-modal], [data-mobile-panel], [data-mobile-menu].is-open'
        ) !== null,
    });

    const lenisScrollEvent = typeof Event !== 'undefined' ? new Event('lenis:scroll') : null;

    lenis.on('scroll', (instance) => {
      if (typeof window !== 'undefined') {
        if (window.chronoTrig) {
          if (typeof window.chronoTrig.sync === 'function') {
            window.chronoTrig.sync(instance.scroll);
          } else {
            window.chronoTrig.trigScroll?.(true);
          }
        }
        if (lenisScrollEvent) {
          window.dispatchEvent(lenisScrollEvent);
        }
      }
    });

    window.__lenisInstance = lenis;
    window.chronoTrig?.setExternalScroll?.(true);
  });
}

export function scheduleOrInitLenis(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  if (!isLenisEnabled()) {
    destroyLenis();
    return;
  }
  if (hasScrollInteraction) {
    initLenis();
    return;
  }
  if (interactionAbort || idleHandle !== null) return;

  const controller = new AbortController();
  interactionAbort = controller;
  const triggerInit = () => {
    hasScrollInteraction = true;
    cancelPendingIdleInit();
    controller.abort();
    if (interactionAbort === controller) interactionAbort = null;
    initLenis();
  };

  const scrollKeys = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ']);
  window.addEventListener?.('wheel', triggerInit, { once: true, passive: true, signal: controller.signal });
  window.addEventListener?.('scroll', triggerInit, { once: true, passive: true, signal: controller.signal });
  window.addEventListener?.(
    'keydown',
    (event) => {
      if (scrollKeys.has(event.key)) triggerInit();
    },
    { passive: true, signal: controller.signal }
  );

  const idleWin = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof idleWin.requestIdleCallback === 'function') {
    idleUsesNative = true;
    idleHandle = idleWin.requestIdleCallback(triggerInit, { timeout: 1500 });
  } else if (typeof window.setTimeout === 'function') {
    idleUsesNative = false;
    idleHandle = window.setTimeout(triggerInit, 150);
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (!lifecycleBound) {
    lifecycleBound = true;
    document.addEventListener('click', handleSamePageAnchorClick, { capture: true });
    document.addEventListener('astro:before-swap', destroyLenis);
    document.addEventListener('astro:page-load', scheduleOrInitLenis);
    if (typeof window.matchMedia === 'function') {
      const syncViewportLenis = () => {
        if (!isLenisEnabled()) {
          destroyLenis();
          return;
        }
        const nextDevice = getViewportDevice();
        if (lenis && activeDevice !== nextDevice) {
          initLenis();
        } else {
          scheduleOrInitLenis();
        }
      };
      const desktopMq = window.matchMedia('(min-width: 1024px)');
      const tabletMq = window.matchMedia('(min-width: 768px)');
      desktopMq?.addEventListener?.('change', syncViewportLenis);
      tabletMq?.addEventListener?.('change', syncViewportLenis);
    }
  }

  scheduleOrInitLenis();
}

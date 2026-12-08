/**
 * Site navbar offset, banner-height adaptation, and scroll-to-sticky controller.
 *
 * Keeps `<header data-site-header>` clear of `[data-site-top-banner-region]` at
 * the top of the page, transitions into fixed sticky mode after the configured
 * scroll threshold (`stickyScrollThreshold`), and syncs CSS custom properties
 * for Lenis anchor offsets and main-content clearance.
 */

export interface NavbarStateInput {
  scrollY: number;
  stickyEnabled: boolean;
  initialTopOffset: number;
  stickyScrollThreshold: number;
  stickyTopOffset: number;
  autoBannerOffset: boolean;
  manualBannerOffset: number;
  measuredBannerHeight: number;
}

export interface NavbarStateOutput {
  effectiveBannerHeight: number;
  bannerClearScroll: number;
  effectiveThreshold: number;
  isStuck: boolean;
  shouldAnimateStick: boolean;
  initialCssTopPx: number;
  stickyCssTopPx: number;
}

function parsePx(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function computeNavbarState(input: NavbarStateInput): NavbarStateOutput {
  const initialTopOffset = Math.max(0, input.initialTopOffset);
  const stickyScrollThreshold = Math.max(0, input.stickyScrollThreshold);
  const stickyTopOffset = Math.max(0, input.stickyTopOffset);
  const manualBannerOffset = Math.max(0, input.manualBannerOffset);
  const measuredBannerHeight = Math.max(0, input.measuredBannerHeight);
  const scrollY = Math.max(0, input.scrollY);

  const effectiveBannerHeight = input.autoBannerOffset
    ? measuredBannerHeight
    : manualBannerOffset;
  const bannerClearScroll = Math.max(
    0,
    effectiveBannerHeight + initialTopOffset - stickyTopOffset
  );
  const effectiveThreshold = Math.max(stickyScrollThreshold, bannerClearScroll);

  let isStuck = false;
  let shouldAnimateStick = false;

  if (input.stickyEnabled) {
    if (effectiveThreshold === 0) {
      isStuck = scrollY > 0;
    } else {
      isStuck = scrollY >= effectiveThreshold;
      shouldAnimateStick = stickyScrollThreshold > bannerClearScroll + 8;
    }
  }

  return {
    effectiveBannerHeight,
    bannerClearScroll,
    effectiveThreshold,
    isStuck,
    shouldAnimateStick,
    initialCssTopPx: input.autoBannerOffset
      ? initialTopOffset
      : manualBannerOffset + initialTopOffset,
    stickyCssTopPx: stickyTopOffset,
  };
}

let activeCleanup: (() => void) | null = null;
let lifecycleBound = false;

export function destroySiteNavbar(): void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
}

export function setupSiteNavbar(): void {
  destroySiteNavbar();

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  const header = document.querySelector<HTMLElement>('header[data-site-header]');
  if (!header) return;

  const bannerRegion = document.querySelector<HTMLElement>('[data-site-top-banner-region]');
  const root = document.documentElement;

  const stickyEnabled = header.dataset.stickyEnabled !== 'false';
  const initialTopOffset = parsePx(header.dataset.initialTop, 16);
  const stickyScrollThreshold = parsePx(header.dataset.stickyThreshold, 0);
  const stickyTopOffset = parsePx(header.dataset.stickyTop, 12);
  const autoBannerOffset = header.dataset.autoBannerOffset !== 'false';
  const manualBannerOffset = parsePx(header.dataset.manualBannerOffset, 0);

  let measuredBannerHeight = 0;
  let effectiveManualOffset = autoBannerOffset ? 0 : manualBannerOffset;
  let lastWrittenBannerHeight: number | null = null;
  let lastWrittenManualOffset: number | null = null;
  let lastWrittenNavbarHeight: number | null = null;
  let wroteStaticVars = false;
  let wasStuck = header.dataset.headerStuck === 'true';
  let scrollRafId = 0;
  let measureRafId = 0;

  const setRootPropertyIfChanged = (name: string, value: string) => {
    if (
      typeof root.style.getPropertyValue === 'function' &&
      root.style.getPropertyValue(name) === value
    ) {
      return;
    }
    root.style.setProperty(name, value);
  };

  const applyMeasuredSizes = (nextBannerHeight: number, nextNavbarHeight: number) => {
    measuredBannerHeight = nextBannerHeight;
    const bannerHiddenOrAbsent = Boolean(bannerRegion) && nextBannerHeight <= 0;
    const nextManualOffset = autoBannerOffset || bannerHiddenOrAbsent ? 0 : manualBannerOffset;
    effectiveManualOffset = nextManualOffset;

    if (!wroteStaticVars) {
      wroteStaticVars = true;
      setRootPropertyIfChanged('--navbar-initial-top', `${initialTopOffset}px`);
      setRootPropertyIfChanged('--navbar-sticky-top', `${stickyTopOffset}px`);
    }

    if (nextManualOffset !== lastWrittenManualOffset) {
      lastWrittenManualOffset = nextManualOffset;
      setRootPropertyIfChanged('--navbar-manual-banner-offset', `${nextManualOffset}px`);
      if (!autoBannerOffset) {
        setRootPropertyIfChanged('--top-banner-height', `${nextManualOffset}px`);
      }
    }

    if (nextBannerHeight !== lastWrittenBannerHeight) {
      lastWrittenBannerHeight = nextBannerHeight;
      setRootPropertyIfChanged('--actual-banner-height', `${nextBannerHeight}px`);
      if (autoBannerOffset) {
        setRootPropertyIfChanged('--top-banner-height', `${nextBannerHeight}px`);
      }
    }

    if (nextNavbarHeight !== lastWrittenNavbarHeight) {
      lastWrittenNavbarHeight = nextNavbarHeight;
      setRootPropertyIfChanged('--navbar-height', `${nextNavbarHeight}px`);
    }
  };

  const applyScrollState = (scrollY: number = window.scrollY ?? window.pageYOffset ?? 0) => {
    const state = computeNavbarState({
      scrollY,
      stickyEnabled,
      initialTopOffset,
      stickyScrollThreshold,
      stickyTopOffset,
      autoBannerOffset,
      manualBannerOffset: effectiveManualOffset,
      measuredBannerHeight,
    });

    if (state.isStuck !== wasStuck) {
      if (state.isStuck && state.shouldAnimateStick) {
        header.dataset.headerAnimate = 'true';
      } else {
        delete header.dataset.headerAnimate;
      }
      header.dataset.headerStuck = state.isStuck ? 'true' : 'false';
      wasStuck = state.isStuck;
    }
  };

  const scheduleUpdate = () => {
    if (scrollRafId !== 0) return;
    let ranSync = false;
    const raf = window.requestAnimationFrame(() => {
      ranSync = true;
      scrollRafId = 0;
      applyScrollState();
    });
    if (!ranSync) {
      scrollRafId = raf;
    }
  };

  const handleMeasureAndUpdate = () => {
    // Phase 1: Batch ALL DOM/viewport geometry reads BEFORE any style or dataset writes
    const nextBannerHeight = bannerRegion
      ? Math.max(0, Math.round(bannerRegion.getBoundingClientRect().height))
      : 0;
    const nextNavbarHeight = Math.max(0, Math.round(header.getBoundingClientRect().height)) || 64;
    const scrollY = window.scrollY ?? window.pageYOffset ?? 0;

    // Phase 2: Commit style custom properties and dataset mutations together
    applyMeasuredSizes(nextBannerHeight, nextNavbarHeight);
    applyScrollState(scrollY);
  };

  const scheduleMeasureAndUpdate = () => {
    if (measureRafId !== 0) return;
    let ranSync = false;
    const raf = window.requestAnimationFrame(() => {
      ranSync = true;
      measureRafId = 0;
      handleMeasureAndUpdate();
    });
    if (!ranSync) {
      measureRafId = raf;
    }
  };

  const abortController = new AbortController();
  const { signal } = abortController;

  const handleAnimationEnd = () => {
    delete header.dataset.headerAnimate;
  };
  header.addEventListener('animationend', handleAnimationEnd, { signal });

  window.addEventListener('scroll', scheduleUpdate, { passive: true, signal });
  window.addEventListener('lenis:scroll', () => applyScrollState(), { signal });
  window.addEventListener('resize', scheduleMeasureAndUpdate, { passive: true, signal });
  document.addEventListener('app:top-banner-change', handleMeasureAndUpdate, { signal });

  const mediaQueries: MediaQueryList[] = [];
  const handleMediaChange = () => {
    handleMeasureAndUpdate();
  };
  if (typeof window.matchMedia === 'function') {
    for (const query of ['(max-width: 767.98px)', '(min-width: 768px) and (max-width: 1023.98px)']) {
      try {
        const mql = window.matchMedia(query);
        mql.addEventListener('change', handleMediaChange);
        mediaQueries.push(mql);
      } catch {
        // Ignore restricted matchMedia environments
      }
    }
  }

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => {
      scheduleMeasureAndUpdate();
    });
    if (bannerRegion) resizeObserver.observe(bannerRegion);
    resizeObserver.observe(header);
  }

  activeCleanup = () => {
    abortController.abort();
    for (const mql of mediaQueries) {
      try {
        mql.removeEventListener('change', handleMediaChange);
      } catch {
        // Ignore cleanup errors
      }
    }
    if (scrollRafId !== 0) {
      window.cancelAnimationFrame(scrollRafId);
      scrollRafId = 0;
    }
    if (measureRafId !== 0) {
      window.cancelAnimationFrame(measureRafId);
      measureRafId = 0;
    }
    resizeObserver?.disconnect();
  };

  handleMeasureAndUpdate();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (!lifecycleBound) {
    lifecycleBound = true;
    document.addEventListener('astro:before-swap', destroySiteNavbar);
    document.addEventListener('astro:page-load', setupSiteNavbar);
  }
  setupSiteNavbar();
}

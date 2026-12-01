import { isMotionReduced } from '@/scripts/motion';

const SPEED_AMPLITUDE_PX: Record<string, number> = {
  subtle: 76,
  medium: 135,
  deep: 195,
};
const SMOOTH_LAMBDA = 24;

interface ParallaxEntry {
  stage: HTMLElement;
  media: HTMLElement;
  amplitude: number;
  currentY: number;
  targetY: number;
  lastWrittenY: number;
  initialized: boolean;
  isVisible: boolean;
}

let cleanupParallax: (() => void) | null = null;

function getNow(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function clamp(min: number, max: number, value: number): number {
  return Math.max(min, Math.min(max, value));
}

export function destroyParallaxStages(): void {
  cleanupParallax?.();
  cleanupParallax = null;
}

export function initParallaxStages(): void {
  destroyParallaxStages();

  const stageNodes = Array.from(document.querySelectorAll<HTMLElement>('[data-parallax-stage]'));
  if (stageNodes.length === 0) return;

  const hasIO = typeof IntersectionObserver === 'function';

  const entries = stageNodes
    .map((stage): ParallaxEntry | null => {
      const media = stage.querySelector<HTMLElement>('[data-parallax-media]');
      if (!media) return null;
      const speedKey = stage.dataset.parallaxSpeed ?? 'medium';
      const amplitude = SPEED_AMPLITUDE_PX[speedKey] ?? SPEED_AMPLITUDE_PX.medium;
      stage.dataset.parallaxActive = hasIO ? 'false' : 'true';
      return {
        stage,
        media,
        amplitude,
        currentY: 0,
        targetY: 0,
        lastWrittenY: Number.NaN,
        initialized: false,
        isVisible: !hasIO,
      };
    })
    .filter((item): item is ParallaxEntry => item !== null);

  if (entries.length === 0) return;

  const entryMap = new Map<HTMLElement, ParallaxEntry>(entries.map((e) => [e.stage, e]));

  let rafId = 0;
  let snapRafId = 0;
  let lastStepTime = 0;
  let hasPendingMotion = false;

  const resetAll = () => {
    hasPendingMotion = false;
    for (const entry of entries) {
      entry.currentY = 0;
      entry.targetY = 0;
      entry.stage.dataset.parallaxActive = 'false';
      if (!entry.initialized || entry.lastWrittenY !== 0) {
        entry.media.style.setProperty('--parallax-y', '0px');
        entry.lastWrittenY = 0;
        entry.initialized = true;
      }
    }
  };

  const step = (now: number, snap: boolean): boolean => {
    if (isMotionReduced()) {
      resetAll();
      lastStepTime = Math.max(lastStepTime, now);
      return true;
    }

    if (!snap && lastStepTime !== 0 && now - lastStepTime < 2) {
      return !hasPendingMotion;
    }

    const dt = lastStepTime > 0 ? clamp(0.001, 0.05, (now - lastStepTime) / 1000) : 1 / 60;
    lastStepTime = Math.max(lastStepTime, now);
    const alpha = snap ? 1 : 1 - Math.exp(-SMOOTH_LAMBDA * dt);

    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    let pending = false;

    for (const entry of entries) {
      // Never call getBoundingClientRect() on off-screen stages during scroll ticks.
      if (!snap && !entry.isVisible) {
        continue;
      }

      const rect = entry.stage.getBoundingClientRect();
      if (rect.height <= 0) {
        continue;
      }

      const stageCenter = rect.top + rect.height * 0.5;
      const halfTravel = Math.max(1, (vh + rect.height) * 0.5);
      const normalized = clamp(-1, 1, (vh * 0.5 - stageCenter) / halfTravel);
      // Never exceed the 38% CSS overscan buffer + 1.06 scale inside the stage container.
      const safeAmplitude = Math.min(entry.amplitude, Math.max(40, rect.height * 0.37));
      const targetY = normalized * safeAmplitude;
      entry.targetY = targetY;

      const diff = targetY - entry.currentY;
      const nextY = snap || Math.abs(diff) <= 0.15 ? targetY : entry.currentY + diff * alpha;
      entry.currentY = nextY;

      if (!entry.initialized || Math.abs(nextY - entry.lastWrittenY) >= 0.05) {
        entry.media.style.setProperty('--parallax-y', `${nextY.toFixed(2)}px`);
        entry.lastWrittenY = nextY;
        entry.initialized = true;
      }

      if (Math.abs(targetY - nextY) > 0.15) {
        pending = true;
      }
    }

    hasPendingMotion = pending;
    return !pending;
  };

  const tick = (frameTime?: number) => {
    rafId = 0;
    const now = typeof frameTime === 'number' ? frameTime : getNow();
    const settled = step(now, false);
    if (!settled) {
      rafId = requestAnimationFrame(tick);
    }
  };

  const onScrollTick = () => {
    if (!isMotionReduced() && !entries.some((e) => e.isVisible)) {
      return;
    }
    const settled = step(getNow(), false);
    if (!settled && rafId === 0) {
      rafId = requestAnimationFrame(tick);
    }
  };

  const scheduleSnap = () => {
    if (snapRafId !== 0) return;
    snapRafId = requestAnimationFrame((frameTime) => {
      snapRafId = 0;
      const now = typeof frameTime === 'number' ? frameTime : getNow();
      step(now, true);
    });
  };

  const onMotionChange = () => {
    step(getNow(), true);
  };

  const intersectionObserver = hasIO
    ? new IntersectionObserver(
        (ioEntries) => {
          let becameVisible = false;
          const reduced = isMotionReduced();
          for (const ioEntry of ioEntries) {
            const entry = entryMap.get(ioEntry.target as HTMLElement);
            if (!entry) continue;
            const wasVisible = entry.isVisible;
            entry.isVisible = ioEntry.isIntersecting;
            entry.stage.dataset.parallaxActive = ioEntry.isIntersecting && !reduced ? 'true' : 'false';
            if (ioEntry.isIntersecting && !wasVisible) {
              becameVisible = true;
            }
          }
          if (becameVisible) {
            step(getNow(), true);
          }
        },
        {
          root: null,
          rootMargin: '180px 0px 180px 0px',
          threshold: 0,
        }
      )
    : null;

  if (intersectionObserver) {
    for (const entry of entries) {
      intersectionObserver.observe(entry.stage);
    }
  }

  // Initial synchronous snap across all stages (pre-clamps off-screen stages cleanly) + next-frame alignment.
  step(getNow(), true);
  scheduleSnap();

  const unsubscribeChronoTrig = window.chronoTrig?.subscribe?.(onScrollTick);
  window.addEventListener('lenis:scroll', onScrollTick);
  window.addEventListener('scroll', onScrollTick, { passive: true });
  window.addEventListener('resize', scheduleSnap, { passive: true });
  window.addEventListener('load', scheduleSnap, { passive: true });

  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          scheduleSnap();
        })
      : null;

  if (resizeObserver) {
    for (const entry of entries) {
      resizeObserver.observe(entry.stage);
    }
  }

  const observer = new MutationObserver(() => {
    onMotionChange();
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-motion'],
  });
  observer.observe(document.body, {
    attributes: true,
    attributeFilter: ['class'],
  });

  cleanupParallax = () => {
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (snapRafId !== 0) {
      cancelAnimationFrame(snapRafId);
      snapRafId = 0;
    }
    unsubscribeChronoTrig?.();
    window.removeEventListener('lenis:scroll', onScrollTick);
    window.removeEventListener('scroll', onScrollTick);
    window.removeEventListener('resize', scheduleSnap);
    window.removeEventListener('load', scheduleSnap);
    intersectionObserver?.disconnect();
    resizeObserver?.disconnect();
    observer.disconnect();
  };
}

export function setupParallax(): void {
  const win = window as Window & { __parallaxListenersBound?: boolean };
  if (!win.__parallaxListenersBound) {
    win.__parallaxListenersBound = true;
    document.addEventListener('astro:before-swap', destroyParallaxStages);
    document.addEventListener('astro:page-load', initParallaxStages);
  }
  initParallaxStages();
}

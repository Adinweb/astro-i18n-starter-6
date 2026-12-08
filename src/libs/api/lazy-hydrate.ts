export interface LazyHydrateOptions {
  selector: string;
  hydrate: () => Promise<void> | void;
  winFlag: string;
  rootMargin?: string;
  clickSelector?: string;
}

/**
 * Defers importing and executing heavy below-the-fold client scripts until a
 * matching root approaches the viewport (`IntersectionObserver`) or receives
 * user interaction (`focusin`, `pointerdown`, `click`, or `submit`).
 */
export function registerLazyHydration(options: LazyHydrateOptions): void {
  const {
    selector,
    hydrate,
    winFlag,
    rootMargin = '200px 0px',
    clickSelector,
  } = options;

  let cycleCleanup: (() => void) | null = null;
  let cyclePromise: Promise<void> | null = null;
  let cycleToken = 0;

  const setupPage = () => {
    cycleCleanup?.();
    cycleCleanup = null;
    cyclePromise = null;
    const token = ++cycleToken;

    const roots = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
      (el) => el.dataset.bound !== 'true'
    );
    if (roots.length === 0) return;

    const preAbort = new AbortController();
    let io: IntersectionObserver | null = null;

    const teardownPre = () => {
      preAbort.abort();
      io?.disconnect();
      io = null;
    };

    const runHydrate = async (replay?: () => void) => {
      if (token !== cycleToken) return;
      teardownPre();
      cyclePromise ??= Promise.resolve(hydrate()).then(() => undefined);
      await cyclePromise;
      if (token !== cycleToken) return;
      replay?.();
    };

    cycleCleanup = () => {
      cycleToken += 1;
      teardownPre();
    };

    if (typeof IntersectionObserver !== 'function') {
      void runHydrate();
      return;
    }

    io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void runHydrate();
        }
      },
      { root: null, rootMargin, threshold: 0 }
    );

    roots.forEach((root) => {
      io?.observe(root);

      root.addEventListener('focusin', () => void runHydrate(), {
        once: true,
        signal: preAbort.signal,
      });

      root.addEventListener('pointerdown', () => void runHydrate(), {
        once: true,
        passive: true,
        signal: preAbort.signal,
      });

      root.addEventListener(
        'submit',
        (event) => {
          const targetForm =
            event.target instanceof HTMLFormElement ? event.target : null;
          if (!targetForm || targetForm.dataset.bound === 'true') return;
          event.preventDefault();
          void runHydrate(() => {
            if (targetForm.isConnected) {
              targetForm.requestSubmit();
            }
          });
        },
        { signal: preAbort.signal }
      );

      if (clickSelector) {
        root.addEventListener(
          'click',
          (event) => {
            const target = event.target instanceof Element ? event.target : null;
            const clickable = target?.closest<HTMLElement>(clickSelector);
            if (!clickable || root.dataset.bound === 'true') return;
            event.preventDefault();
            void runHydrate(() => {
              if (clickable.isConnected) {
                clickable.click();
              }
            });
          },
          { signal: preAbort.signal }
        );
      }
    });
  };

  const win = window as unknown as Record<string, boolean | undefined>;
  if (!win[winFlag]) {
    win[winFlag] = true;
    document.addEventListener('astro:before-swap', () => {
      cycleCleanup?.();
      cycleCleanup = null;
    });
    document.addEventListener('astro:page-load', setupPage);
  }

  setupPage();
}

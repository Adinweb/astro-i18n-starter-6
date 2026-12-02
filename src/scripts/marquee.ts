import type { EmblaCarouselType } from 'embla-carousel';
import { isMotionReduced } from '@/scripts/motion';

export interface MarqueeConfig {
  selector: string;
  defaultSpeed: number;
  startDelay: number;
}

const marqueeConfigs = new Map<string, MarqueeConfig>();
const activeInstances: EmblaCarouselType[] = [];
const marqueeCleanups: Array<() => void> = [];
let cycleToken = 0;

let emblaDepsPromise:
  | Promise<[typeof import('embla-carousel'), typeof import('embla-carousel-auto-scroll')]>
  | null = null;

function loadEmblaDeps() {
  emblaDepsPromise ??= Promise.all([
    import('embla-carousel'),
    import('embla-carousel-auto-scroll'),
  ]);
  return emblaDepsPromise;
}

function initRegisteredMarquees(): void {
  const isRtl = document.documentElement.dir === 'rtl';
  const hasIO = typeof IntersectionObserver === 'function';
  const currentCycle = cycleToken;

  marqueeConfigs.forEach(({ selector, defaultSpeed, startDelay }) => {
    const roots = document.querySelectorAll<HTMLElement>(selector);

    roots.forEach((root) => {
      if (root.dataset.bound === 'true') return;

      const viewport = root.querySelector<HTMLElement>('[data-embla-viewport]');
      if (!viewport) return;

      root.dataset.bound = 'true';

      const parsedSpeed = Number.parseFloat(root.dataset.speed ?? String(defaultSpeed));
      const speed = Number.isFinite(parsedSpeed) && parsedSpeed > 0 ? parsedSpeed : defaultSpeed;
      const autoScrollDirection = root.dataset.direction === 'end' ? 'backward' : 'forward';
      const stopOnMouseEnter = root.dataset.pauseOnHover !== 'false';

      let destroyed = false;
      let mounting = false;
      let io: IntersectionObserver | null = null;
      let motionObserver: MutationObserver | null = null;
      const preAbort = new AbortController();

      const mount = async () => {
        if (destroyed || mounting || currentCycle !== cycleToken) return;
        mounting = true;
        preAbort.abort();

        const [{ default: EmblaCarousel }, { default: AutoScroll }] = await loadEmblaDeps();
        if (destroyed || currentCycle !== cycleToken || !root.isConnected || root.dataset.bound !== 'true') {
          return;
        }

        const reduced = isMotionReduced();
        const plugins = reduced
          ? []
          : [
              AutoScroll({
                speed,
                startDelay,
                direction: autoScrollDirection,
                playOnInit: !hasIO,
                stopOnInteraction: false,
                stopOnMouseEnter,
              }),
            ];

        const embla = EmblaCarousel(
          viewport,
          {
            loop: true,
            dragFree: true,
            align: 'start',
            direction: isRtl ? 'rtl' : 'ltr',
          },
          plugins
        );
        activeInstances.push(embla);

        const autoScroll = embla.plugins().autoScroll as
          | { play?: () => void; stop?: () => void }
          | undefined;

        if (!reduced && autoScroll && hasIO) {
          io?.disconnect();
          io = new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (entry.isIntersecting && !isMotionReduced()) {
                  autoScroll.play?.();
                } else {
                  autoScroll.stop?.();
                }
              }
            },
            { root: null, rootMargin: '120px 0px', threshold: 0 }
          );
          io.observe(root);
        } else if (!reduced && autoScroll) {
          autoScroll.play?.();
        }

        motionObserver = new MutationObserver(() => {
          if (isMotionReduced()) {
            autoScroll?.stop?.();
          }
        });
        motionObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-motion'],
        });
      };

      if (hasIO) {
        io = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              io?.disconnect();
              void mount();
            }
          },
          { root: null, rootMargin: '120px 0px', threshold: 0 }
        );
        io.observe(root);

        const triggerOnInteract = () => {
          io?.disconnect();
          void mount();
        };
        viewport.addEventListener('pointerdown', triggerOnInteract, {
          once: true,
          passive: true,
          signal: preAbort.signal,
        });
        viewport.addEventListener('focusin', triggerOnInteract, {
          once: true,
          signal: preAbort.signal,
        });
      } else {
        void mount();
      }

      marqueeCleanups.push(() => {
        destroyed = true;
        preAbort.abort();
        io?.disconnect();
        motionObserver?.disconnect();
        delete root.dataset.bound;
      });
    });
  });
}

function destroyRegisteredMarquees(): void {
  cycleToken += 1;
  while (marqueeCleanups.length > 0) {
    marqueeCleanups.pop()?.();
  }
  while (activeInstances.length > 0) {
    activeInstances.pop()?.destroy();
  }
}

export function setupMarquee(config: MarqueeConfig): void {
  marqueeConfigs.set(config.selector, config);

  const win = window as Window & { __emblaMarqueeBound?: boolean };
  if (!win.__emblaMarqueeBound) {
    win.__emblaMarqueeBound = true;
    document.addEventListener('astro:before-swap', destroyRegisteredMarquees);
    document.addEventListener('astro:page-load', initRegisteredMarquees);
  }

  initRegisteredMarquees();
}

import EmblaCarousel, { type EmblaCarouselType } from 'embla-carousel';
import AutoScroll from 'embla-carousel-auto-scroll';
import { isMotionReduced } from '@/scripts/motion';

export interface MarqueeConfig {
  selector: string;
  defaultSpeed: number;
  startDelay: number;
}

const marqueeConfigs = new Map<string, MarqueeConfig>();
const activeInstances: EmblaCarouselType[] = [];
const marqueeCleanups: Array<() => void> = [];

function initRegisteredMarquees(): void {
  const isRtl = document.documentElement.dir === 'rtl';
  const reduced = isMotionReduced();
  const hasIO = typeof IntersectionObserver === 'function';

  marqueeConfigs.forEach(({ selector, defaultSpeed, startDelay }) => {
    const roots = document.querySelectorAll<HTMLElement>(selector);

    roots.forEach((root) => {
      if (root.dataset.bound === 'true') return;
      root.dataset.bound = 'true';

      const viewport = root.querySelector<HTMLElement>('[data-embla-viewport]');
      if (!viewport) return;

      const parsedSpeed = Number.parseFloat(root.dataset.speed ?? String(defaultSpeed));
      const speed = Number.isFinite(parsedSpeed) && parsedSpeed > 0 ? parsedSpeed : defaultSpeed;

      const plugins = reduced
        ? []
        : [
            AutoScroll({
              speed,
              startDelay,
              playOnInit: !hasIO,
              stopOnInteraction: false,
              stopOnMouseEnter: true,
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

      let io: IntersectionObserver | null = null;
      if (!reduced && autoScroll && hasIO) {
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
      }

      const motionObserver = new MutationObserver(() => {
        if (isMotionReduced()) {
          autoScroll?.stop?.();
        }
      });
      motionObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-motion'],
      });

      marqueeCleanups.push(() => {
        io?.disconnect();
        motionObserver.disconnect();
        delete root.dataset.bound;
      });
    });
  });
}

function destroyRegisteredMarquees(): void {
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

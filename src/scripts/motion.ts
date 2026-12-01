/**
 * Client-side reduced-motion detector synchronized with `BaseLayout` `resolveMotion()`
 * (`html[data-motion]`) and ChronoTrig mobile/disabled runtime state.
 * Keep zero `app.ts` / Zod imports to preserve the browser bundle guard.
 */
export function isMotionReduced(): boolean {
  const explicit = document.documentElement.dataset.motion;
  if (explicit === 'reduced') {
    return true;
  }

  const mobileDisabled =
    typeof window.chronoTrig?.getMobileBehavior === 'function' &&
    typeof window.chronoTrig?.isMobile === 'function' &&
    window.chronoTrig.getMobileBehavior() === 'disable' &&
    window.chronoTrig.isMobile();

  if (mobileDisabled) {
    return true;
  }

  if (explicit === 'full') {
    return false;
  }

  if (document.body.classList.contains('chronotrig-mobile-disabled')) {
    return true;
  }

  try {
    return Boolean(window.chronoTrig?.isDisabled?.());
  } catch {
    return false;
  }
}

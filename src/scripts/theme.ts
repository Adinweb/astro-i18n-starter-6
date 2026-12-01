/**
 * Client-side light/dark/system theme runtime controller.
 *
 * Binds once per window to handle `[data-theme-toggle]` clicks (including custom
 * client header/drawer/footer toggles that don't import `<ThemeToggle />`),
 * OS `prefers-color-scheme` changes, `meta[name="theme-color"]`, and ViewTransition sync.
 */

type Theme = 'light' | 'dark';

function getActiveTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function resolveSystemTheme(): Theme {
  return typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function hasStoredPreference(): boolean {
  try {
    const value = window.localStorage.getItem('theme');
    return value === 'light' || value === 'dark';
  } catch {
    return false;
  }
}

function syncThemeColorMeta(theme: Theme) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) return;
  const nextColor = theme === 'dark' ? meta.dataset.darkColor : meta.dataset.lightColor;
  if (nextColor) meta.setAttribute('content', nextColor);
}

function syncToggleButtons(theme: Theme) {
  const isDark = theme === 'dark';
  const stored = hasStoredPreference();
  document.querySelectorAll<HTMLElement>('[data-theme-toggle]').forEach((btn) => {
    const explicit = btn.dataset.themeValue;
    if (explicit === 'light' || explicit === 'dark') {
      btn.setAttribute('aria-pressed', explicit === theme ? 'true' : 'false');
    } else if (explicit === 'system') {
      btn.setAttribute('aria-pressed', !stored ? 'true' : 'false');
    } else {
      btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      const label = isDark ? btn.dataset.labelLight : btn.dataset.labelDark;
      if (label) {
        btn.setAttribute('aria-label', label);
        btn.setAttribute('title', label);
      }
    }
  });
}

function applyTheme(theme: Theme, persist: boolean) {
  document.documentElement.dataset.theme = theme;
  if (persist) {
    try {
      window.localStorage.setItem('theme', theme);
    } catch {
      // Ignore storage write errors in private or sandboxed contexts.
    }
  }
  syncThemeColorMeta(theme);
  syncToggleButtons(theme);
}

function resetSystemTheme() {
  try {
    window.localStorage.removeItem('theme');
  } catch {
    // Ignore storage removal errors in private or sandboxed contexts.
  }
  const fallback = document.documentElement.dataset.defaultTheme || 'system';
  const resolved: Theme =
    fallback === 'dark' || fallback === 'light' ? fallback : resolveSystemTheme();
  applyTheme(resolved, false);
}

export function setupThemeToggle(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  syncToggleButtons(getActiveTheme());
  syncThemeColorMeta(getActiveTheme());

  const win = window as Window & { __themeToggleBound?: boolean };
  if (win.__themeToggleBound) return;
  win.__themeToggleBound = true;

  document.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-theme-toggle]'
    );
    if (!target) return;

    const explicit = target.dataset.themeValue;
    if (explicit === 'system') {
      resetSystemTheme();
      return;
    }
    if (explicit === 'light' || explicit === 'dark') {
      applyTheme(explicit, true);
      return;
    }

    const next: Theme = getActiveTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next, true);
  });

  if (typeof window.matchMedia === 'function') {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', (event) => {
      if (!hasStoredPreference()) {
        applyTheme(event.matches ? 'dark' : 'light', false);
      }
    });
  }

  document.addEventListener('astro:page-load', () => {
    syncToggleButtons(getActiveTheme());
    syncThemeColorMeta(getActiveTheme());
  });
}

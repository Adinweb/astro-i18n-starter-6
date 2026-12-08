// @ts-check
/**
 * Shared Top Banner route matching, schedule, and dismissal runtime (SSOT).
 *
 * Used BOTH synchronously before first paint (`BaseLayout.astro` `<script is:inline>`)
 * and after View Transitions / dismiss clicks (`SiteTopBanner.astro` via `src/libs/ui/top-banner-runtime.ts`)
 * so route exclusions, schedule bounds, versioned dismissal keys, and persistent TTL logic never diverge.
 */

/**
 * Normalizes a URL/pathname into a canonical bare path without query/hash or trailing slash
 * (preserving `'/'` for root). Safe for both LTR and RTL/Unicode segments.
 *
 * @param {string} [url]
 * @returns {string}
 */
export function normalizeRoutePath(url = '/') {
  const raw = String(url ?? '').trim();
  if (!raw) return '/';
  const match = raw.match(/^([^?#]*)/);
  const pathPart = (match ? match[1] : '').trim();
  if (!pathPart || pathPart === '/') return '/';
  const withLeading = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;
  const collapsed = withLeading.replace(/\/{2,}/g, '/');
  return collapsed.length > 1 && collapsed.endsWith('/') ? collapsed.slice(0, -1) : collapsed;
}

/**
 * Strips a matching locale prefix segment from a normalized route path.
 *
 * @param {string} url
 * @param {readonly string[]} [locales]
 * @returns {{ locale: string | null; pathname: string }}
 */
export function stripLocaleFromRoutePath(url, locales = []) {
  const normalized = normalizeRoutePath(url);
  const segments = normalized.split('/').filter(Boolean);
  if (segments.length > 0 && Array.isArray(locales) && locales.includes(segments[0])) {
    const rest = segments.slice(1).join('/');
    return {
      locale: segments[0],
      pathname: rest ? `/${rest}` : '/',
    };
  }
  return {
    locale: null,
    pathname: normalized,
  };
}

/**
 * Checks whether `url` matches any entry in `excludePaths` after normalizing trailing slashes
 * and stripping any leading locale prefix. Root `'/'` matches root routes (`'/'`, `'/fa/'`) only;
 * prefix `'/blog'` matches `'/blog'` and `'/blog/post'` without matching `'/blog-archive'`.
 *
 * @param {string} url
 * @param {readonly string[]} [excludePaths]
 * @param {readonly string[]} [locales]
 * @returns {boolean}
 */
export function isTopBannerPathExcluded(url, excludePaths = [], locales = []) {
  if (!Array.isArray(excludePaths) || excludePaths.length === 0) return false;
  const currentPath = stripLocaleFromRoutePath(url, locales).pathname;
  return excludePaths.some((prefix) => {
    const trimmed = String(prefix ?? '').trim();
    if (!trimmed) return false;
    const normalizedPrefix = stripLocaleFromRoutePath(trimmed, locales).pathname;
    if (normalizedPrefix === '/') {
      return currentPath === '/';
    }
    return currentPath === normalizedPrefix || currentPath.startsWith(`${normalizedPrefix}/`);
  });
}

const BANNER_DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parses an ISO date or timestamp bound for top-banner schedule evaluation.
 *
 * @param {string | undefined | null} value
 * @param {'start' | 'end'} bound
 * @returns {number | null}
 */
function parseBannerScheduleBound(value, bound) {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  const target = BANNER_DATE_ONLY_RE.test(trimmed)
    ? bound === 'start'
      ? `${trimmed}T00:00:00.000Z`
      : `${trimmed}T23:59:59.999Z`
    : trimmed;
  const ms = Date.parse(target);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Resolves effective desktop/tablet/mobile visibility for the outer
 * `[data-site-top-banner-region]` container across both global `ui.topBanner`
 * flags and stacked `ui.topBanner.items[]` (including route exclusions and
 * expired schedules).
 *
 * @param {Record<string, any> | null | undefined} bannerConfig
 * @param {string} [url]
 * @param {readonly string[]} [locales]
 * @param {number} [nowMs]
 * @returns {{ showDesktop: boolean; showTablet: boolean; showMobile: boolean; hasAnyBanner: boolean }}
 */
export function resolveTopBannerRegionVisibility(
  bannerConfig,
  url = '/',
  locales = [],
  nowMs = Date.now()
) {
  if (!bannerConfig || bannerConfig.enabled === false) {
    return { showDesktop: false, showTablet: false, showMobile: false, hasAnyBanner: false };
  }

  /** @param {Record<string, any> | null | undefined} item */
  const isExpired = (item) => {
    const endMs = parseBannerScheduleBound(item?.endsAt, 'end');
    return endMs !== null && nowMs >= endMs;
  };

  const candidates =
    Array.isArray(bannerConfig.items) && bannerConfig.items.length > 0
      ? bannerConfig.items.filter(
          (item) =>
            item &&
            item.enabled !== false &&
            !isTopBannerPathExcluded(url, item.excludePaths, locales) &&
            !isExpired(item)
        )
      : !isTopBannerPathExcluded(url, bannerConfig.excludePaths, locales) && !isExpired(bannerConfig)
        ? [bannerConfig]
        : [];

  const activeItems = candidates
    .map((item) => ({
      showDesktop: bannerConfig.showDesktop !== false && item.showDesktop !== false,
      showTablet: bannerConfig.showTablet !== false && item.showTablet !== false,
      showMobile: bannerConfig.showMobile !== false && item.showMobile !== false,
    }))
    .filter((item) => item.showDesktop || item.showTablet || item.showMobile);

  const showDesktop = activeItems.some((item) => item.showDesktop);
  const showTablet = activeItems.some((item) => item.showTablet);
  const showMobile = activeItems.some((item) => item.showMobile);

  return {
    showDesktop,
    showTablet,
    showMobile,
    hasAnyBanner: activeItems.length > 0 && (showDesktop || showTablet || showMobile),
  };
}

/**
 * Self-contained DOM synchronization function safe to serialize directly into `<script is:inline>`
 * or invoke directly from bundled TypeScript modules.
 *
 * @param {Document | ParentNode} [root]
 * @param {number} [nowMs]
 * @param {string} [currentUrl]
 */
export function syncTopBannersPrepaint(root = document, nowMs = Date.now(), currentUrl = undefined) {
  var DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
  /**
   * @param {string | null} value
   * @param {'start' | 'end'} bound
   */
  function parseBound(value, bound) {
    if (!value) return null;
    var trimmed = String(value).trim();
    if (!trimmed) return null;
    var target = DATE_ONLY_RE.test(trimmed)
      ? bound === 'start'
        ? trimmed + 'T00:00:00.000Z'
        : trimmed + 'T23:59:59.999Z'
      : trimmed;
    var ms = Date.parse(target);
    return isFinite(ms) ? ms : null;
  }
  /**
   * @param {string} url
   */
  function normPath(url) {
    var raw = String(url || '').trim();
    if (!raw) return '/';
    var idxQ = raw.indexOf('?');
    var idxH = raw.indexOf('#');
    var cut = idxQ === -1 ? idxH : idxH === -1 ? idxQ : Math.min(idxQ, idxH);
    var part = (cut === -1 ? raw : raw.slice(0, cut)).trim();
    if (!part || part === '/') return '/';
    if (part.charAt(0) !== '/') part = '/' + part;
    part = part.replace(/\/{2,}/g, '/');
    return part.length > 1 && part.charAt(part.length - 1) === '/' ? part.slice(0, -1) : part;
  }
  /**
   * @param {string} url
   * @param {string[]} locales
   */
  function stripLoc(url, locales) {
    var norm = normPath(url);
    var parts = norm.split('/').filter(Boolean);
    if (parts.length > 0 && locales.indexOf(parts[0]) !== -1) {
      var rest = parts.slice(1).join('/');
      return rest ? '/' + rest : '/';
    }
    return norm;
  }
  /**
   * @param {string} url
   * @param {string[]} prefixes
   * @param {string[]} locales
   */
  function isExcludedRuntime(url, prefixes, locales) {
    if (!prefixes || !prefixes.length) return false;
    var cur = stripLoc(url, locales);
    for (var j = 0; j < prefixes.length; j++) {
      var trimmed = String(prefixes[j] || '').trim();
      if (!trimmed) continue;
      var normPrefix = stripLoc(trimmed, locales);
      if (normPrefix === '/') {
        if (cur === '/') return true;
      } else if (cur === normPrefix || cur.indexOf(normPrefix + '/') === 0) {
        return true;
      }
    }
    return false;
  }
  try {
    var activeUrl =
      typeof currentUrl === 'string'
        ? currentUrl
        : typeof window !== 'undefined' && window.location && window.location.pathname
          ? window.location.pathname
          : '/';
    var nodes = /** @type {NodeListOf<HTMLElement>} */ (
      root.querySelectorAll('[data-site-top-banner]')
    );
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var excludeAttr = el.getAttribute('data-exclude-paths');
      if (excludeAttr) {
        try {
          var excludeList = JSON.parse(excludeAttr);
          var localesAttr = el.getAttribute('data-locales');
          var localeList = localesAttr ? JSON.parse(localesAttr) : [];
          if (
            Array.isArray(excludeList) &&
            isExcludedRuntime(activeUrl, excludeList, Array.isArray(localeList) ? localeList : [])
          ) {
            el.hidden = true;
            continue;
          }
        } catch (_) {
          // Ignore malformed data-exclude-paths attributes
        }
      }
      var startMs = parseBound(el.getAttribute('data-starts-at'), 'start');
      var endMs = parseBound(el.getAttribute('data-ends-at'), 'end');
      if ((startMs !== null && nowMs < startMs) || (endMs !== null && nowMs >= endMs)) {
        el.hidden = true;
        continue;
      }
      if (el.getAttribute('data-dismissible') !== 'true') {
        el.hidden = false;
        continue;
      }
      var id = el.getAttribute('data-top-banner-id') || 'site-announcement';
      var mode = el.getAttribute('data-dismiss-mode') === 'persistent' ? 'persistent' : 'session';
      var version = Number(el.getAttribute('data-dismiss-version') || '1') || 1;
      var ttlDays = Number(el.getAttribute('data-dismiss-ttl-days') || '0') || 0;
      var key = 'top-banner-dismissed:' + id;
      var store = mode === 'persistent' ? window.localStorage : window.sessionStorage;
      var raw = store.getItem(key);
      if (!raw) {
        el.hidden = false;
        continue;
      }
      if (raw === 'true' && mode === 'session' && version === 1) {
        el.hidden = true;
        continue;
      }
      try {
        var parsed = JSON.parse(raw);
        if (parsed.version !== version) {
          store.removeItem(key);
          el.hidden = false;
          continue;
        }
        if (mode === 'persistent' && ttlDays > 0) {
          var elapsed = nowMs - Number(parsed.dismissedAt || 0);
          if (!isFinite(elapsed) || elapsed >= ttlDays * 86400000) {
            store.removeItem(key);
            el.hidden = false;
            continue;
          }
        }
        el.hidden = true;
      } catch (_) {
        el.hidden = false;
      }
    }

    var regions = /** @type {NodeListOf<HTMLElement>} */ (
      root.querySelectorAll('[data-site-top-banner-region]')
    );
    for (var r = 0; r < regions.length; r++) {
      var region = regions[r];
      var regionBanners = region.querySelectorAll('[data-site-top-banner]');
      var hasVisibleBanner = false;
      for (var b = 0; b < regionBanners.length; b++) {
        if (!/** @type {HTMLElement} */ (regionBanners[b]).hidden) {
          hasVisibleBanner = true;
          break;
        }
      }
      var hasCustomChild = false;
      var children = region.children || [];
      for (var c = 0; c < children.length; c++) {
        var child = /** @type {HTMLElement} */ (children[c]);
        var tag = child.tagName ? child.tagName.toUpperCase() : '';
        if (
          tag !== 'SCRIPT' &&
          tag !== 'STYLE' &&
          tag !== 'TEMPLATE' &&
          !child.hasAttribute('data-site-top-banner') &&
          !child.hidden
        ) {
          hasCustomChild = true;
          break;
        }
      }
      if (!hasVisibleBanner && !hasCustomChild) {
        region.setAttribute('data-banner-empty', 'true');
      } else {
        region.removeAttribute('data-banner-empty');
      }
      if (
        typeof document !== 'undefined' &&
        root === document &&
        document.documentElement &&
        typeof region.getBoundingClientRect === 'function'
      ) {
        var rectHeight = region.getBoundingClientRect().height;
        if (!hasCustomChild && (region.getAttribute('data-banner-empty') === 'true' || rectHeight <= 0)) {
          document.documentElement.style.setProperty('--navbar-manual-banner-offset', '0px');
          document.documentElement.style.setProperty('--top-banner-height', '0px');
          document.documentElement.style.setProperty('--actual-banner-height', '0px');
        }
      }
    }
  } catch (_) {
    // Ignore restricted storage environments (e.g. third-party sandbox iframes)
  }
}

/**
 * Dismisses a single top banner element and records versioned dismissal in storage.
 *
 * @param {HTMLElement} banner
 * @param {number} [nowMs]
 */
export function dismissTopBannerElement(banner, nowMs = Date.now()) {
  const id = banner.dataset.topBannerId || 'site-announcement';
  const mode = banner.dataset.dismissMode === 'persistent' ? 'persistent' : 'session';
  const version = Number(banner.dataset.dismissVersion || '1') || 1;
  banner.hidden = true;
  try {
    const store = mode === 'persistent' ? window.localStorage : window.sessionStorage;
    store.setItem(
      `top-banner-dismissed:${id}`,
      JSON.stringify({ version, dismissedAt: nowMs })
    );
  } catch {
    // ignore storage errors
  }
  syncTopBannersPrepaint(document, nowMs);
  document.dispatchEvent(new CustomEvent('app:top-banner-change'));
}

/** Pre-paint `<script is:inline>` payload generated directly from `syncTopBannersPrepaint`. */
export const TOP_BANNER_PREPAINT_INLINE_SCRIPT = `(${syncTopBannersPrepaint.toString()})(document);`;

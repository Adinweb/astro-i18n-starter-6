// @ts-check
/**
 * Shared Top Banner schedule + dismissal runtime (SSOT).
 *
 * Used BOTH synchronously before first paint (`BaseLayout.astro` `<script is:inline>`)
 * and after View Transitions / dismiss clicks (`SiteTopBanner.astro` via `src/libs/ui/top-banner-runtime.ts`)
 * so schedule bounds, versioned dismissal keys, and persistent TTL logic never diverge.
 */

/**
 * Self-contained DOM synchronization function safe to serialize directly into `<script is:inline>`
 * or invoke directly from bundled TypeScript modules.
 *
 * @param {Document | ParentNode} [root]
 * @param {number} [nowMs]
 */
export function syncTopBannersPrepaint(root = document, nowMs = Date.now()) {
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
  try {
    var nodes = /** @type {NodeListOf<HTMLElement>} */ (
      root.querySelectorAll('[data-site-top-banner]')
    );
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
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
  document.dispatchEvent(new CustomEvent('app:top-banner-change'));
}

/** Pre-paint `<script is:inline>` payload generated directly from `syncTopBannersPrepaint`. */
export const TOP_BANNER_PREPAINT_INLINE_SCRIPT = `(${syncTopBannersPrepaint.toString()})(document);`;

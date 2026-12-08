import {
  dismissTopBannerElement,
  isTopBannerPathExcluded,
  resolveTopBannerRegionVisibility,
  syncTopBannersPrepaint,
  TOP_BANNER_PREPAINT_INLINE_SCRIPT,
} from '../../../scripts/lib/top-banner-runtime.mjs';

export function syncSiteTopBannersState(
  root: Document | ParentNode = document,
  currentUrl?: string
): void {
  syncTopBannersPrepaint(root, Date.now(), currentUrl);
}

export function dismissSiteTopBanner(banner: HTMLElement): void {
  dismissTopBannerElement(banner);
}

export {
  isTopBannerPathExcluded,
  resolveTopBannerRegionVisibility,
  TOP_BANNER_PREPAINT_INLINE_SCRIPT,
};

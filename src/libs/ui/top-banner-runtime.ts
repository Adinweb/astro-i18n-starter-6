import {
  dismissTopBannerElement,
  syncTopBannersPrepaint,
  TOP_BANNER_PREPAINT_INLINE_SCRIPT,
} from '../../../scripts/lib/top-banner-runtime.mjs';

export function syncSiteTopBannersState(root: Document | ParentNode = document): void {
  syncTopBannersPrepaint(root);
}

export function dismissSiteTopBanner(banner: HTMLElement): void {
  dismissTopBannerElement(banner);
}

export { TOP_BANNER_PREPAINT_INLINE_SCRIPT };

import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '../i18n/locales';
import * as m from '../paraglide/messages';
import AuthFormCard from './blocks/AuthFormCard.astro';
import BentoGrid from './blocks/BentoGrid.astro';
import ContactSplitSection from './blocks/ContactSplitSection.astro';
import CtaBanner from './blocks/CtaBanner.astro';
import FaqAccordion from './blocks/FaqAccordion.astro';
import HeroFloatingOrbSplit from './blocks/HeroFloatingOrbSplit.astro';
import HeroInteractivePrompt from './blocks/HeroInteractivePrompt.astro';
import HomeHero from './blocks/HomeHero.astro';
import LandingHeroSplit from './blocks/LandingHeroSplit.astro';
import ProductShowcaseGrid from './blocks/ProductShowcaseGrid.astro';
import PromoBanner from './blocks/PromoBanner.astro';
import SwipeableTabs from './blocks/SwipeableTabs.astro';
import TestimonialMarquee from './blocks/TestimonialMarquee.astro';
import DefaultHeader from './chrome/DefaultHeader.astro';
import DefaultMobileDrawer from './chrome/DefaultMobileDrawer.astro';
import BrandLogo from './core/BrandLogo.astro';
import ExecutiveFooter from './core/ExecutiveFooter.astro';
import FooterMenuNode from './core/FooterMenuNode.astro';
import HeaderMenuBranch from './core/HeaderMenuBranch.astro';
import HeroCopy from './core/HeroCopy.astro';
import HorizontalNavItem from './core/HorizontalNavItem.astro';
import LanguageSwitcher from './core/LanguageSwitcher.astro';
import Seo from './core/Seo.astro';
import SiteTopBanner from './core/SiteTopBanner.astro';
import PageHeader from './core/PageHeader.astro';
import PageHero from './core/PageHero.astro';
import PageSection from './core/PageSection.astro';
import BackdropLayer from './ui/BackdropLayer.astro';
import Breadcrumbs from './ui/Breadcrumbs.astro';
import HeroHeadline from './ui/HeroHeadline.astro';
import SectionHeader from './ui/SectionHeader.astro';

const secondaryLocale = LOCALES.find((locale) => locale !== DEFAULT_LOCALE);
const secondaryOrDefault: Locale = secondaryLocale ?? DEFAULT_LOCALE;
const secondaryPrefix = secondaryLocale ? `/${secondaryLocale}` : '';

function extractJsonLd<T = Record<string, unknown>>(html: string): T[] {
  const results: T[] = [];
  for (const match of html.matchAll(
    /<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi
  )) {
    const raw = match[1].trim();
    if (raw) results.push(JSON.parse(raw) as T);
  }
  return results;
}

describe('.astro component rendering (AstroContainer)', () => {
  const originalStaging = process.env.STAGING_NOINDEX;

  afterEach(() => {
    if (originalStaging === undefined) delete process.env.STAGING_NOINDEX;
    else process.env.STAGING_NOINDEX = originalStaging;
  });

  it('renders Seo.astro with canonical, hreflang alternates, and noindex toggle + STAGING_NOINDEX override', async () => {
    delete process.env.STAGING_NOINDEX;
    const container = await AstroContainer.create();

    const alternatesPricing = secondaryLocale
      ? { [DEFAULT_LOCALE]: '/pricing/', [secondaryLocale]: `${secondaryPrefix}/pricing/` }
      : { [DEFAULT_LOCALE]: '/pricing/' };
    const alternatesHome = secondaryLocale
      ? { [DEFAULT_LOCALE]: '/', [secondaryLocale]: `${secondaryPrefix}/` }
      : { [DEFAULT_LOCALE]: '/' };

    const indexableHtml = await container.renderToString(Seo, {
      props: {
        title: 'Pricing Plans',
        description: 'Transparent client tiers.',
        locale: DEFAULT_LOCALE,
        url: '/pricing/',
        alternates: alternatesPricing,
        siteName: 'Acme Corp',
        preloadImage: {
          href: '/_astro/hero-1280.webp',
          imageSrcSet: '/_astro/hero-480.webp 480w, /_astro/hero-1280.webp 1280w',
          imageSizes: '(min-width: 1280px) 600px, 94vw',
          type: 'image/webp',
        },
      },
      request: new Request('http://localhost:3000/pricing/'),
    });

    expect(indexableHtml).toMatch(/<title\b[^>]*>Pricing Plans \| Acme Corp<\/title>/);
    expect(indexableHtml).toContain('<link rel="canonical"');
    expect(indexableHtml).toContain('rel="preload" as="image"');
    expect(indexableHtml).toContain('imagesrcset="/_astro/hero-480.webp 480w, /_astro/hero-1280.webp 1280w"');
    expect(indexableHtml).toContain('fetchpriority="high"');
    expect(indexableHtml).toContain('hreflang="x-default"');
    expect(indexableHtml).not.toContain('name="robots"');

    const perPageNoindexHtml = await container.renderToString(Seo, {
      props: {
        title: 'Thank You',
        locale: DEFAULT_LOCALE,
        url: '/thank-you/',
        alternates: { [DEFAULT_LOCALE]: '/thank-you/' },
        noindex: true,
      },
      request: new Request('http://localhost:3000/thank-you/'),
    });
    expect(perPageNoindexHtml).toContain('<meta name="robots" content="noindex, nofollow"');

    process.env.STAGING_NOINDEX = 'true';
    const stagingHtml = await container.renderToString(Seo, {
      props: {
        title: 'Home',
        locale: secondaryOrDefault,
        url: `${secondaryPrefix}/`,
        alternates: alternatesHome,
        noindex: false,
      },
      request: new Request(`http://localhost:3000${secondaryPrefix}/`),
    });
    expect(stagingHtml).toContain('<meta name="robots" content="noindex, nofollow"');
  });

  it('renders FaqAccordion.astro HTML details elements and valid FAQPage JSON-LD', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(FaqAccordion, {
      props: {
        locale: secondaryOrDefault,
        heading: 'پرسش‌های متداول',
        emitSchema: true,
        openFirst: true,
        items: [
          {
            question: 'زمان تحویل چقدر است؟',
            answer: 'کمتر از ۵ روز کاری.',
          },
          {
            question: 'آیا پشتیبانی راست‌به‌چپ دارد؟',
            answer: 'بله، به‌صورت بومی.',
          },
        ],
      },
      request: new Request(`http://localhost:3000${secondaryPrefix}/`),
    });

    expect(html).toContain('پرسش‌های متداول');
    expect(html).toContain('<details');
    expect(html).toContain('زمان تحویل چقدر است؟');

    const schemas = extractJsonLd<{ '@type': string; mainEntity: Array<{ name: string }> }>(html);
    expect(schemas).toHaveLength(1);
    expect(schemas[0]['@type']).toBe('FAQPage');
    expect(schemas[0].mainEntity).toHaveLength(2);
    expect(schemas[0].mainEntity[0].name).toBe('زمان تحویل چقدر است؟');
  });

  it('renders ProductShowcaseGrid.astro with category chips and IRT -> IRR x 10 Offer JSON-LD', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(ProductShowcaseGrid, {
      props: {
        locale: secondaryOrDefault,
        heading: 'پکیج‌های خدمات',
        emitSchema: true,
        items: [
          {
            title: 'بسته شرکتی',
            description: 'وب‌سایت چندزبانه سریع و بهینه‌شده',
            category: 'طراحی وب',
            price: 15000000,
            currencySuffix: ' تومان',
            priceCurrency: 'IRT',
            sku: 'PKG-CORP',
            rating: 4.9,
            reviewCount: 18,
          },
          {
            title: 'بسته فروشگاهی',
            description: 'کاتالوگ پیشرفته محصولات',
            category: 'فروشگاه',
            price: 25000000,
            currencySuffix: ' تومان',
            priceCurrency: 'IRT',
          },
        ],
      },
      request: new Request(`http://localhost:3000${secondaryPrefix}/`),
    });

    expect(html).toContain('پکیج‌های خدمات');
    expect(html).toContain('data-product-filter="طراحی وب"');
    expect(html).toContain('data-product-filter="فروشگاه"');

    const schemas = extractJsonLd<{
      '@type': string;
      itemListElement: Array<{
        item: {
          '@type': string;
          name: string;
          offers: { price: number; priceCurrency: string };
        };
      }>;
    }>(html);
    expect(schemas).toHaveLength(1);
    expect(schemas[0]['@type']).toBe('ItemList');
    expect(schemas[0].itemListElement[0].item['@type']).toBe('Product');
    expect(schemas[0].itemListElement[0].item.offers.priceCurrency).toBe('IRR');
    expect(schemas[0].itemListElement[0].item.offers.price).toBe(150000000);
  });

  it('renders Breadcrumbs.astro with single-line flex-nowrap truncation and mobile width containment when truncateLast is enabled', async () => {
    const container = await AstroContainer.create();
    const longTitle = 'The GermanCert Trustmark: Demonstrating B2B Reliability with Verifiable Criteria';
    const html = await container.renderToString(Breadcrumbs, {
      props: {
        locale: DEFAULT_LOCALE,
        surface: 'hero',
        size: 'xs',
        truncateLast: true,
        items: [
          { label: 'Home', href: '/', icon: 'home' },
          { label: 'Blog', href: '/blog/' },
          { label: longTitle },
        ],
      },
      request: new Request('http://localhost:3000/blog/germancert-trustmark-standard/'),
    });

    expect(html).toContain('flex-nowrap');
    expect(html).toContain('max-w-full');
    expect(html).toContain('min-w-0');
    expect(html).toContain('sm:max-w-xs');
    expect(html).toContain('truncate');
    expect(html).toContain(`title="${longTitle}"`);
  });

  it('renders FormFallbackCard on non-compact Hero newsletter forms when unconfigured and preview form when compact', async () => {
    const container = await AstroContainer.create();

    const nonCompactSplit = await container.renderToString(LandingHeroSplit, {
      props: {
        locale: DEFAULT_LOCALE,
        title: 'Launch Faster',
        showInlineSubscribe: true,
        compact: false,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(nonCompactSplit).not.toContain('data-hero-split-sub-form');
    expect(nonCompactSplit).toContain('border-dashed');

    const compactSplit = await container.renderToString(LandingHeroSplit, {
      props: {
        locale: DEFAULT_LOCALE,
        title: 'Launch Faster',
        showInlineSubscribe: true,
        compact: true,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(compactSplit).toContain('data-hero-split-sub-form');
    expect(compactSplit).toContain('data-preview="true"');
    expect(compactSplit).toContain('name="company_website"');
    expect(compactSplit).toContain('m-0');

    const liveSplit = await container.renderToString(LandingHeroSplit, {
      props: {
        locale: DEFAULT_LOCALE,
        title: 'Launch Faster',
        showInlineSubscribe: true,
        compact: false,
        subscribeEndpoint: 'https://api.example.com/newsletter',
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(liveSplit).toContain('data-hero-split-sub-form');
    expect(liveSplit).not.toContain('data-preview="true"');

    const nonCompactPrompt = await container.renderToString(HeroInteractivePrompt, {
      props: {
        locale: DEFAULT_LOCALE,
        mode: 'newsletter',
        title: 'Updates',
        compact: false,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(nonCompactPrompt).not.toContain('data-hero-newsletter-form');
    expect(nonCompactPrompt).toContain('border-dashed');
  });

  it('renders AuthFormCard fallback when unconfigured and includes honeypot + provider metadata when configured', async () => {
    const container = await AstroContainer.create();

    const unconfigured = await container.renderToString(AuthFormCard, {
      props: { locale: DEFAULT_LOCALE },
      request: new Request('http://localhost:3000/'),
    });
    expect(unconfigured).not.toContain('data-auth-form');
    expect(unconfigured).toContain('border-dashed');

    const configured = await container.renderToString(AuthFormCard, {
      props: {
        locale: secondaryOrDefault,
        endpoint: 'https://auth.example.com/login',
      },
      request: new Request(`http://localhost:3000${secondaryPrefix}/`),
    });
    expect(configured).toContain('data-auth-form');
    expect(configured).toContain('data-provider=');
    expect(configured).toContain('name="company_website"');
    expect(configured).toContain('m-0');
  });

  it('renders BackdropLayer, PageSection backdrop, PageHeader, and PageHero modes without forced blurred image', async () => {
    const container = await AstroContainer.create();

    const auroraLayer = await container.renderToString(BackdropLayer, {
      props: { backdrop: 'aurora', surface: 'hero' },
      request: new Request('http://localhost:3000/'),
    });
    expect(auroraLayer).toContain('ui-backdrop-aurora');
    expect(auroraLayer).toContain('data-hero-surface="hero"');

    const stripesLayer = await container.renderToString(BackdropLayer, {
      props: { backdrop: 'stripes', surface: 'default' },
      request: new Request('http://localhost:3000/'),
    });
    expect(stripesLayer).toContain('is-stripes');
    expect(stripesLayer).toContain('data-hero-surface="standard"');

    const spotlightSection = await container.renderToString(PageSection, {
      props: { surface: 'surface', backdrop: 'spotlight' },
      slots: { default: '<p>Section Body</p>' },
      request: new Request('http://localhost:3000/'),
    });
    expect(spotlightSection).toContain('ui-backdrop-spotlight');
    expect(spotlightSection).toContain('Section Body');

    const styledHeader = await container.renderToString(PageHeader, {
      props: {
        title: 'Services Catalog',
        description: 'Configurable header band',
        locale: DEFAULT_LOCALE,
        surface: 'hero',
        backdrop: 'grid',
        bleed: true,
      },
      request: new Request('http://localhost:3000/services/'),
    });
    expect(styledHeader).toContain('bg-hero-base');
    expect(styledHeader).toContain('is-grid');
    expect(styledHeader).toContain('Services Catalog');

    const backdropHero = await container.renderToString(PageHero, {
      props: {
        background: 'backdrop',
        backdrop: 'aurora',
        surface: 'surface',
      },
      slots: { default: '<h1>Clean Backdrop Hero</h1>' },
      request: new Request('http://localhost:3000/blog/'),
    });
    expect(backdropHero).toContain('data-hero-background-mode="backdrop"');
    expect(backdropHero).toContain('ui-backdrop-aurora');
    expect(backdropHero).not.toContain('blur-md');
    expect(backdropHero).not.toContain('<img');

    const sharpImageHero = await container.renderToString(PageHero, {
      props: {
        background: 'image',
        overlay: 'gradient',
      },
      slots: { default: '<h1>Sharp Photo Hero</h1>' },
      request: new Request('http://localhost:3000/blog/'),
    });
    expect(sharpImageHero).toContain('data-hero-background-mode="image"');
    expect(sharpImageHero).toContain('<img');
    expect(sharpImageHero).not.toContain('blur-md');

    const splitHero = await container.renderToString(PageHero, {
      props: {
        layout: 'split',
        background: 'backdrop',
        backdrop: 'dots',
        image: '/assets/placeholder-hero.jpg',
        imageAlt: 'Showcase preview',
      },
      slots: { default: '<h1>Split Hero Title</h1>' },
      request: new Request('http://localhost:3000/projects/'),
    });
    expect(splitHero).toContain('is-dots');
    expect(splitHero).toContain('lg:grid-cols-12');
    expect(splitHero).toContain('alt="Showcase preview"');
    expect(splitHero).not.toContain('blur-md');
  });

  it('renders BrandLogo cleanly for SVG string URLs and SVG ImageMetadata without function stringification', async () => {
    const container = await AstroContainer.create();

    const strLogoHtml = await container.renderToString(BrandLogo, {
      props: {
        lightLogo: '/brand/logo.svg',
        darkLogo: '/brand/logo-dark.svg',
        alt: 'Brand Logo',
        siteName: 'Brand',
        showBrandText: false,
        shouldSyncAlt: true,
        width: 140,
        height: 36,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(strLogoHtml).toContain('src="/brand/logo.svg"');
    expect(strLogoHtml).toContain('src="/brand/logo-dark.svg"');
    expect(strLogoHtml).not.toContain('function');
    expect(strLogoHtml).not.toContain('...args');

    const metaSvgHtml = await container.renderToString(BrandLogo, {
      props: {
        lightLogo: { src: '/_astro/logo.hash.svg', width: 120, height: 32, format: 'svg' },
        alt: 'SVG Meta Brand',
        siteName: 'MetaBrand',
        showBrandText: true,
        shouldSyncAlt: false,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(metaSvgHtml).toContain('src="/_astro/logo.hash.svg"');
    expect(metaSvgHtml).toContain('MetaBrand');
  });

  it('renders TestimonialMarquee, SwipeableTabs, BentoGrid, and PromoBanner new props and class forwarding', async () => {
    const container = await AstroContainer.create();

    const marqueeHtml = await container.renderToString(TestimonialMarquee, {
      props: {
        locale: secondaryOrDefault,
        direction: 'end',
        pauseOnHover: false,
        class: 'custom-marquee-band',
      },
      request: new Request(`http://localhost:3000${secondaryPrefix}/`),
    });
    expect(marqueeHtml).toContain('custom-marquee-band');
    expect(marqueeHtml).toContain('data-direction="end"');
    expect(marqueeHtml).toContain('data-pause-on-hover="false"');

    const tabsHtml = await container.renderToString(SwipeableTabs, {
      props: {
        locale: DEFAULT_LOCALE,
        id: 'iso-tabs',
        class: 'custom-tabs-band',
        tabs: [
          {
            id: 'iso-9001',
            label: 'ISO 9001',
            title: 'Quality Systems',
            description: 'Independent audit framework.',
            cta: { label: 'Read standard', href: '/standards/iso-9001/' },
            image: '/assets/placeholder-iso.jpg',
            imageAlt: 'ISO Audit Certificate',
          },
        ],
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(tabsHtml).toContain('custom-tabs-band');
    expect(tabsHtml).toContain('id="iso-tabs-tab-iso-9001"');
    expect(tabsHtml).toContain('href="/standards/iso-9001/"');
    expect(tabsHtml).toContain('Read standard');
    expect(tabsHtml).toContain('alt="ISO Audit Certificate"');

    const bentoCustomHtml = await container.renderToString(BentoGrid, {
      props: {
        locale: DEFAULT_LOCALE,
        class: 'custom-bento-band',
        sparklineBars: [15, 95],
        chartBars: [25, 85],
        workflowRows: [
          { title: 'Audit Stage 1', subtitle: 'Ready', badge: 'OK', tone: 'success', icon: 'check' },
        ],
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(bentoCustomHtml).toContain('custom-bento-band');
    expect(bentoCustomHtml).toContain('Audit Stage 1');
    expect(bentoCustomHtml).toContain('Ready');
    expect(bentoCustomHtml).toContain('OK');
    expect(bentoCustomHtml).toContain('height: 95%');
    expect(bentoCustomHtml).toContain('height: 85%');

    const bentoCardsHtml = await container.renderToString(BentoGrid, {
      props: {
        locale: DEFAULT_LOCALE,
        heading: 'Custom Bento Cards',
        cards: [
          { metric: '99.99%', title: 'Zero Downtime', badge: 'SLA' },
          { title: 'Isolated Security', description: 'Defense in depth.', icon: 'lock' },
          { title: 'Edge Caching', description: 'Sub-20ms TTFB.', icon: 'bolt' },
          { title: 'Realtime Metrics', description: 'Live traffic view.', icon: 'sparkles' },
          { title: 'Shared Workflows', description: 'Role-based signoff.', icon: 'users' },
        ],
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(bentoCardsHtml).toContain('Custom Bento Cards');
    expect(bentoCardsHtml).toContain('99.99%');
    expect(bentoCardsHtml).toContain('Zero Downtime');
    expect(bentoCardsHtml).toContain('Isolated Security');
    expect(bentoCardsHtml).toContain('Realtime Metrics');
    expect(bentoCardsHtml).toContain('Shared Workflows');

    const promoHtml = await container.renderToString(PromoBanner, {
      props: {
        locale: DEFAULT_LOCALE,
        surface: 'surface',
        class: 'custom-promo-band',
        message: 'Surface Banner Notice',
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(promoHtml).toContain('custom-promo-band');
    expect(promoHtml).toContain('Surface Banner Notice');
    expect(promoHtml).toContain('bg-surface text-fg');
  });

  it('renders HomeHero with zero props or headingTag="h2" and renders dual-row TestimonialMarquee tracks', async () => {
    const container = await AstroContainer.create();

    const defaultHeroHtml = await container.renderToString(HomeHero, {
      props: {},
      request: new Request('http://localhost:3000/'),
    });
    expect(defaultHeroHtml).toContain('<h1');
    expect(defaultHeroHtml).not.toContain('data-trig');
    expect(defaultHeroHtml).toContain('hero-enter-lcp');

    const customHeroHtml = await container.renderToString(HomeHero, {
      props: {
        id: 'sec-hero',
        headingTag: 'h2',
        surface: 'surface',
        backdrop: 'aurora',
        titleLead: 'Certified Quality',
        titleAccent: 'for Europe',
        primaryCta: { label: 'Book Audit', href: '/contact/' },
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(customHeroHtml).toContain('<h2');
    expect(customHeroHtml).not.toContain('<h1');
    expect(customHeroHtml).toContain('Certified Quality');
    expect(customHeroHtml).toContain('for Europe');
    expect(customHeroHtml).toContain('Book Audit');

    const dualMarqueeHtml = await container.renderToString(TestimonialMarquee, {
      props: {
        surface: 'surface',
        direction: 'start',
        speed: 0.8,
        items: [{ quote: 'Primary track feedback', author: 'Alice Weber', role: 'CTO' }],
        secondaryItems: [{ quote: 'Secondary track feedback', author: 'Jonas Klein', role: 'Lead' }],
        secondarySpeed: 1.2,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(dualMarqueeHtml).toContain('data-embla-track="primary"');
    expect(dualMarqueeHtml).toContain('data-embla-track="secondary"');
    expect(dualMarqueeHtml).toContain('data-direction="start"');
    expect(dualMarqueeHtml).toContain('data-direction="end"');
    expect(dualMarqueeHtml).toContain('data-speed="1.2"');
    expect(dualMarqueeHtml).toContain('from-surface');
    expect(dualMarqueeHtml).toContain('Primary track feedback');
    expect(dualMarqueeHtml).toContain('Secondary track feedback');
  });

  it('renders HeroHeadline accent styles, HeroFloatingOrbSplit layers, BackdropLayer image masks, and geometric PageHero', async () => {
    const container = await AstroContainer.create();

    const highlightHeadline = await container.renderToString(HeroHeadline, {
      props: {
        tag: 'h1',
        lead: 'Enterprise',
        accent: 'Precision',
        accentStyle: 'highlight',
        accentNoWrap: true,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(highlightHeadline).toContain('data-hero-headline-accent="highlight"');
    expect(highlightHeadline).toContain('whitespace-nowrap');
    expect(highlightHeadline).toContain('text-primary');

    const pillHeadline = await container.renderToString(HeroHeadline, {
      props: {
        tag: 'h2',
        lead: 'Certified',
        accent: 'ISO 9001',
        accentStyle: 'pill',
        accentNoWrap: false,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(pillHeadline).toContain('data-hero-headline-accent="pill"');
    expect(pillHeadline).toContain('border-primary/25');
    expect(pillHeadline).not.toContain('whitespace-nowrap');

    const orbHeroHtml = await container.renderToString(HeroFloatingOrbSplit, {
      props: {
        locale: DEFAULT_LOCALE,
        title: 'Engineered',
        titleAccent: 'Flow',
        accentStyle: 'underline',
        orbTone: 'accent',
        orbZIndex: 10,
        mediaZIndex: 20,
        cardsZIndex: 30,
        progressCardNowrap: true,
        flat: true,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(orbHeroHtml).toContain('data-flat="true"');
    expect(orbHeroHtml).toContain('data-hero-headline-accent="underline"');
    expect(orbHeroHtml).toContain('whitespace-nowrap');
    expect(orbHeroHtml).toContain('sm:min-w-52');

    const maskedBackdrop = await container.renderToString(BackdropLayer, {
      props: {
        backdrop: 'grid',
        backdropImage: '/assets/placeholder-hero.jpg',
        backdropImageOpacity: 0.25,
        backdropMask: 'fade-bottom',
        glow: false,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(maskedBackdrop).toContain('data-backdrop-image-mask="fade-bottom"');
    expect(maskedBackdrop).toContain('opacity: 0.25');
    expect(maskedBackdrop).not.toContain('hero-glow-');

    const geometricHero = await container.renderToString(PageHero, {
      props: {
        background: 'geometric',
        icon: 'shield-check',
        surface: 'hero',
      },
      slots: { default: '<h1>Geometric Collection Hero</h1>' },
      request: new Request('http://localhost:3000/'),
    });
    expect(geometricHero).toContain('data-hero-background-mode="geometric"');
    expect(geometricHero).toContain('data-hero-geometric');
    expect(geometricHero).toContain('ui-backdrop-pattern');
    expect(geometricHero).toContain('is-grid');
    expect(geometricHero).toContain('data-hero-watermark');
  });

  it('renders BrandLogo dark backing/truncation, FaqAccordion singleOpen/sideCard, BentoGrid line chart/flat, CtaBanner flat, and ContactSplitSection preview mode', async () => {
    const container = await AstroContainer.create();

    const adaptiveLogoHtml = await container.renderToString(BrandLogo, {
      props: {
        lightLogo: '/brand/monochrome-logo.png',
        alt: 'Monochrome Brand',
        siteName: 'Monochrome Brand Name',
        showBrandText: true,
        shouldSyncAlt: false,
        adaptiveDarkBacking: 'auto',
        truncateText: 'mobile',
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(adaptiveLogoHtml).toContain('data-adaptive-dark-backing="true"');
    expect(adaptiveLogoHtml).toContain('max-sm:truncate');

    const faqEnhancedHtml = await container.renderToString(FaqAccordion, {
      props: {
        locale: DEFAULT_LOCALE,
        heading: 'FAQ',
        singleOpen: true,
        stickyHeader: true,
        sideCard: {
          icon: 'mail',
          title: 'Still have questions?',
          description: 'Reach our architecture team directly.',
          cta: { label: 'Contact Support', href: '/contact/' },
        },
        items: [
          { question: 'Q1', answer: 'A1' },
          { question: 'Q2', answer: 'A2' },
        ],
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(faqEnhancedHtml).toContain('data-accordion-single="true"');
    expect(faqEnhancedHtml).toContain('name="accordion-');
    expect(faqEnhancedHtml).toContain('lg:sticky lg:top-24');
    expect(faqEnhancedHtml).toContain('Still have questions?');
    expect(faqEnhancedHtml).toContain('Contact Support');

    const bentoLineFlatHtml = await container.renderToString(BentoGrid, {
      props: {
        locale: DEFAULT_LOCALE,
        chartType: 'line',
        flat: true,
        chartBars: [20, 45, 70, 95],
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(bentoLineFlatHtml).toContain('data-bento-line-chart');
    expect(bentoLineFlatHtml).toContain('data-flat="true"');
    const lineChartStart = bentoLineFlatHtml.indexOf('data-bento-line-chart');
    const lineChartEnd = bentoLineFlatHtml.indexOf('</article>', lineChartStart);
    expect(lineChartEnd).toBeGreaterThan(lineChartStart);
    const lineChartSegment = bentoLineFlatHtml.slice(lineChartStart, lineChartEnd);
    expect(lineChartSegment).not.toMatch(/<svg[\s>]/i);
    const nonTablerSvgs =
      bentoLineFlatHtml.match(/<svg\b[^>]*>/gi)?.filter((tag) => !tag.includes('tabler-icon')) ?? [];
    expect(nonTablerSvgs).toEqual([]);
    expect(bentoLineFlatHtml).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);

    const flatCtaHtml = await container.renderToString(CtaBanner, {
      props: {
        locale: DEFAULT_LOCALE,
        surface: 'subtle',
        flat: true,
        title: 'Clean Editorial Callout',
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(flatCtaHtml).toContain('data-flat="true"');
    expect(flatCtaHtml).toContain('data-hero-surface="standard"');
    expect(flatCtaHtml).toContain('bg-surface/65');

    const contactPreviewHtml = await container.renderToString(ContactSplitSection, {
      props: {
        locale: DEFAULT_LOCALE,
        heading: 'Interactive Demo Form',
        preview: true,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(contactPreviewHtml).toContain('data-preview="true"');
    expect(contactPreviewHtml).toContain('data-contact-preview-fill');
    expect(contactPreviewHtml).toContain('<form');
  });

  it('renders custom language switcher & drawer locale ordering, menu item icons with data-nav-label, and mobile-safe .text-safe typography', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const container = await AstroContainer.create();

    if (secondaryLocale) {
      const customOrder = [secondaryLocale, DEFAULT_LOCALE] as readonly Locale[];
      const alternates: Partial<Record<Locale, string>> = {
        [DEFAULT_LOCALE]: '/',
        [secondaryLocale]: `${secondaryPrefix}/`,
      };

      const switcherHtml = await container.renderToString(LanguageSwitcher, {
        props: {
          currentLocale: DEFAULT_LOCALE,
          alternates,
          locales: customOrder,
        },
        request: new Request('http://localhost:3000/'),
      });
      const firstIdx = switcherHtml.indexOf(`data-target="${secondaryPrefix}/"`);
      const secondIdx = switcherHtml.indexOf('data-target="/"');
      expect(firstIdx).toBeGreaterThan(-1);
      expect(secondIdx).toBeGreaterThan(firstIdx);

      const drawerHtml = await container.renderToString(DefaultMobileDrawer, {
        props: {
          locale: DEFAULT_LOCALE,
          url: '/',
          homeHref: '/',
          siteName: 'Test Site',
          locales: customOrder,
          drawerNav: [],
          alternates,
          brandLogo: {},
          logoAlt: 'Logo',
          showBrandText: true,
          shouldSyncAlt: false,
          showSearch: false,
          showLanguageSwitcher: true,
        },
        request: new Request('http://localhost:3000/'),
      });
      const langSectionStart = drawerHtml.indexOf('data-drawer-language-section');
      const drawerLangHtml = drawerHtml.slice(langSectionStart);
      const dFirstIdx = drawerLangHtml.indexOf(`data-target="${secondaryPrefix}/"`);
      const dSecondIdx = drawerLangHtml.indexOf('data-target="/"');
      expect(dFirstIdx).toBeGreaterThan(-1);
      expect(dSecondIdx).toBeGreaterThan(dFirstIdx);
    }

    const leafNavHtml = await container.renderToString(HorizontalNavItem, {
      props: {
        item: {
          key: 'features',
          label: 'Features',
          href: '/features/',
          icon: 'sparkles',
          active: false,
        },
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(leafNavHtml).toContain('<svg');
    expect(leafNavHtml).toContain('data-nav-label');
    expect(leafNavHtml).toContain('Features');

    const branchNavHtml = await container.renderToString(HeaderMenuBranch, {
      props: {
        item: {
          key: 'docs',
          label: 'Documentation',
          href: '/docs/',
          icon: 'book-open',
          active: false,
        },
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(branchNavHtml).toContain('<svg');
    expect(branchNavHtml).toContain('data-nav-label');
    expect(branchNavHtml).toContain('Documentation');

    const footerNavHtml = await container.renderToString(FooterMenuNode, {
      props: {
        item: {
          key: 'github',
          label: 'GitHub',
          href: 'https://github.com/acme',
          icon: 'brand-github',
          external: true,
          active: false,
        },
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(footerNavHtml).toContain('<svg');
    expect(footerNavHtml).toContain('data-nav-label');
    expect(footerNavHtml).toContain('GitHub');

    const headlineHtml = await container.renderToString(HeroHeadline, {
      props: {
        tag: 'h1',
        lead: 'SuperLongUnbrokenHeadlineTokenForMobileOverflowPrevention',
        accent: 'SubAccentToken',
        accentNoWrap: true,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(headlineHtml).toContain('text-safe');
    expect(headlineHtml).toContain('sm:whitespace-nowrap');

    const sectionHeaderHtml = await container.renderToString(SectionHeader, {
      props: {
        eyebrow: 'Capabilities',
        heading: 'Responsive Section Title',
        subheading: 'Responsive Section Subtitle',
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(sectionHeaderHtml).toContain('text-safe');

    const heroCopyHtml = await container.renderToString(HeroCopy, {
      props: {
        title: 'Hero Title',
        description: 'Hero Description',
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(heroCopyHtml).toContain('text-safe');

    const pageHeaderHtml = await container.renderToString(PageHeader, {
      props: {
        title: 'Page Title',
        description: 'Page Description',
        kicker: 'Overview',
        locale: DEFAULT_LOCALE,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(pageHeaderHtml).toContain('text-safe');

    const globalCss = fs.readFileSync(path.resolve(process.cwd(), 'src/styles/global.css'), 'utf-8');
    const textSafeMatch = globalCss.match(/\.text-safe\s*\{([^}]*)\}/);
    expect(textSafeMatch).not.toBeNull();
    expect(textSafeMatch![1]).toContain('min-width: 0');
    expect(textSafeMatch![1]).toContain('max-width: 100%');
    expect(textSafeMatch![1]).toContain('overflow-wrap: anywhere');
    expect(textSafeMatch![1]).toContain('word-break: normal');
    expect(textSafeMatch![1]).not.toContain('break-all');
  });

  it('collapses >5 header nav items into More dropdown on DefaultHeader while keeping DefaultMobileDrawer flat', async () => {
    const container = await AstroContainer.create();
    const makeItems = (count: number) =>
      Array.from({ length: count }, (_, idx) => ({
        key: `nav-${idx + 1}`,
        label: `Section ${idx + 1}`,
        href: `/section-${idx + 1}/`,
        icon: 'sparkles',
        active: false,
      }));

    const fiveItems = makeItems(5);
    const fiveHeaderHtml = await container.renderToString(DefaultHeader, {
      props: {
        locale: DEFAULT_LOCALE,
        url: '/',
        homeHref: '/',
        siteName: 'Test Site',
        headerNav: fiveItems,
        brandLogo: {},
        logoAlt: 'Logo',
        showBrandText: true,
        shouldSyncAlt: false,
        showSearch: false,
        alternates: { [DEFAULT_LOCALE]: '/' },
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(fiveHeaderHtml).not.toContain('data-nav-item="more"');
    expect(fiveHeaderHtml).toContain('data-nav-link="nav-5"');

    const sevenItems = [
      ...makeItems(5),
      {
        key: 'resources',
        label: 'Resources',
        icon: 'layers',
        active: false,
        displayMode: 'dropdown' as const,
        children: [
          {
            key: 'guides',
            label: 'Guides',
            href: '/guides/',
            icon: 'book-open',
            active: false,
          },
        ],
      },
      {
        key: 'contact',
        label: 'Contact',
        href: '/contact/',
        icon: 'mail',
        active: false,
      },
    ];

    const overflowHeaderHtml = await container.renderToString(DefaultHeader, {
      props: {
        locale: DEFAULT_LOCALE,
        url: '/',
        homeHref: '/',
        siteName: 'Test Site',
        headerNav: sevenItems,
        brandLogo: {},
        logoAlt: 'Logo',
        showBrandText: true,
        shouldSyncAlt: false,
        showSearch: false,
        alternates: { [DEFAULT_LOCALE]: '/' },
      },
      request: new Request('http://localhost:3000/'),
    });

    const moreIdx = overflowHeaderHtml.indexOf('data-nav-item="more"');
    expect(moreIdx).toBeGreaterThan(-1);
    const beforeMoreHtml = overflowHeaderHtml.slice(0, moreIdx);
    const moreSubtreeHtml = overflowHeaderHtml.slice(moreIdx);

    expect(beforeMoreHtml).toContain('data-nav-link="nav-1"');
    expect(beforeMoreHtml).toContain('data-nav-link="nav-4"');
    expect(beforeMoreHtml).not.toContain('data-nav-link="nav-5"');
    expect(moreSubtreeHtml).toContain('data-dropdown-label="more"');
    expect(moreSubtreeHtml).toContain(m.nav_more({}, { locale: DEFAULT_LOCALE }));
    expect(moreSubtreeHtml).toContain('data-nav-link="nav-5"');
    expect(moreSubtreeHtml).toContain('data-nav-link="guides"');
    expect(moreSubtreeHtml).toContain('data-nav-link="contact"');

    if (secondaryLocale) {
      const secondaryOverflowHeaderHtml = await container.renderToString(DefaultHeader, {
        props: {
          locale: secondaryLocale,
          url: `${secondaryPrefix}/`,
          homeHref: `${secondaryPrefix}/`,
          siteName: 'Test Secondary Site',
          headerNav: sevenItems,
          brandLogo: {},
          logoAlt: 'Logo',
          showBrandText: true,
          shouldSyncAlt: false,
          showSearch: false,
          alternates: { [DEFAULT_LOCALE]: '/', [secondaryLocale]: `${secondaryPrefix}/` } as Partial<Record<Locale, string>>,
        },
        request: new Request(`http://localhost:3000${secondaryPrefix}/`),
      });
      expect(secondaryOverflowHeaderHtml).toContain('data-dropdown-label="more"');
      expect(secondaryOverflowHeaderHtml).toContain(m.nav_more({}, { locale: secondaryLocale }));
    }

    const drawerHtml = await container.renderToString(DefaultMobileDrawer, {
      props: {
        locale: DEFAULT_LOCALE,
        url: '/',
        homeHref: '/',
        siteName: 'Test Site',
        drawerNav: sevenItems,
        alternates: { [DEFAULT_LOCALE]: '/' },
        brandLogo: {},
        logoAlt: 'Logo',
        showBrandText: true,
        shouldSyncAlt: false,
        showSearch: false,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(drawerHtml).not.toContain('data-nav-item="more"');
    expect(drawerHtml).not.toContain('data-dropdown-label="more"');
    expect(drawerHtml).toContain('data-nav-link="nav-5"');
    expect(drawerHtml).toContain('data-nav-link="contact"');

    const capThreeHtml = await container.renderToString(DefaultHeader, {
      props: {
        locale: DEFAULT_LOCALE,
        url: '/',
        homeHref: '/',
        siteName: 'Test Site',
        headerNav: fiveItems,
        maxHeaderItems: 3,
        brandLogo: {},
        logoAlt: 'Logo',
        showBrandText: true,
        shouldSyncAlt: false,
        showSearch: false,
        alternates: { [DEFAULT_LOCALE]: '/' },
      },
      request: new Request('http://localhost:3000/'),
    });
    const capThreeMoreIdx = capThreeHtml.indexOf('data-nav-item="more"');
    expect(capThreeMoreIdx).toBeGreaterThan(-1);
    expect(capThreeHtml.slice(0, capThreeMoreIdx)).toContain('data-nav-link="nav-2"');
    expect(capThreeHtml.slice(0, capThreeMoreIdx)).not.toContain('data-nav-link="nav-3"');
    expect(capThreeHtml.slice(capThreeMoreIdx)).toContain('data-nav-link="nav-3"');

    const capSevenHtml = await container.renderToString(DefaultHeader, {
      props: {
        locale: DEFAULT_LOCALE,
        url: '/',
        homeHref: '/',
        siteName: 'Test Site',
        headerNav: sevenItems,
        maxHeaderItems: 7,
        brandLogo: {},
        logoAlt: 'Logo',
        showBrandText: true,
        shouldSyncAlt: false,
        showSearch: false,
        alternates: { [DEFAULT_LOCALE]: '/' },
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(capSevenHtml).not.toContain('data-nav-item="more"');
    expect(capSevenHtml).toContain('data-nav-link="contact"');
  });

  it('renders HeroFloatingOrbSplit cutout/floating mode, CtaBanner compact variant, and ExecutiveFooter across landmark & preview modes', async () => {
    const container = await AstroContainer.create();

    const orbCutoutHtml = await container.renderToString(HeroFloatingOrbSplit, {
      props: {
        locale: secondaryOrDefault,
        surface: 'hero',
        mediaStyle: 'cutout',
        partnerLayout: 'floating',
        partnerBarTone: 'accent',
        accentBar: true,
        orbZIndex: 1,
        ringZIndex: 2,
        imageZIndex: 10,
        playBadgeZIndex: 20,
        titleHighlight: 'German Quality Assurance',
        highlightTone: 'accent',
        titleLead: 'ISO Management Systems,',
        titleSecondary: 'Audited Locally.\nRecognized Globally.',
        partnerLogos: [
          { name: 'DAkkS', tag: 'Accredited', icon: 'shield' },
          { name: 'IAF MLA', tag: 'Mutual Recognition', icon: 'globe' },
          { name: 'TÜV', tag: 'Audit Network', icon: 'award' },
          { name: 'ISO', tag: '9001 · 14001 · 45001', icon: 'lock' },
        ],
      },
      request: new Request(`http://localhost:3000${secondaryPrefix || '/'}`),
    });

    expect(orbCutoutHtml).toContain('lg:ltr:translate-x-1/12 lg:rtl:-translate-x-1/12');
    expect(orbCutoutHtml).toContain('hero-orb-floating-bar');
    expect(orbCutoutHtml).toContain('Mutual Recognition');
    expect(orbCutoutHtml).toContain('Recognized Globally.');
    expect(orbCutoutHtml).toContain('rtl:bg-linear-l');
    expect(orbCutoutHtml).toContain('z-10');
    expect(orbCutoutHtml).toContain('z-20');
    expect(orbCutoutHtml).toContain('text-safe');

    const ctaCompactHtml = await container.renderToString(CtaBanner, {
      props: {
        locale: DEFAULT_LOCALE,
        variant: 'compact',
        accentBar: true,
        surface: 'hero',
        eyebrow: 'Take The Next Step',
        title: 'Ready to certify your standards?',
        description: 'Request a tailored audit roadmap and transparent fee structure.',
        primaryCta: { label: 'Apply Now', href: '/contact', icon: 'arrow-right' },
        secondaryCta: { label: 'Call Us', href: 'tel:+4930123456', icon: 'phone', variant: 'secondary' },
      },
      request: new Request('http://localhost:3000/'),
    });

    expect(ctaCompactHtml).toContain('data-cta-variant="compact"');
    expect(ctaCompactHtml).toContain('max-w-2xl');
    expect(ctaCompactHtml).toContain('rtl:bg-linear-l');
    expect(ctaCompactHtml).toContain('text-safe');
    expect(ctaCompactHtml).toContain('Apply Now');

    const footerLandmarkHtml = await container.renderToString(ExecutiveFooter, {
      props: {
        locale: DEFAULT_LOCALE,
        url: '/',
        homeHref: '/',
        siteName: 'Northstar Systems',
        email: 'hello@northstar.example',
        phone: '+49 30 901820',
        whatsapp: '+49 170 5550199',
        highlights: [
          { code: 'ISO 9001', label: 'Quality Management', href: '/features' },
        ],
      },
      request: new Request('http://localhost:3000/'),
    });

    expect(footerLandmarkHtml).toContain('<footer');
    expect(footerLandmarkHtml).toContain('data-executive-footer="landmark"');
    expect(footerLandmarkHtml).toContain('id="footer-rights"');
    expect(footerLandmarkHtml).toMatch(/<bdi\b[^>]*dir="ltr"[^>]*>\s*ISO 9001\s*<\/bdi>/);
    expect(footerLandmarkHtml).toMatch(/<bdi\b[^>]*dir="ltr"[^>]*>\s*hello@northstar\.example\s*<\/bdi>/);

    const footerPreviewHtml = await container.renderToString(ExecutiveFooter, {
      props: {
        locale: secondaryOrDefault,
        url: `${secondaryPrefix || '/'}`,
        preview: true,
        accentBar: true,
        backdrop: 'grid',
      },
      request: new Request(`http://localhost:3000${secondaryPrefix || '/'}`),
    });

    expect(footerPreviewHtml).not.toContain('<footer');
    expect(footerPreviewHtml).toContain('role="region"');
    expect(footerPreviewHtml).toContain('data-executive-footer="preview"');
    expect(footerPreviewHtml).not.toContain('id="footer-rights"');
    expect(footerPreviewHtml).toContain('text-safe');
  });

  it('renders solid accentStyle cleanly in HeroHeadline and HomeHero without gradient text clipping', async () => {
    const container = await AstroContainer.create();
    const headlineHtml = await container.renderToString(HeroHeadline, {
      props: {
        headingTag: 'h1',
        lead: 'Build Faster',
        accent: 'Without Bloat',
        accentStyle: 'solid',
        surface: 'hero',
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(headlineHtml).toContain('data-hero-headline-accent="solid"');
    expect(headlineHtml).toContain('text-accent');
    expect(headlineHtml).not.toContain('bg-clip-text');

    const homeHeroHtml = await container.renderToString(HomeHero, {
      props: {
        locale: DEFAULT_LOCALE,
        headline: 'Solid Hero',
        accent: 'Contrast',
        accentStyle: 'solid',
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(homeHeroHtml).toContain('data-hero-headline-accent="solid"');
    expect(homeHeroHtml).toContain('hero-enter-lcp');
  });

  it('renders SiteTopBanner.astro with responsive Desktop/Tablet/Mobile visibility classes and item inheritance', async () => {
    const container = await AstroContainer.create();

    const mobileHiddenHtml = await container.renderToString(SiteTopBanner, {
      props: {
        locale: DEFAULT_LOCALE,
        url: '/',
        bannerConfig: {
          enabled: true,
          id: 'promo-desktop-tablet',
          message: 'Desktop & Tablet only notice',
          showDesktop: true,
          showTablet: true,
          showMobile: false,
        },
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(mobileHiddenHtml).toContain('data-show-desktop="true"');
    expect(mobileHiddenHtml).toContain('data-show-tablet="true"');
    expect(mobileHiddenHtml).toContain('data-show-mobile="false"');
    expect(mobileHiddenHtml).toMatch(/class="[^"]*\bhidden\b[^"]*\bmd:flex\b[^"]*"/);

    const stackedHtml = await container.renderToString(SiteTopBanner, {
      props: {
        locale: DEFAULT_LOCALE,
        url: '/',
        bannerConfig: {
          enabled: true,
          showDesktop: true,
          showTablet: true,
          showMobile: true,
          items: [
            {
              id: 'skip-tablet',
              enabled: true,
              message: 'Desktop and Mobile only',
              showDesktop: true,
              showTablet: false,
              showMobile: true,
            },
            {
              id: 'hidden-everywhere',
              enabled: true,
              message: 'Should not render',
              showDesktop: false,
              showTablet: false,
              showMobile: false,
            },
          ],
        },
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(stackedHtml).toContain('data-top-banner-id="skip-tablet"');
    expect(stackedHtml).toMatch(/class="[^"]*\bflex\b[^"]*\bmd:hidden\b[^"]*\blg:flex\b[^"]*"/);
    expect(stackedHtml).not.toContain('hidden-everywhere');
    expect(stackedHtml).not.toContain('Should not render');
  });

  it('renders custom BentoGrid cards list without falling back to starter defaults for omitted slots', async () => {
    const container = await AstroContainer.create();

    const partialCardsHtml = await container.renderToString(BentoGrid, {
      props: {
        locale: DEFAULT_LOCALE,
        heading: 'Custom Bento',
        cards: [
          { slot: 'metric', metric: '99.9%', title: 'SLA Uptime', badge: 'Verified' },
          { slot: 'security', title: 'Zero Trust', description: 'Strict isolation.' },
          {
            slot: 'collaboration',
            title: 'Global Editorial',
            description: 'Team approvals.',
            workflowRows: [{ icon: 'check', tone: 'success', title: 'QA Gate', subtitle: 'Ready', badge: 'OK' }],
          },
        ],
      },
      request: new Request('http://localhost:3000/'),
    });

    expect((partialCardsHtml.match(/data-bento-card/g) ?? []).length).toBe(3);
    expect(partialCardsHtml).toContain('Custom Bento');
    expect(partialCardsHtml).toContain('SLA Uptime');
    expect(partialCardsHtml).toContain('Zero Trust');
    expect(partialCardsHtml).toContain('Global Editorial');
    expect(partialCardsHtml).toContain('QA Gate');
    expect(partialCardsHtml).not.toContain(m.block_bento_grid_3_title({}, { locale: DEFAULT_LOCALE }));
    expect(partialCardsHtml).not.toContain(m.block_bento_grid_4_title({}, { locale: DEFAULT_LOCALE }));
  });
});


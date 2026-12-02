import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { afterEach, describe, expect, it } from 'vitest';
import type { Locale } from '../i18n/locales';
import AuthFormCard from './blocks/AuthFormCard.astro';
import BentoGrid from './blocks/BentoGrid.astro';
import FaqAccordion from './blocks/FaqAccordion.astro';
import HeroInteractivePrompt from './blocks/HeroInteractivePrompt.astro';
import HomeHero from './blocks/HomeHero.astro';
import LandingHeroSplit from './blocks/LandingHeroSplit.astro';
import ProductShowcaseGrid from './blocks/ProductShowcaseGrid.astro';
import PromoBanner from './blocks/PromoBanner.astro';
import SwipeableTabs from './blocks/SwipeableTabs.astro';
import TestimonialMarquee from './blocks/TestimonialMarquee.astro';
import BrandLogo from './core/BrandLogo.astro';
import Seo from './core/Seo.astro';
import PageHeader from './core/PageHeader.astro';
import PageHero from './core/PageHero.astro';
import PageSection from './core/PageSection.astro';
import BackdropLayer from './ui/BackdropLayer.astro';
import Breadcrumbs from './ui/Breadcrumbs.astro';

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

    const indexableHtml = await container.renderToString(Seo, {
      props: {
        title: 'Pricing Plans',
        description: 'Transparent client tiers.',
        locale: 'en' as Locale,
        url: '/pricing/',
        alternates: { en: '/pricing/', fa: '/fa/تعرفه/' },
        siteName: 'Acme Corp',
      },
      request: new Request('http://localhost:3000/pricing/'),
    });

    expect(indexableHtml).toMatch(/<title\b[^>]*>Pricing Plans \| Acme Corp<\/title>/);
    expect(indexableHtml).toContain('<link rel="canonical"');
    expect(indexableHtml).toContain('hreflang="x-default"');
    expect(indexableHtml).not.toContain('name="robots"');

    const perPageNoindexHtml = await container.renderToString(Seo, {
      props: {
        title: 'Thank You',
        locale: 'en' as Locale,
        url: '/thank-you/',
        alternates: { en: '/thank-you/' },
        noindex: true,
      },
      request: new Request('http://localhost:3000/thank-you/'),
    });
    expect(perPageNoindexHtml).toContain('<meta name="robots" content="noindex, nofollow"');

    process.env.STAGING_NOINDEX = 'true';
    const stagingHtml = await container.renderToString(Seo, {
      props: {
        title: 'Home',
        locale: 'fa' as Locale,
        url: '/fa/',
        alternates: { en: '/', fa: '/fa/' },
        noindex: false,
      },
      request: new Request('http://localhost:3000/fa/'),
    });
    expect(stagingHtml).toContain('<meta name="robots" content="noindex, nofollow"');
  });

  it('renders FaqAccordion.astro HTML details elements and valid FAQPage JSON-LD', async () => {
    const container = await AstroContainer.create();
    const html = await container.renderToString(FaqAccordion, {
      props: {
        locale: 'fa' as Locale,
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
      request: new Request('http://localhost:3000/fa/'),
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
        locale: 'fa' as Locale,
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
      request: new Request('http://localhost:3000/fa/'),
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
        locale: 'en',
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
        locale: 'en',
        title: 'Launch Faster',
        showInlineSubscribe: true,
        compact: false,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(nonCompactSplit).not.toContain('data-hero-split-sub-form');
    expect(nonCompactSplit).toMatch(/mailto:|Newsletter sign-ups are not available yet/);

    const compactSplit = await container.renderToString(LandingHeroSplit, {
      props: {
        locale: 'en',
        title: 'Launch Faster',
        showInlineSubscribe: true,
        compact: true,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(compactSplit).toContain('data-hero-split-sub-form');
    expect(compactSplit).toContain('data-preview="true"');
    expect(compactSplit).toContain('name="company_website"');
    expect(compactSplit).toContain('m-0!');

    const liveSplit = await container.renderToString(LandingHeroSplit, {
      props: {
        locale: 'en',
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
        locale: 'en',
        mode: 'newsletter',
        title: 'Updates',
        compact: false,
      },
      request: new Request('http://localhost:3000/'),
    });
    expect(nonCompactPrompt).not.toContain('data-hero-newsletter-form');
    expect(nonCompactPrompt).toMatch(/mailto:|Newsletter sign-ups are not available yet/);
  });

  it('renders AuthFormCard fallback when unconfigured and includes honeypot + provider metadata when configured', async () => {
    const container = await AstroContainer.create();

    const unconfigured = await container.renderToString(AuthFormCard, {
      props: { locale: 'en' },
      request: new Request('http://localhost:3000/'),
    });
    expect(unconfigured).not.toContain('data-auth-form');
    expect(unconfigured).toMatch(/mailto:|Account sign-in is not enabled/);

    const configured = await container.renderToString(AuthFormCard, {
      props: {
        locale: 'fa',
        endpoint: 'https://auth.example.com/login',
      },
      request: new Request('http://localhost:3000/fa/'),
    });
    expect(configured).toContain('data-auth-form');
    expect(configured).toContain('data-provider=');
    expect(configured).toContain('name="company_website"');
    expect(configured).toContain('m-0!');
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
        locale: 'en' as Locale,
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
        locale: 'fa',
        direction: 'end',
        pauseOnHover: false,
        class: 'custom-marquee-band',
      },
      request: new Request('http://localhost:3000/fa/'),
    });
    expect(marqueeHtml).toContain('custom-marquee-band');
    expect(marqueeHtml).toContain('data-direction="end"');
    expect(marqueeHtml).toContain('data-pause-on-hover="false"');

    const tabsHtml = await container.renderToString(SwipeableTabs, {
      props: {
        locale: 'en',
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
        locale: 'en',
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

    const promoHtml = await container.renderToString(PromoBanner, {
      props: {
        locale: 'en',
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
    expect(defaultHeroHtml).toContain('data-trig-stagger');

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
});

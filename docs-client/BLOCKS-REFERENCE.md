# Client Blocks & Components Reference

> Auto-generated from component TypeScript `interface Props` (`npm run blocks:catalog`).
> Use these blocks in `ui.homeSections` (`client/config.json`) or page MDX frontmatter `sections: [{ block, props }]` via `SectionComposer`.

## Shared Conventions

- **Shared Section Props** (all 29 blocks): `id?: string`, `locale?: Locale`, `surface?: "default" | "hero" | "surface" | "subtle"`, `spacing?: "sm" | "md" | "lg"`, `contained?: boolean`, `class?: string`. Alternate `default` and `surface`/`subtle` across adjacent bands.
- **Shared Hero Props** (all 7 Hero blocks): `backdrop?: "glow" | "grid" | "dots" | "orbital" | "wash" | "noise" | "net" | "none"`, `framedRails?: "none" | "dashed" | "solid"`, `parallaxImage?: Image`, `parallaxAlt?: string`, `parallaxSpeed?: "subtle" | "medium" | "deep"`, `parallaxOverlay?: "hero" | "gradient" | "dark" | "subtle"`, `topBanner?: { badge?, label, href?, ctaLabel? }`, `showPreviewNav?: boolean`, `previewNavVariant?: "minimal" | "pill"`, `previewBrand?: string`, `previewLinks?: { label, href }[]`, `previewCta?: HeroCtaAction`, `headingTag?: "h1" | "h2"` (auto-assigned by `SectionComposer`), `compact?: boolean`.
- **Common Object Shapes**: `HeroCtaAction` (`{ label, href, icon?, variant?: "primary"|"secondary"|"outline"|"ghost", external? }`), `ActionLink` (`CtaAction` / `AboutCtaAction` / `ParallaxAction` / `ProcessCta` / `PromoBannerCta`: `{ label, href, icon?, external? }`), `HeroAnnouncement` (`{ badge?, badgeVariant?: "primary"|"accent"|"success"|"neutral", label, href?, ctaLabel?, pulse? }`), `AvatarItem` (`{ name, image?, alt? }`), `HeroPartnerPill` (`{ icon?, name, tag? }`).
- **Images**: Store all content, section, and brand images inside `src/assets/` (`"src/assets/content/..."`, `"src/assets/uploads/..."`, `"src/assets/brand/..."`) so Astro optimizes them to WebP at build time. `SectionComposer` resolves `image`, `parallaxImage`, `bottomImage`, and `avatar` paths automatically.
- **H1 Rule**: Every page must emit exactly one `<h1>`. `SectionComposer` sets the first Hero block to `h1` and subsequent ones to `h2` automatically unless `hasPageH1` is already true.

## Hero Sections (7)

### HeroCenteredEditorial
Centered editorial hero with optional feature cards, partner strip, and bottom showcase image.
- **Props**: `announcement?: HeroAnnouncement|null`, `showAvatarPill?: boolean = false`, `avatarItems?: AvatarItem[]`, `avatarCount?: number`, `avatarLabel?: string`, `eyebrow?: string|null`, `titleLead?: string`, `titleAccent?: string|null`, `description?: string|null`, `primaryCta?: HeroCtaAction|null`, `secondaryCta?: HeroCtaAction|null`, `trustNote?: string|null`, `featureCards?: HeroFeatureCard[]|null`, `partnerPills?: HeroPartnerPill[]|null`, `partnerLogos?: HeroPartnerPill[]|null = null`, `bottomImage?: Image|null`, `bottomImageAlt?: string = ''`, `bottomImageStyle?: 'rounded'|'arch' = 'rounded'`
- **`featureCards` item fields**: `icon?`: `string` (icon) · `title`: `string` · `description`: `string`
```yaml
sections:
  - block: HeroCenteredEditorial
    props:
      eyebrow: "Modern Advisory"
      titleLead: "Clarity for Complex"
      titleAccent: "Decisions"
      description: "Strategic consulting for growing enterprises."
      primaryCta: { label: "Book Consultation", href: "/contact/" }
      bottomImage: "src/assets/uploads/overview.jpg"
      bottomImageAlt: "Advisory workshop"
      featureCards:
        - { icon: "compass", title: "Roadmaps", description: "Clear quarterly milestones" }
```

### HeroCommandCli
Developer/technical hero with tabbed CLI command snippets and metadata pills.
- **Props**: `eyebrow?: string|null`, `showAvatarStack?: boolean = false`, `titleLead?: string`, `titleAccent?: string|null`, `description?: string|null`, `commands?: HeroCliCommand[]`, `primaryCta?: HeroCtaAction|null`, `secondaryCta?: HeroCtaAction|null`, `metaItems?: string[]|null`, `partnerLogos?: HeroPartnerPill[]|null = null`
- **`commands` item fields**: `label`: `string` · `command`: `string`
```yaml
sections:
  - block: HeroCommandCli
    props:
      eyebrow: "Developer Platform"
      titleLead: "Deploy Static Edge"
      titleAccent: "In Seconds"
      description: "Zero-config CLI workflow for global teams."
      commands:
        - { label: "npm", command: "npx create-client-app@latest" }
      primaryCta: { label: "Get Started", href: "/contact/" }
      metaItems: ["MIT Licensed", "Zero Runtime Deps"]
```

### HeroDashboardShowcase
Product/SaaS hero featuring a framed dashboard screenshot, live status bar, and KPI strip.
- **Props**: `announcement?: DashboardAnnouncement|null = null`, `badge?: string|null`, `showAvatarGroup?: boolean = false`, `avatarItems?: AvatarItem[]`, `avatarCount?: number`, `avatarLabel?: string`, `avatarRating?: number|null = 5`, `titleLead?: string`, `titleAccent?: string|null`, `description?: string|null`, `primaryCta?: HeroCtaAction|null`, `secondaryCta?: HeroCtaAction|null`, `primaryCtaHoverSwap?: boolean = false`, `metricsStrip?: DashboardStatItem[]|null = null`, `frame?: 'window'|'clean' = 'window'`, `cropBottom?: boolean = false`, `glowBehindShowcase?: boolean = false`, `windowTitle?: string`, `statusText?: string`, `stats?: DashboardStatItem[]`, `image?: Image|null`, `imageAlt?: string = ''`
- **`metricsStrip` item fields**: `label`: `string` · `value`: `string` · `accent?`: `boolean`
- **`stats` item fields**: `label`: `string` · `value`: `string` · `accent?`: `boolean`
```yaml
sections:
  - block: HeroDashboardShowcase
    props:
      badge: "v2.0 Platform"
      titleLead: "Real-Time Fleet"
      titleAccent: "Telemetry"
      description: "Monitor operations across every site from one console."
      primaryCta: { label: "Start Trial", href: "/pricing/" }
      windowTitle: "operations.example.com"
      statusText: "99.98% Uptime"
      image: "src/assets/uploads/dashboard.jpg"
      imageAlt: "Operations dashboard preview"
      stats:
        - { label: "Active Nodes", value: "1,420", accent: true }
        - { label: "Avg Latency", value: "18ms" }
```

### HeroFloatingOrbSplit
Split hero with orbital photo frame, floating feature/progress cards, and partner bar.
- **Props**: `rating?: number|null = 5`, `eyebrow?: string|null`, `titleHighlight?: string|null`, `titleLead?: string`, `titleSecondary?: string|null`, `description?: string|null`, `primaryCta?: HeroCtaAction|null`, `secondaryCta?: HeroCtaAction|null`, `image?: Image|null`, `imageAlt?: string = ''`, `playBadgeIcon?: string|null = 'player-play'`, `playBadgeHref?: string|null = null`, `playBadgeAriaLabel?: string`, `topCard?: HeroFloatingFeatureCard|null`, `progressCard?: HeroFloatingProgressCard|null`, `bottomCard?: HeroFloatingFeatureCard|null`, `partnerLogos?: HeroPartnerPill[]|null`, `partnerBarTone?: 'accent'|'primary'|'surface' = 'accent'`, `flipColumns?: boolean = false`
- **`topCard` item fields**: `icon?`: `string` (icon) · `eyebrow?`: `string` · `title`: `string` · `subtitle?`: `string`
- **`progressCard` item fields**: `title`: `string` · `label`: `string` · `percent?`: `number`
- **`bottomCard` item fields**: `icon?`: `string` (icon) · `eyebrow?`: `string` · `title`: `string` · `subtitle?`: `string`
```yaml
sections:
  - block: HeroFloatingOrbSplit
    props:
      rating: 5
      eyebrow: "Specialist Care"
      titleLead: "Digital Dental"
      titleHighlight: "Diagnostics"
      description: "Same-day 3D imaging and treatment planning."
      primaryCta: { label: "Book Visit", href: "/contact/" }
      image: "src/assets/uploads/clinic.jpg"
      imageAlt: "Modern dental clinic"
      topCard: { icon: "shield", eyebrow: "Sterilization", title: "Class-B Autoclave" }
      progressCard: { title: "Patient Satisfaction", label: "Verified Reviews", percent: 98 }
```

### HeroInteractivePrompt
Centered prompt/search/newsletter hero with stack tabs and suggestion chips.
- **Props**: `mode?: 'prompt'|'newsletter'|'search'|'code' = 'prompt'`, `announcement?: HeroAnnouncement|null = null`, `badge?: string|null`, `title?: string`, `description?: string|null`, `placeholder?: string`, `stackTabs?: string[]`, `chips?: string[]|null`, `chipLayout?: 'pills'|'grid' = 'pills'`, `partnerLogos?: HeroPartnerPill[]|null = null`, `actionHref?: string`, `actionLabel?: string`, `submitLabel?: string`, `trustNote?: string|null`, `endpoint?: string = ''`
```yaml
sections:
  - block: HeroInteractivePrompt
    props:
      mode: "newsletter"
      badge: "Early Access"
      title: "Stay Ahead of Industry Shifts"
      description: "Monthly engineering notes and benchmarks."
      placeholder: "you@company.com"
      submitLabel: "Join List"
      chips: ["Architecture", "Compliance", "Benchmarks"]
```

### HeroProofMarquee
Social-proof hero with avatar stack, star summary, and auto-scrolling partner marquee.
- **Props**: `previewNavLinks?: HeroPreviewNavLink[]`, `badge?: string|null`, `avatarItems?: AvatarItem[]`, `avatarCount?: number = 240`, `reviewLabel?: string|null`, `titleLead?: string`, `titleAccent?: string|null`, `description?: string|null`, `primaryCta?: HeroCtaAction|null`, `secondaryCta?: HeroCtaAction|null`, `marqueeLabel?: string|null`, `partners?: HeroMarqueePartner[]`, `speed?: number = 0.85`
- **`previewNavLinks` item fields**: `label`: `string` · `href`: `string`
- **`partners` item fields**: `name`: `string` · `tag?`: `string` · `icon?`: `string` (icon)
```yaml
sections:
  - block: HeroProofMarquee
    props:
      badge: "Rated 4.9/5"
      titleLead: "Trusted by Leading"
      titleAccent: "Manufacturers"
      description: "Delivering verified quality across 14 countries."
      primaryCta: { label: "Explore Cases", href: "/projects/" }
      marqueeLabel: "Selected Partners"
      partners:
        - { name: "Bavaria Precision", tag: "ISO 9001", icon: "award" }
        - { name: "Rhine Logistics", tag: "EMS", icon: "building" }
```

### LandingHeroSplit
Two-column hero with headline, CTAs, optional inline subscribe, feature strip, and media.
- **Props**: `announcement?: HeroSplitAnnouncement|null = null`, `showAvatarPill?: boolean = false`, `avatarItems?: AvatarItem[]`, `avatarCount?: number`, `avatarLabel?: string`, `showAvatarGroup?: boolean = false`, `avatarRating?: number|null = 5`, `eyebrow?: string|null`, `title?: string`, `titleAccent?: string|null = null`, `description?: string|null`, `primaryCta?: HeroCtaAction|null`, `secondaryCta?: HeroCtaAction|null`, `showInlineSubscribe?: boolean = false`, `subscribeEndpoint?: string = ''`, `subscribePlaceholder?: string`, `subscribeSubmitLabel?: string`, `featuresRow?: HeroSplitFeature[]|null = null`, `trustNote?: string|null`, `image?: Image|null`, `imageAlt?: string = ''`, `mediaStatsOverlay?: HeroSplitMediaStat[]|null = null`, `flipColumns?: boolean = false`, `edgeBleedFrame?: boolean = false`
- **`featuresRow` item fields**: `icon?`: `string` (icon) · `label`: `string`
- **`mediaStatsOverlay` item fields**: `value`: `string` · `label`: `string` · `icon?`: `string` (icon)
```yaml
sections:
  - block: LandingHeroSplit
    props:
      eyebrow: "Trusted Engineering"
      title: "Precision Industrial"
      titleAccent: "Automation"
      description: "Turnkey control systems built for reliability."
      primaryCta: { label: "Request Quote", href: "/contact/" }
      secondaryCta: { label: "Our Work", href: "/projects/" }
      image: "src/assets/uploads/hero.jpg"
      imageAlt: "Industrial control facility"
      featuresRow:
        - { icon: "shield", label: "ISO Certified" }
        - { icon: "bolt", label: "Fast Delivery" }
```

## Structural Sections (22)

### AboutSplitSection
Two-column story/about split with highlights checklist, stat tiles, CTAs, and media.
- **Props**: `eyebrow?: string|null`, `heading?: string`, `description?: string|null`, `highlights?: string[]`, `stats?: AboutStat[]`, `primaryCta?: AboutCtaAction|null`, `secondaryCta?: AboutCtaAction|null`, `image?: Image|null`, `imageAlt?: string = ''`, `mediaPosition?: 'start'|'end' = 'end'`
- **`stats` item fields**: `label`: `string` · `value?`: `string` · `count?`: `number` · `suffix?`: `string`
```yaml
sections:
  - block: AboutSplitSection
    props:
      surface: "surface"
      eyebrow: "About Us"
      heading: "Built on Measurable Standards"
      description: "Over 15 years delivering audited systems."
      highlights: ["Dedicated project lead", "Full bilingual documentation"]
      stats:
        - { count: 15, suffix: "+", label: "Years Active" }
        - { count: 240, suffix: "+", label: "Projects Delivered" }
      image: "src/assets/uploads/team.jpg"
      imageAlt: "Engineering team"
```

### AuthFormCard
Sign-in / sign-up UI card (for client auth integration or interactive preview).
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `mode?: 'login'|'signup' = 'login'`, `allowModeSwitch?: boolean = true`, `showSocialButtons?: boolean = true`, `endpoint?: string`, `socialEndpoints?: { github?: string; sso?: string }`, `redirectTo?: string`, `preview?: boolean = false`
- **`socialEndpoints` item fields**: `github?`: `string` · `sso?`: `string`
```yaml
sections:
  - block: AuthFormCard
    props:
      surface: "surface"
      eyebrow: "Client Portal"
      heading: "Sign In to Your Workspace"
      mode: "login"
      allowModeSwitch: true
      showSocialButtons: false
```

### BentoCapabilities
Asymmetric numbered bento grid highlighting core product or service capabilities.
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `items?: BentoItem[]`, `numbered?: boolean = true`
- **`items` item fields**: `title`: `string` · `description`: `string` · `icon?`: `string` (icon) · `indexLabel?`: `string` · `href?`: `string` · `wide?`: `boolean`
```yaml
sections:
  - block: BentoCapabilities
    props:
      eyebrow: "Capabilities"
      heading: "Core Platform Pillars"
      items:
        - { icon: "shield", title: "Audit Ready", description: "Traceable logs by default", wide: true }
        - { icon: "bolt", title: "Low Latency", description: "Sub-50ms edge delivery" }
```

### CarouselSection
Multi-slide Embla carousel with badge, image, description, and optional slide CTA.
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `slides?: CarouselSlide[]`, `autoplay?: boolean = false`, `intervalMs?: number = 6000`
- **`slides` item fields**: `badge?`: `string` · `title`: `string` · `description`: `string` · `image?`: `string` (image) · `imageAlt?`: `string` · `ctaLabel?`: `string` · `ctaHref?`: `string`
```yaml
sections:
  - block: CarouselSection
    props:
      eyebrow: "Highlights"
      heading: "Facility Tour"
      slides:
        - { badge: "Lab 01", title: "Testing Bay", description: "Automated load verification.", image: "src/assets/uploads/lab.jpg", imageAlt: "Testing bay" }
```

### ComparisonTable
Feature-by-plan comparison matrix supporting boolean ticks and text cells.
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `featureColumnLabel?: string`, `columns?: ComparisonColumn[]`, `rows?: ComparisonRow[]`
- **`columns` item fields**: `label`: `string` · `featured?`: `boolean`
- **`rows` item fields**: `feature`: `string` · `values`: `json`
```yaml
sections:
  - block: ComparisonTable
    props:
      eyebrow: "Compare Plans"
      heading: "Service Tiers"
      featureColumnLabel: "Capability"
      columns:
        - { label: "Standard" }
        - { label: "Enterprise", featured: true }
      rows:
        - { feature: "SLA Response", values: ["24h", "2h Priority"] }
        - { feature: "Dedicated Auditor", values: [false, true] }
```

### ContactSplitSection
Split inquiry section pairing direct contact channels + lazy map with ContactForm.
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `channels?: ContactChannel[]`, `phone?: string`, `whatsapp?: string`, `telegram?: string`, `mapEmbedUrl?: string`, `showQuickActions?: boolean = true`, `showMap?: boolean = true`, `formKey?: string`, `source?: string`, `endpoint?: string`, `showTopic?: boolean`, `showPhone?: boolean`, `showCompany?: boolean`, `showBudget?: boolean`, `submitLabel?: string`, `successTitle?: string`, `successDescription?: string`, `redirectTo?: string`, `requirePrivacyConsent?: boolean`, `privacyHref?: string`
- **`channels` item fields**: `label`: `string` · `value`: `string` · `href?`: `string` · `icon?`: `string` (icon)
```yaml
sections:
  - block: ContactSplitSection
    props:
      eyebrow: "Get in Touch"
      heading: "Speak With Our Team"
      showQuickActions: true
      showMap: true
      channels:
        - { icon: "mail", label: "Email", value: "hello@client.com", href: "mailto:hello@client.com" }
```

### CtaBanner
High-contrast conversion banner with eyebrow, headline, description, and dual CTAs.
- **Props**: `eyebrow?: string|null`, `title?: string`, `description?: string|null`, `primaryCta?: CtaAction|null`, `secondaryCta?: CtaAction|null`
```yaml
sections:
  - block: CtaBanner
    props:
      surface: "hero"
      eyebrow: "Ready to Start?"
      title: "Schedule Your Initial Assessment"
      description: "Receive a tailored scope and timeline within 48 hours."
      primaryCta: { label: "Contact Us", href: "/contact/" }
```

### FaqAccordion
Expandable FAQ list with optional FAQPage JSON-LD schema output (`emitSchema: true`).
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `items?: FaqItem[]`, `openFirst?: boolean = false`, `emitSchema?: boolean = false`
- **`items` item fields**: `question`: `string` · `answer`: `string`
```yaml
sections:
  - block: FaqAccordion
    props:
      eyebrow: "FAQ"
      heading: "Common Questions"
      openFirst: true
      emitSchema: true
      items:
        - { question: "How long does onboarding take?", answer: "Typically 2 to 4 weeks depending on scope." }
```

### FeatureCardGrid
2/3/4-column card grid supporting icons or images, badges, tags, and card links.
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `items?: FeatureCardItem[]`, `columns?: 2|3|4 = 3`, `aspect?: '16/9'|'4/3' = '16/9'`
- **`items` item fields**: `title`: `string` · `description`: `string` · `badge?`: `string` · `icon?`: `string` (icon) · `image?`: `string` (image) · `imageAlt?`: `string` · `tags?`: `string[]` · `href?`: `string` · `ctaLabel?`: `string` · `external?`: `boolean`
```yaml
sections:
  - block: FeatureCardGrid
    props:
      surface: "surface"
      eyebrow: "Services"
      heading: "What We Deliver"
      columns: 3
      items:
        - { icon: "layers", title: "System Design", description: "End-to-end architecture.", tags: ["CAD", "QA"] }
        - { icon: "rocket", title: "Commissioning", description: "On-site deployment support." }
```

### FeatureTabsSection
Accessible tab switcher pairing tabbed navigation with rich detail panels and imagery.
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `tabs?: FeatureTabItem[]`, `variant?: 'pills'|'underline' = 'pills'`
- **`tabs` item fields**: `id?`: `string` · `label`: `string` · `icon?`: `string` (icon) · `title`: `string` · `description`: `string` · `highlights?`: `string[]` · `cta?`: `ActionLink` · `image?`: `string` (image) · `imageAlt?`: `string`
```yaml
sections:
  - block: FeatureTabsSection
    props:
      eyebrow: "Workflow"
      heading: "Explore Modules"
      variant: "pills"
      tabs:
        - { label: "Planning", icon: "compass", title: "Structured Discovery", description: "Clear scope definition.", highlights: ["Site audit", "Risk matrix"] }
```

### ImageGallerySection
Filterable image gallery grid with built-in native `<dialog>` lightbox.
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `items?: GalleryItem[]`, `columns?: 2|3|4 = 3`, `enableFilter?: boolean = true`, `enableLightbox?: boolean = true`
- **`items` item fields**: `title`: `string` · `caption?`: `string` · `category?`: `string` · `image?`: `string` (image) · `alt?`: `string`
```yaml
sections:
  - block: ImageGallerySection
    props:
      surface: "surface"
      eyebrow: "Gallery"
      heading: "Selected Installations"
      columns: 3
      enableFilter: true
      enableLightbox: true
      items:
        - { title: "Munich Plant", category: "Industrial", image: "src/assets/uploads/plant.jpg", alt: "Munich plant" }
```

### LatestPostsSection
Auto-pulls latest published blog posts (or renders explicit `items` overrides).
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `limit?: number = 3`, `category?: string`, `items?: BlogPreviewItem[]`, `viewAllHref?: string|null`, `viewAllLabel?: string`
- **`items` item fields**: `title`: `string` · `description?`: `string` · `href`: `string` · `category?`: `string` · `date?`: `string`
```yaml
sections:
  - block: LatestPostsSection
    props:
      eyebrow: "Journal"
      heading: "Latest Insights"
      limit: 3
      viewAllHref: "/blog/"
      viewAllLabel: "All Articles"
```

### NewsletterBanner
Email subscription band wired to `api.provider` with Turnstile and `redirectTo` support.
- **Props**: `eyebrow?: string`, `title?: string`, `subtitle?: string`, `baseUrl?: string`, `endpoint?: string`, `timeoutMs?: number`, `source?: string = 'newsletter-banner'`, `redirectTo?: string`
```yaml
sections:
  - block: NewsletterBanner
    props:
      surface: "surface"
      eyebrow: "Newsletter"
      title: "Quarterly Technical Briefings"
      subtitle: "No spam — only release notes and case studies."
```

### ParallaxSection
Full-width or card-framed ChronoTrig parallax image band with overlay and CTAs.
- **Props**: `image?: Image`, `imageAlt?: string = ''`, `eyebrow?: string|null`, `title?: string`, `description?: string|null`, `primaryCta?: ParallaxAction|null`, `secondaryCta?: ParallaxAction|null`, `variant?: 'full'|'card' = 'full'`, `align?: 'start'|'center' = 'start'`, `speed?: 'subtle'|'medium'|'deep' = 'medium'`, `height?: 'sm'|'md'|'lg' = 'md'`, `overlay?: 'gradient'|'dark'|'subtle' = 'gradient'`, `blur?: boolean = false`, `priority?: boolean = false`
```yaml
sections:
  - block: ParallaxSection
    props:
      variant: "full"
      height: "md"
      image: "src/assets/uploads/facility.jpg"
      imageAlt: "Production floor"
      title: "Engineered for Longevity"
      primaryCta: { label: "See Projects", href: "/projects/" }
```

### PartnerLogos
Client/partner logo strip supporting images or Tabler icons in 4–6 columns.
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `items?: PartnerLogoItem[]`, `columns?: 4|5|6 = 5`
- **`items` item fields**: `name`: `string` · `tagline?`: `string` · `href?`: `string` · `external?`: `boolean` · `icon?`: `string` (icon) · `image?`: `string` (image) · `imageAlt?`: `string`
```yaml
sections:
  - block: PartnerLogos
    props:
      surface: "subtle"
      eyebrow: "Partners"
      heading: "Accredited Across Industries"
      columns: 4
      items:
        - { name: "EuroCert", tagline: "Auditing", icon: "shield" }
        - { name: "NordicGrid", tagline: "Energy", icon: "bolt" }
```

### PricingSection
Pricing tiers grid with optional monthly/annual billing toggle and featured tier highlight.
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `tiers?: PricingTier[]`, `billingToggle?: boolean = false`, `defaultBilling?: 'monthly'|'annual' = 'monthly'`, `monthlyLabel?: string`, `annualLabel?: string`, `annualSaveBadge?: string`
- **`tiers` item fields**: `eyebrow?`: `string` · `name`: `string` · `price?`: `string` · `amount?`: `number` · `annualPrice?`: `string` · `annualAmount?`: `number` · `currencyPrefix?`: `string` · `currencySuffix?`: `string` · `period?`: `string` · `annualPeriod?`: `string` · `description?`: `string` · `features`: `string[]` · `cta`: `ActionLink` · `featured?`: `boolean` · `badge?`: `string`
```yaml
sections:
  - block: PricingSection
    props:
      eyebrow: "Pricing"
      heading: "Transparent Retainers"
      billingToggle: true
      tiers:
        - name: "Starter"
          price: "$1,200"
          annualPrice: "$990"
          period: "/mo"
          features: ["Monthly audit", "Email support"]
          cta: { label: "Choose Starter", href: "/contact/" }
        - name: "Growth"
          price: "$2,800"
          annualPrice: "$2,400"
          period: "/mo"
          featured: true
          badge: "Popular"
          features: ["Weekly sync", "Priority SLA"]
          cta: { label: "Choose Growth", href: "/contact/" }
```

### ProcessSteps
Step-by-step workflow in `cards` or `timeline` layout with optional bottom CTA.
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `steps?: ProcessStep[]`, `variant?: 'cards'|'timeline' = 'cards'`, `cta?: ProcessCta`
- **`steps` item fields**: `title`: `string` · `description`: `string` · `icon?`: `string` (icon) · `stepLabel?`: `string`
```yaml
sections:
  - block: ProcessSteps
    props:
      surface: "surface"
      eyebrow: "Methodology"
      heading: "How We Work"
      variant: "cards"
      steps:
        - { stepLabel: "01", icon: "compass", title: "Audit", description: "Assess current requirements." }
        - { stepLabel: "02", icon: "rocket", title: "Launch", description: "Deploy and verify quality." }
```

### ProductShowcaseGrid
Filterable product/catalog grid emitting Product/Offer JSON-LD (`IRT` -> `IRR` x10).
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `items?: ProductItem[]`, `columns?: 2|3|4 = 3`, `enableFilter?: boolean = true`, `priceCurrency?: string`, `emitSchema?: boolean = true`
- **`items` item fields**: `title`: `string` · `description`: `string` · `category?`: `string` · `badge?`: `string` · `price`: `number` · `compareAtPrice?`: `number` · `currency?`: `string` · `currencyPrefix?`: `string` · `currencySuffix?`: `string` · `priceCurrency?`: `string` · `availability?`: `'InStock'|'OutOfStock'|'PreOrder'|'LimitedAvailability'` · `sku?`: `string` · `brand?`: `string` · `rating?`: `number` · `reviewCount?`: `number` · `image?`: `string` (image) · `alt?`: `string` · `href?`: `string` · `ctaLabel?`: `string`
```yaml
sections:
  - block: ProductShowcaseGrid
    props:
      eyebrow: "Catalog"
      heading: "Featured Equipment"
      columns: 3
      priceCurrency: "USD"
      emitSchema: true
      items:
        - title: "Sensor Unit X1"
          description: "IP67 industrial telemetry node."
          category: "Sensors"
          price: 450
          availability: "InStock"
          image: "src/assets/uploads/sensor.jpg"
          alt: "Sensor Unit X1"
```

### PromoBanner
Compact inline promotional strip with badge, icon, message, and optional dismiss toggle.
- **Props**: `badge?: string|null`, `message?: string`, `icon?: string = 'sparkles'`, `cta?: PromoBannerCta|null`, `variant?: 'primary'|'hero'|'surface'|'accent' = 'hero'`, `dismissible?: boolean = false`
```yaml
sections:
  - block: PromoBanner
    props:
      variant: "hero"
      badge: "New"
      icon: "sparkles"
      message: "2026 Compliance Audit Slots Now Open"
      cta: { label: "Reserve", href: "/contact/" }
```

### ProofStatsRow
Key metrics/KPIs strip using locale-aware number formatting (`count` or `value`).
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `items?: StatItem[]`
- **`items` item fields**: `value?`: `string` · `count?`: `number` · `prefix?`: `string` · `suffix?`: `string` · `label`: `string` · `context?`: `string`
```yaml
sections:
  - block: ProofStatsRow
    props:
      surface: "surface"
      eyebrow: "Track Record"
      items:
        - { count: 99, suffix: "%", label: "On-Time Delivery" }
        - { value: "ISO 9001", label: "Certified Quality" }
```

### TeamSection
Team member cards with role, bio, avatar photo, and social links.
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `members?: TeamMember[]`
- **`members` item fields**: `name`: `string` · `role`: `string` · `bio?`: `string` · `avatar?`: `string` (image) · `avatarAlt?`: `string` · `links?`: `json`
```yaml
sections:
  - block: TeamSection
    props:
      eyebrow: "Leadership"
      heading: "Meet the Principals"
      members:
        - { name: "Sara Rahimi", role: "Lead Architect", bio: "12 years in enterprise systems.", avatar: "src/assets/uploads/sara.jpg", avatarAlt: "Sara Rahimi" }
```

### TestimonialGrid
Customer quotes grid with star ratings, company/role, and optional avatars.
- **Props**: `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `items?: TestimonialItem[]`
- **`items` item fields**: `quote`: `string` · `author`: `string` · `role?`: `string` · `company?`: `string` · `rating?`: `number` · `avatar?`: `string` (image) · `avatarAlt?`: `string`
```yaml
sections:
  - block: TestimonialGrid
    props:
      eyebrow: "Testimonials"
      heading: "What Clients Say"
      items:
        - { quote: "Delivered ahead of schedule with zero defects.", author: "M. Weber", role: "CTO", company: "Bavaria Precision", rating: 5 }
```

## Schema-Driven Listing (`CollectionBrowser`)

Embed any declared `content.types.<id>` (`blog`, `projects`, `gallery`, `products`, `services`, etc.) directly in MDX or `client/templates/*.astro` with automatic search, `<details open>` filter controls, and pagination.
- **Props**: `collection: ContentTypeKey`, `locale?: Locale`, `page?: number = 1`, `totalPages?: number`, `perPage?: number`, `baseHref?: string`, `currentUrl?: string`, `columns?: 2|3|4`, `showSearch?: boolean`, `showFilters?: boolean = true`, `showPagination?: boolean = true`, `syncUrl?: boolean = true`, `contained?: boolean = false`, `showReadingTime?: boolean`, `initialFilters?: InitialCollectionFilters`, `lockedFilters?: LockedCollectionFilters`, `class?: string`
```mdx
import CollectionBrowser from "@/components/CollectionBrowser.astro";

<CollectionBrowser collection="projects" columns={3} contained />
```

## Interactive Showcases (4)

Used inside MDX imports or custom `client/templates/*.astro` files:
- **`BentoGrid`** (`@/components/BentoGrid.astro`): `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `metricCard?: BentoGridMetricCard`, `securityCard?: BentoGridFeatureCard`, `speedCard?: BentoGridFeatureCard`, `analyticsCard?: BentoGridFeatureCard`, `collaborationCard?: BentoGridFeatureCard`, `layout?: 'classic'|'spotlight'|'mosaic'|'showcase'`, `variant?: 'default'|'elevated'|'tinted'`
- **`LatestPostsCarousel`** (`@/components/LatestPostsCarousel.astro`): `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `limit?: number`, `category?: string`, `viewAllHref?: string|null`, `viewAllLabel?: string`
- **`SwipeableTabs`** (`@/components/SwipeableTabs.astro`): `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `tabs?: SwipeableTabItem[]`, `variant?: 'pills'|'underline'`
- **`TestimonialMarquee`** (`@/components/TestimonialMarquee.astro`): `eyebrow?: string|null`, `heading?: string|null`, `subheading?: string|null`, `items?: MarqueeTestimonialItem[]`, `speed?: number`

## UI Primitives (38)

Under `@/components/ui/<Name>.astro` for custom `client/` templates & hooks (always prefer `<Button>`, `<IconButton>`, and `<Icon>` over raw `<svg>`/`<button>`):
- `Accordion`: items?:AccordionItem[], title?:string, badge?:string, badgeVariant?:BadgeVariant='primary', open?:boolean=false, openFirst?:boolean=false, +4
- `AnnouncementPill`: badge?:string, badgeVariant?:'primary'|'acce…='primary', label?:string, href?:string, ctaLabel?:string, pulse?:boolean=false, +4
- `AvatarGroup`: locale?:Locale, items?:AvatarItem[], extraCount?:number, label?:string|null, rating?:number|null=5, size?:'sm'|'md'|'lg'='md', +1
- `BackdropLayer`: backdrop?:BackdropVariant='glow', surface?:'default'|'hero'='default', orbitalScale?:'compact'|'wide'='compact', class?:string
- `Breadcrumbs`: items?:BreadcrumbItem[], locale?:Locale, separator?:'chevron'|'slash'='chevron', showHomeIcon?:boolean=true, surface?:'default'|'hero'='default', size?:'xs'|'sm'='sm', +5
- `Button`: href?:string, variant?:ButtonVariant='primary', size?:ButtonSize='md', block?:boolean=false, icon?:string, iconPosition?:'start'|'end'='end', +6
- `Card`: as?:'div'|'article'…='div', href?:string, external?:boolean=false, variant?:CardVariant='surface', padding?:CardPadding='md', radius?:CardRadius='2xl', +2
- `ChipGroup`: items:ChipGroupItem[], mode?:'links'|'filter…='links', size?:'xs'|'sm'|'md'='sm', surface?:'default'|'hero'='default', align?:'start'|'center'='start', wrap?:boolean=true, +4
- `CodeBlock`: title?:string, icon?:string='file', code?:string, commands?:CodeCommandTab[], showPrompt?:boolean=false, surface?:'default'|'hero…='default', +4
- `Divider`: orientation?:'horizontal'|'v…='horizontal', label?:string, useDefaultLabel?:boolean=false, dashed?:boolean=false, surface?:'default'|'hero'='default', locale?:Locale, +1
- `FormFallbackCard`: emailHref:string|null, fallbackDesc:string, fallbackCta:string, unavailableDesc:string, devNotice:string, layout?:'stacked'|'inline'='stacked', +1
- `FormFeedbackBox`: kind:'contact'|'news…, class?:string
- `HeroHeadline`: headingTag?:'h1'|'h2'|'h3'='h2', id?:string, lead:string, accent?:string, highlight?:string, secondary?:string, +4
- `HeroParallaxLayer`: locale?:Locale, image:Image, alt?:string='', speed?:HeroParallaxSpeed='medium', overlay?:HeroParallaxOve…='hero', priority?:boolean=false
- `HeroPreviewNav`: locale?:Locale, surface?:'default'|'hero…='default', variant?:HeroPreviewNavV…='pill', brand?:string, links?:HeroPreviewNavL…, dropdownLabel?:string, +5
- `HeroShowcaseCard`: id:string, index:string, total?:string='43', title:string, component:string, propsSummary?:string, +3
- `Icon`: name:string, size?:number|string=20, class?:string='', 'aria-hidden'?:boolean|'true'|…=true, 'aria-label'?:string
- `IconBox`: icon:string, size?:IconBoxSize='md', radius?:IconBoxRadius='xl', tone?:IconBoxTone='primary', hoverGroup?:boolean=false, iconSize?:number, +1
- `IconButton`: icon?:string, label:string, size?:number=18, variant?:'glass'|'ghost'='glass', class?:string=''
- `Kbd`: as?:'code'|'kbd'='code', variant?:'default'|'prim…='default', size?:'xs'|'sm'='xs', href?:string, class?:string
- `PartnerStrip`: items:HeroPartnerPill[], variant?:'logos'|'pills'…='logos', barTone?:'accent'|'prima…='accent', surface?:'default'|'hero'='default', class?:string
- `RatingStars`: rating?:number=5, max?:number=5, size?:number=14, reviewLabel?:string|null, ariaLabel?:string, tone?:'warning'|'accent'='warning', +2
- `ResponsiveImage`: src:Image, alt?:string='', widths?:number[]=[480, 768, 1280], sizes?:string, format?:'webp'|'avif'|'…='webp', quality?:number, +7
- `SectionHeader`: eyebrow?:string, heading?:string, subheading?:string, align?:'start'|'center'='start', class?:string
- `Skeleton`: variant?:'text'|'circle'…='text', lines?:number=3, animated?:boolean=true, ariaLabel?:string, locale?:Locale, class?:string
- `SocialLinks`: locale?:Locale, items?:SocialLinkItem[], variant?:'icons'|'pills'…='pills', showShare?:boolean=true, ariaLabel?:string, class?:string
- `StatTile`: label?:string, value?:string, count?:number, prefix?:string='', suffix?:string='', context?:string|null, +6
- `TopBanner`: badge?:string, label?:string, href?:string, ctaLabel?:string, surface?:'default'|'hero'='default', locale?:Locale, +1
- `UiAlert`: id?:string, locale?:Locale, variant?:AlertVariant='info', title?:string, description?:string|null, icon?:string, +3
- `UiBadge`: label?:string, locale?:Locale, variant?:BadgeVariant='primary', size?:'sm'|'md'='md', icon?:string, href?:string, +2
- `UiCheckbox`: id?:string, name?:string, locale?:Locale, label?:string, description?:string|null, checked?:boolean=false, +6
- `UiDropdown`: id?:string, locale?:Locale, label?:string, icon?:string, items?:DropdownMenuItem[], align?:'start'|'end'='start', +2
- `UiInput`: id?:string, name?:string, locale?:Locale, type?:'text'|'email'|…='text', label?:string, placeholder?:string, +14
- `UiModal`: id?:string, locale?:Locale, variant?:ModalVariant='default', triggerLabel?:string, triggerVariant?:'primary'|'seco…='secondary', triggerIcon?:string, +5
- `UiPagination`: locale?:Locale, currentPage?:number=3, totalPages?:number=8, variant?:'rounded'|'squa…='rounded', hrefTemplate?:string, hrefBuilder?:(page:number)=>…, +4
- `UiProgress`: locale?:Locale, value?:number=68, max?:number=100, label?:string, showValue?:boolean=true, variant?:'bar'|'ring'|'s…='bar', +6
- `UiSwitch`: id?:string, name?:string, locale?:Locale, label?:string, description?:string|null, checked?:boolean=false, +3
- `UiTooltip`: id?:string, locale?:Locale, text?:string, label?:string, icon?:string='info', placement?:'top'|'bottom'|…='top', +2

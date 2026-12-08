# Client Blocks Reference

> Auto-generated from block `Props` (`npm run blocks:catalog`). Use inside `ui.homeSections` (`client/config.json`), frontmatter `sections:`, **or directly as import-free MDX JSX (`<BlockName ... />`)** — **do NOT read `src/components/` source files**.

## Shared Conventions

- **Self-Injecting MDX Authoring (Zero Imports)**: Every 34 built-in block, `CLIENT_BLOCKS`, `<PageSection>`, `<CollectionBrowser />`, and public UI primitive is auto-injected into `.mdx` pages. Write `<FeatureCardGrid surface="surface" items={[...]} />` directly without `import` lines or repetitive `locale` props — `locale`, sequential `<h1>`/`<h2>`, `"src/assets/..."`/`./` WebP optimization, and first-Hero `<head>` preload apply automatically. Studio (`/__studio/`) syncs cleanly between YAML `sections:` and clean MDX.
- **Section Props (all 34 blocks)**: `id?: string`, `locale?: Locale`, `surface?: "default" | "hero" | "surface" | "subtle"`, `backdrop?: "glow" | "grid" | "dots" | "orbital" | "wash" | "noise" | "net" | "aurora" | "stripes" | "spotlight" | "none"`, `spacing?: "sm" | "md" | "lg"`, `contained?: boolean`, `class?: string`. Alternate `"default"` with `"surface"`/`"subtle"` across adjacent sections. Optional copy/CTA props also accept `null` to suppress fallback text.
- **Hero Props (all 8 Heroes)**: `headingTag?: "h1" | "h2"` (default `"h1"`), `backdrop?: "glow" | "grid" | "dots" | "orbital" | "wash" | "noise" | "net" | "aurora" | "stripes" | "spotlight" | "none"`, `framedRails?: "none" | "dashed" | "solid"`, `parallaxImage?: Image`, `parallaxAlt?: string`, `parallaxSpeed?: "subtle" | "medium" | "deep"`, `parallaxOverlay?: "hero" | "gradient" | "dark" | "subtle"`, `topBanner?: { badge?, label, href?, ctaLabel? }`, `showPreviewNav?: boolean`, `previewNavVariant?: "minimal" | "pill"`, `previewBrand?: string`, `previewLinks?: { label, href }[]`, `previewCta?: HeroCtaAction`, `compact?: boolean`. First Hero emits `<h1>` automatically; subsequent Heroes emit `<h2>` (or override manually via `headingTag: "h2"`).
- **Collection & Page Top Heroes**: Configure per-collection index/entry heroes in `client/config.json` -> `content.types.<key>.hero.{index,entry}` (`mode`: `"default"|"minimal"|"split"|"none"`, `background`: `"image-blur"|"image"|"backdrop"|"none"`, `backdrop`, `surface`, `overlay`, `image`) or override per page/entry via frontmatter (`hero`, `heroBackground`, `heroBackdrop`, `heroSurface`, `heroOverlay`).
- **Object Shapes**: `HeroCtaAction` (`{ label, href, icon?, variant?: "primary"|"secondary"|"outline"|"ghost", external? }`), `ActionLink` / `CtaAction` / `AboutCtaAction` / `ParallaxAction` / `ProcessCta` / `PromoBannerCta` (`{ label, href, icon?, external? }`), `HeroAnnouncement` (`{ badge?, badgeVariant?: "primary"|"accent"|"success"|"neutral", label, href?, ctaLabel?, pulse? }`), `AvatarItem` (`{ name, image?, alt? }`), `HeroPartnerPill` (`{ icon?, name, tag? }`).
- **Images**: Store assets in `src/assets/` (`"src/assets/uploads/..."`, `"src/assets/content/..."`) or beside the `.mdx` file (`"./photo.jpg"`) for automatic WebP optimization.

## Hero Sections (8)

### HeroCenteredEditorial
Centered editorial hero with optional feature cards, partner strip, and bottom showcase image.
- **Props**: `announcement?: HeroAnnouncement`, `showAvatarPill?: boolean = false`, `avatarItems?: AvatarItem[]`, `avatarCount?: number`, `avatarLabel?: string`, `eyebrow?: string`, `titleLead?: string`, `titleAccent?: string`, `accentStyle?: 'gradient'|'highlight'|'underline'|'pill'|'solid' = 'gradient'`, `accentNoWrap?: boolean = false`, `flat?: boolean = false`, `description?: string`, `primaryCta?: HeroCtaAction`, `secondaryCta?: HeroCtaAction`, `trustNote?: string`, `featureCards?: HeroFeatureCard[]`, `partnerPills?: HeroPartnerPill[]`, `partnerLogos?: HeroPartnerPill[]`, `bottomImage?: Image`, `bottomImageAlt?: string`, `bottomImageStyle?: 'rounded'|'arch' = 'rounded'`, `headingTag?: 'h1'|'h2' = 'h1'`
- **`featureCards` items**: `icon?`: `string` (icon) · `title`: `string` · `description`: `string`
```yaml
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
- **Props**: `eyebrow?: string`, `showAvatarStack?: boolean = false`, `titleLead?: string`, `titleAccent?: string`, `description?: string`, `commands?: HeroCliCommand[]`, `primaryCta?: HeroCtaAction`, `secondaryCta?: HeroCtaAction`, `metaItems?: string[]`, `partnerLogos?: HeroPartnerPill[]`, `headingTag?: 'h1'|'h2' = 'h1'`
- **`commands` items**: `label`: `string` · `command`: `string`
```yaml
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
- **Props**: `announcement?: DashboardAnnouncement`, `badge?: string`, `showAvatarGroup?: boolean = false`, `avatarItems?: AvatarItem[]`, `avatarCount?: number`, `avatarLabel?: string`, `avatarRating?: number = 5`, `titleLead?: string`, `titleAccent?: string`, `description?: string`, `primaryCta?: HeroCtaAction`, `secondaryCta?: HeroCtaAction`, `primaryCtaHoverSwap?: boolean = false`, `metricsStrip?: DashboardStatItem[]`, `frame?: 'window'|'clean' = 'window'`, `cropBottom?: boolean = false`, `glowBehindShowcase?: boolean = false`, `windowTitle?: string`, `statusText?: string`, `stats?: DashboardStatItem[]`, `image?: Image`, `imageAlt?: string`, `headingTag?: 'h1'|'h2' = 'h1'`
- **`metricsStrip` items**: `label`: `string` · `value`: `string` · `accent?`: `boolean`
- **`stats` items**: `label`: `string` · `value`: `string` · `accent?`: `boolean`
```yaml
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
- **Props**: `rating?: number = 5`, `eyebrow?: string`, `titleHighlight?: string`, `highlightTone?: 'auto'|'accent' = 'auto'`, `titleLead?: string`, `titleAccent?: string`, `accentStyle?: 'gradient'|'highlight'|'underline'|'pill'|'solid' = 'gradient'`, `accentNoWrap?: boolean = false`, `titleSecondary?: string`, `description?: string`, `primaryCta?: HeroCtaAction`, `secondaryCta?: HeroCtaAction`, `image?: Image`, `imageAlt?: string`, `mediaStyle?: 'card'|'cutout' = 'card'`, `playBadgeIcon?: string = 'player-play'`, `playBadgeHref?: string`, `playBadgeAriaLabel?: string`, `topCard?: HeroFloatingFeatureCard`, `progressCard?: HeroFloatingProgressCard`, `progressCardNowrap?: boolean = true`, `bottomCard?: HeroFloatingFeatureCard`, `partnerLogos?: HeroPartnerPill[]`, `partnerBarTone?: 'accent'|'primary'|'surface' = 'accent'`, `partnerLayout?: 'inline'|'floating' = 'inline'`, `orbTone?: 'primary'|'accent'|'surface'|'none' = 'primary'`, `orbZIndex?: number = 1`, `ringZIndex?: number`, `imageZIndex?: number`, `mediaZIndex?: number = 2`, `playBadgeZIndex?: number = 4`, `cardsZIndex?: number = 5`, `orbitalMarkers?: boolean`, `accentBar?: boolean = false`, `flat?: boolean = false`, `flipColumns?: boolean = false`, `headingTag?: 'h1'|'h2' = 'h1'`
- **`topCard` items**: `icon?`: `string` (icon) · `eyebrow?`: `string` · `title`: `string` · `subtitle?`: `string` · `zIndex?`: `number` · `class?`: `string`
- **`progressCard` items**: `title`: `string` · `label`: `string` · `percent?`: `number` · `zIndex?`: `number` · `class?`: `string`
- **`bottomCard` items**: `icon?`: `string` (icon) · `eyebrow?`: `string` · `title`: `string` · `subtitle?`: `string` · `zIndex?`: `number` · `class?`: `string`
```yaml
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
- **Props**: `mode?: 'prompt'|'newsletter'|'search'|'code' = 'prompt'`, `announcement?: HeroAnnouncement`, `badge?: string`, `title?: string`, `description?: string`, `placeholder?: string`, `stackTabs?: string[]`, `chips?: string[]`, `chipLayout?: 'pills'|'grid' = 'pills'`, `partnerLogos?: HeroPartnerPill[]`, `actionHref?: string`, `actionLabel?: string`, `submitLabel?: string`, `trustNote?: string`, `endpoint?: string`, `headingTag?: 'h1'|'h2' = 'h1'`
```yaml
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
- **Props**: `previewNavLinks?: HeroPreviewNavLink[]`, `badge?: string`, `avatarItems?: AvatarItem[]`, `avatarCount?: number = 240`, `reviewLabel?: string`, `titleLead?: string`, `titleAccent?: string`, `description?: string`, `primaryCta?: HeroCtaAction`, `secondaryCta?: HeroCtaAction`, `marqueeLabel?: string`, `partners?: HeroMarqueePartner[]`, `speed?: number = 0.85`, `headingTag?: 'h1'|'h2' = 'h1'`
- **`previewNavLinks` items**: `label`: `string` · `href`: `string`
- **`partners` items**: `name`: `string` · `tag?`: `string` · `icon?`: `string` (icon)
```yaml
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

### HomeHero
High-contrast hero band with kicker pill, accent headline, primary/secondary CTAs, and 3 proof highlights.
- **Props**: `eyebrow?: string`, `eyebrowIcon?: string = 'shield'`, `titleLead?: string`, `titleAccent?: string`, `accentStyle?: 'gradient'|'highlight'|'underline'|'pill'|'solid' = 'gradient'`, `accentNoWrap?: boolean = false`, `flat?: boolean = false`, `description?: string`, `primaryHref?: string`, `secondaryHref?: string`, `primaryCta?: HeroCtaAction`, `secondaryCta?: HeroCtaAction`, `highlights?: HomeHeroHighlight[]`, `headingTag?: 'h1'|'h2' = 'h1'`
- **`highlights` items**: `key?`: `string` · `icon?`: `string` (icon) · `title`: `string` · `description?`: `string`
```yaml
  - block: HomeHero
    props:
      eyebrow: "Trusted Engineering"
      titleLead: "Modern"
      titleAccent: "Infrastructure"
      description: "High-speed static delivery built for global multilingual teams."
      primaryCta: { label: "Get Started", href: "/contact/" }
      secondaryCta: { label: "Read Journal", href: "/blog/" }
      highlights:
        - { icon: "shield", title: "ISO Certified", description: "Audit-ready documentation included." }
        - { icon: "bolt", title: "Static Speed", description: "Zero runtime database latency." }
```

### LandingHeroSplit
Two-column hero with headline, CTAs, optional inline subscribe, feature strip, and media.
- **Props**: `announcement?: HeroSplitAnnouncement`, `showAvatarPill?: boolean = false`, `avatarItems?: AvatarItem[]`, `avatarCount?: number`, `avatarLabel?: string`, `showAvatarGroup?: boolean = false`, `avatarRating?: number = 5`, `eyebrow?: string`, `title?: string`, `titleAccent?: string`, `accentStyle?: 'gradient'|'highlight'|'underline'|'pill'|'solid' = 'gradient'`, `accentNoWrap?: boolean = false`, `flat?: boolean = false`, `description?: string`, `primaryCta?: HeroCtaAction`, `secondaryCta?: HeroCtaAction`, `showInlineSubscribe?: boolean = false`, `subscribeEndpoint?: string`, `subscribePlaceholder?: string`, `subscribeSubmitLabel?: string`, `featuresRow?: HeroSplitFeature[]`, `trustNote?: string`, `image?: Image`, `imageAlt?: string`, `mediaStatsOverlay?: HeroSplitMediaStat[]`, `flipColumns?: boolean = false`, `edgeBleedFrame?: boolean = false`, `headingTag?: 'h1'|'h2' = 'h1'`
- **`featuresRow` items**: `icon?`: `string` (icon) · `label`: `string`
- **`mediaStatsOverlay` items**: `value`: `string` · `label`: `string` · `icon?`: `string` (icon)
```yaml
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

## Structural Sections (26)

### AboutSplitSection
Two-column story/about split with highlights checklist, stat tiles, CTAs, and media.
- **Props**: `eyebrow?: string`, `heading?: string`, `description?: string`, `highlights?: string[]`, `stats?: AboutStat[]`, `primaryCta?: AboutCtaAction`, `secondaryCta?: AboutCtaAction`, `image?: Image`, `imageAlt?: string`, `mediaPosition?: 'start'|'end' = 'end'`
- **`stats` items**: `label`: `string` · `value?`: `string` · `count?`: `number` · `suffix?`: `string`
```yaml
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
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `mode?: 'login'|'signup' = 'login'`, `allowModeSwitch?: boolean = true`, `showSocialButtons?: boolean = true`, `endpoint?: string`, `socialEndpoints?: { github?: string; sso?: string }`, `redirectTo?: string`, `preview?: boolean = false`
- **`socialEndpoints` items**: `github?`: `string` · `sso?`: `string`
```yaml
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
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `items?: BentoItem[]`, `numbered?: boolean = true`
- **`items` items**: `title`: `string` · `description`: `string` · `icon?`: `string` (icon) · `indexLabel?`: `string` · `href?`: `string` · `wide?`: `boolean`
```yaml
  - block: BentoCapabilities
    props:
      eyebrow: "Capabilities"
      heading: "Core Platform Pillars"
      items:
        - { icon: "shield", title: "Audit Ready", description: "Traceable logs by default", wide: true }
        - { icon: "bolt", title: "Low Latency", description: "Sub-50ms edge delivery" }
```

### BentoGrid
Asymmetric 5-card feature showcase grid with metric orbital, radar icon, sparkline, chart window, and workflow stack.
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `cards?: BentoGridCardItem[]`, `metricCard?: BentoGridMetricCard`, `securityCard?: BentoGridFeatureCard`, `speedCard?: BentoGridFeatureCard`, `analyticsCard?: BentoGridFeatureCard`, `collaborationCard?: BentoGridFeatureCard`, `workflowRows?: BentoGridWorkflowRow[]`, `sparklineBars?: number[]`, `chartBars?: number[]`, `layout?: 'classic'|'spotlight'|'mosaic'|'showcase' = 'classic'`, `variant?: 'default'|'elevated'|'tinted' = 'default'`, `chartType?: 'bar'|'line' = 'bar'`, `flat?: boolean = false`
- **`cards` items**: `slot?`: `'metric'|'security'|'speed'|'analytics'|'collaboration'` · `title`: `string` · `description?`: `string` · `metric?`: `string` · `icon?`: `string` (icon) · `badge?`: `string` · `href?`: `string` · `sparklineBars?`: `json` · `chartBars?`: `json` · `workflowRows?`: `json`
- **`metricCard` items**: `metric`: `string` · `title`: `string` · `description?`: `string` · `badge?`: `string` · `href?`: `string`
- **`securityCard` items**: `title`: `string` · `description`: `string` · `icon?`: `string` (icon) · `badge?`: `string` · `href?`: `string`
- **`speedCard` items**: `title`: `string` · `description`: `string` · `icon?`: `string` (icon) · `badge?`: `string` · `href?`: `string`
- **`analyticsCard` items**: `title`: `string` · `description`: `string` · `icon?`: `string` (icon) · `badge?`: `string` · `href?`: `string`
- **`collaborationCard` items**: `title`: `string` · `description`: `string` · `icon?`: `string` (icon) · `badge?`: `string` · `href?`: `string`
- **`workflowRows` items**: `icon?`: `string` (icon) · `tone?`: `'success'|'primary'|'accent'` · `title?`: `string` · `subtitle?`: `string` · `badge?`: `string`
```yaml
  - block: BentoGrid
    props:
      layout: "classic"
      variant: "elevated"
      eyebrow: "Architecture"
      heading: "Built for Measurable Uptime"
      cards:
        - { slot: "metric", metric: "99.9%", title: "Audit Pass Rate", badge: "Verified" }
        - { slot: "security", title: "Strict Isolation", description: "Defense-in-depth defaults.", icon: "shield" }
        - { slot: "speed", title: "Instant TTFB", description: "Pre-rendered HTML on global edge.", icon: "bolt" }
        - { slot: "analytics", title: "Live Telemetry", description: "Track conversion and speed budgets.", icon: "sparkles" }
        - { slot: "collaboration", title: "Multilingual CMS", description: "Symmetrical editorial workflows.", icon: "users" }
```

### CarouselSection
Multi-slide Embla carousel with badge, image, description, and optional slide CTA.
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `slides?: CarouselSlide[]`, `autoplay?: boolean = false`, `intervalMs?: number = 6000`
- **`slides` items**: `badge?`: `string` · `title`: `string` · `description`: `string` · `image?`: `string` (image) · `imageAlt?`: `string` · `ctaLabel?`: `string` · `ctaHref?`: `string`
```yaml
  - block: CarouselSection
    props:
      eyebrow: "Highlights"
      heading: "Facility Tour"
      slides:
        - { badge: "Lab 01", title: "Testing Bay", description: "Automated load verification.", image: "src/assets/uploads/lab.jpg", imageAlt: "Testing bay" }
```

### ComparisonTable
Feature-by-plan comparison matrix supporting boolean ticks and text cells.
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `featureColumnLabel?: string`, `columns?: ComparisonColumn[]`, `rows?: ComparisonRow[]`
- **`columns` items**: `label`: `string` · `featured?`: `boolean`
- **`rows` items**: `feature`: `string` · `values`: `json`
```yaml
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
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `channels?: ContactChannel[]`, `phone?: string`, `whatsapp?: string`, `telegram?: string`, `mapEmbedUrl?: string`, `showQuickActions?: boolean = true`, `showMap?: boolean = true`, `formKey?: string`, `source?: string`, `endpoint?: string`, `showTopic?: boolean`, `showPhone?: boolean`, `showCompany?: boolean`, `showBudget?: boolean`, `submitLabel?: string`, `successTitle?: string`, `successDescription?: string`, `redirectTo?: string`, `requirePrivacyConsent?: boolean`, `privacyHref?: string`, `preview?: boolean = false`
- **`channels` items**: `label`: `string` · `value`: `string` · `href?`: `string` · `icon?`: `string` (icon)
```yaml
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
- **Props**: `variant?: 'default'|'compact' = 'default'`, `accentBar?: boolean = false`, `eyebrow?: string`, `title?: string`, `description?: string`, `primaryCta?: CtaAction`, `secondaryCta?: CtaAction`, `flat?: boolean = false`
```yaml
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
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `items?: FaqItem[]`, `openFirst?: boolean = false`, `singleOpen?: boolean = false`, `stickyHeader?: boolean = false`, `sideImage?: Image`, `sideImageAlt?: string`, `sideCard?: FaqSideCard`, `emitSchema?: boolean = false`
- **`items` items**: `question`: `string` · `answer`: `string`
- **`sideCard` items**: `eyebrow?`: `string` · `title`: `string` · `description?`: `string` · `icon?`: `string` (icon) · `cta?`: `ActionLink`
```yaml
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
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `items?: FeatureCardItem[]`, `columns?: 2|3|4 = 3`, `aspect?: '16/9'|'4/3' = '16/9'`
- **`items` items**: `title`: `string` · `description`: `string` · `badge?`: `string` · `icon?`: `string` (icon) · `image?`: `string` (image) · `imageAlt?`: `string` · `tags?`: `string[]` · `href?`: `string` · `ctaLabel?`: `string` · `external?`: `boolean`
```yaml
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
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `tabs?: FeatureTabItem[]`, `variant?: 'pills'|'underline' = 'pills'`
- **`tabs` items**: `id?`: `string` · `label`: `string` · `icon?`: `string` (icon) · `title`: `string` · `description`: `string` · `highlights?`: `string[]` · `cta?`: `ActionLink` · `image?`: `string` (image) · `imageAlt?`: `string`
```yaml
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
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `items?: GalleryItem[]`, `columns?: 2|3|4 = 3`, `enableFilter?: boolean = true`, `enableLightbox?: boolean = true`
- **`items` items**: `title`: `string` · `caption?`: `string` · `category?`: `string` · `image?`: `string` (image) · `alt?`: `string`
```yaml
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

### LatestPostsCarousel
Embla carousel of latest published blog posts with optional category filter and View All CTA.
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `limit?: number = 6`, `category?: string`, `viewAllHref?: string`, `viewAllLabel?: string`
```yaml
  - block: LatestPostsCarousel
    props:
      eyebrow: "Journal"
      heading: "Recent Highlights"
      limit: 6
      viewAllHref: "/blog/"
      viewAllLabel: "All Articles"
```

### LatestPostsSection
Auto-pulls latest published blog posts (or renders explicit `items` overrides).
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `limit?: number = 3`, `category?: string`, `items?: BlogPreviewItem[]`, `viewAllHref?: string`, `viewAllLabel?: string`
- **`items` items**: `title`: `string` · `description?`: `string` · `href`: `string` · `category?`: `string` · `date?`: `string`
```yaml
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
  - block: NewsletterBanner
    props:
      surface: "surface"
      eyebrow: "Newsletter"
      title: "Quarterly Technical Briefings"
      subtitle: "No spam — only release notes and case studies."
```

### ParallaxSection
Full-width or card-framed ChronoTrig parallax image band with overlay and CTAs.
- **Props**: `image?: Image`, `imageAlt?: string`, `eyebrow?: string`, `title?: string`, `description?: string`, `primaryCta?: ParallaxAction`, `secondaryCta?: ParallaxAction`, `variant?: 'full'|'card' = 'full'`, `align?: 'start'|'center' = 'start'`, `speed?: 'subtle'|'medium'|'deep' = 'medium'`, `height?: 'sm'|'md'|'lg' = 'md'`, `overlay?: 'gradient'|'dark'|'subtle' = 'gradient'`, `blur?: boolean = false`, `priority?: boolean = false`
```yaml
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
- **Props**: `eyebrow?: string`, `heading?: string`, `items?: PartnerLogoItem[]`, `columns?: 4|5|6 = 5`, `staggerMode?: StaggerMode`
- **`items` items**: `name`: `string` · `tagline?`: `string` · `href?`: `string` · `external?`: `boolean` · `icon?`: `string` (icon) · `image?`: `string` (image) · `imageAlt?`: `string`
```yaml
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
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `tiers?: PricingTier[]`, `billingToggle?: boolean = false`, `defaultBilling?: 'monthly'|'annual' = 'monthly'`, `monthlyLabel?: string`, `annualLabel?: string`, `annualSaveBadge?: string`
- **`tiers` items**: `eyebrow?`: `string` · `name`: `string` · `price?`: `string` · `amount?`: `number` · `annualPrice?`: `string` · `annualAmount?`: `number` · `currencyPrefix?`: `string` · `currencySuffix?`: `string` · `period?`: `string` · `annualPeriod?`: `string` · `description?`: `string` · `features`: `string[]` · `cta`: `ActionLink` · `featured?`: `boolean` · `badge?`: `string`
```yaml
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
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `steps?: ProcessStep[]`, `variant?: 'cards'|'timeline' = 'cards'`, `cta?: ProcessCta`
- **`steps` items**: `title`: `string` · `description`: `string` · `icon?`: `string` (icon) · `stepLabel?`: `string`
```yaml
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
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `items?: ProductItem[]`, `columns?: 2|3|4 = 3`, `enableFilter?: boolean = true`, `priceCurrency?: string`, `emitSchema?: boolean = true`
- **`items` items**: `title`: `string` · `description`: `string` · `category?`: `string` · `badge?`: `string` · `price`: `number` · `compareAtPrice?`: `number` · `currency?`: `string` · `currencyPrefix?`: `string` · `currencySuffix?`: `string` · `priceCurrency?`: `string` · `availability?`: `'InStock'|'OutOfStock'|'PreOrder'|'LimitedAvailability'` · `sku?`: `string` · `brand?`: `string` · `rating?`: `number` · `reviewCount?`: `number` · `image?`: `string` (image) · `alt?`: `string` · `href?`: `string` · `ctaLabel?`: `string`
```yaml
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
- **Props**: `badge?: string`, `message?: string`, `icon?: string = 'sparkles'`, `cta?: PromoBannerCta`, `variant?: 'primary'|'hero'|'surface'|'accent'`, `dismissible?: boolean = false`
```yaml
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
- **Props**: `eyebrow?: string`, `heading?: string`, `items?: StatItem[]`, `staggerMode?: StaggerMode`
- **`items` items**: `value?`: `string` · `count?`: `number` · `prefix?`: `string` · `suffix?`: `string` · `label`: `string` · `context?`: `string`
```yaml
  - block: ProofStatsRow
    props:
      surface: "surface"
      eyebrow: "Track Record"
      items:
        - { count: 99, suffix: "%", label: "On-Time Delivery" }
        - { value: "ISO 9001", label: "Certified Quality" }
```

### SwipeableTabs
Touch-swipeable Embla tabs with pill or underline navigation, bullet highlights, CTAs, and imagery.
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `tabs?: SwipeableTabItem[]`, `variant?: 'pills'|'underline' = 'pills'`
- **`tabs` items**: `id?`: `string` · `label`: `string` · `title`: `string` · `description`: `string` · `icon?`: `string` (icon) · `highlights?`: `string[]` · `cta?`: `ActionLink` · `image?`: `string` (image) · `imageAlt?`: `string`
```yaml
  - block: SwipeableTabs
    props:
      eyebrow: "Platform"
      heading: "Swipeable Workflows"
      variant: "pills"
      tabs:
        - { label: "Audit", icon: "shield", title: "Automated QA Checks", description: "Verify links, SEO, and accessibility before deploy.", highlights: ["Zero broken links", "WCAG checks"] }
        - { label: "Deploy", icon: "rocket", title: "Global Edge Output", description: "Pure static output deployable anywhere.", highlights: ["Pagefind search", "Precompressed HTML"] }
```

### TeamSection
Team member cards with role, bio, avatar photo, and social links.
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `members?: TeamMember[]`
- **`members` items**: `name`: `string` · `role`: `string` · `bio?`: `string` · `avatar?`: `string` (image) · `avatarAlt?`: `string` · `links?`: `json`
```yaml
  - block: TeamSection
    props:
      eyebrow: "Leadership"
      heading: "Meet the Principals"
      members:
        - { name: "Sara Rahimi", role: "Lead Architect", bio: "12 years in enterprise systems.", avatar: "src/assets/uploads/sara.jpg", avatarAlt: "Sara Rahimi" }
```

### TestimonialGrid
Customer quotes grid with star ratings, company/role, and optional avatars.
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `items?: TestimonialItem[]`
- **`items` items**: `quote`: `string` · `author`: `string` · `role?`: `string` · `company?`: `string` · `rating?`: `number` · `avatar?`: `string` (image) · `avatarAlt?`: `string`
```yaml
  - block: TestimonialGrid
    props:
      eyebrow: "Testimonials"
      heading: "What Clients Say"
      items:
        - { quote: "Delivered ahead of schedule with zero defects.", author: "M. Weber", role: "CTO", company: "Bavaria Precision", rating: 5 }
```

### TestimonialMarquee
Continuous single- or dual-row auto-scrolling testimonial marquee powered by Embla AutoScroll.
- **Props**: `eyebrow?: string`, `heading?: string`, `subheading?: string`, `items?: MarqueeTestimonialItem[]`, `speed?: number = 0.9`, `direction?: 'start'|'end' = 'start'`, `secondaryItems?: MarqueeTestimonialItem[]`, `secondaryDirection?: 'start'|'end'`, `secondarySpeed?: number`, `pauseOnHover?: boolean = true`
- **`items` items**: `quote`: `string` · `author`: `string` · `role?`: `string` · `rating?`: `number`
- **`secondaryItems` items**: `quote`: `string` · `author`: `string` · `role?`: `string` · `rating?`: `number`
```yaml
  - block: TestimonialMarquee
    props:
      eyebrow: "Customer Proof"
      heading: "Trusted Across Industries"
      speed: 0.9
      direction: "start"
      items:
        - { quote: "Passed compliance audit on the first submission.", author: "Dr. H. Becker", role: "QA Director", rating: 5 }
      secondaryItems:
        - { quote: "Sub-second page transitions in both English and German.", author: "L. Weber", role: "Head of Digital", rating: 5 }
```

## Schema-Driven Listing (`CollectionBrowser`)

Embed any enabled collection (`blog`, `projects`, or `content.types.<id>`) in MDX or `client/templates/*.astro` with search, filters, and pagination:
- **Props**: `collection: ContentTypeKey`, `locale?: Locale`, `page?: number = 1`, `totalPages?: number`, `perPage?: number`, `baseHref?: string`, `currentUrl?: string`, `columns?: 2|3|4`, `showSearch?: boolean`, `showFilters?: boolean = true`, `showPagination?: boolean = true`, `syncUrl?: boolean = true`, `contained?: boolean = false`, `showReadingTime?: boolean`, `initialFilters?: InitialCollectionFilters`, `lockedFilters?: LockedCollectionFilters`, `class?: string`
```mdx
<!-- Auto-injected in MDX pages (no import needed) -->
<CollectionBrowser collection="projects" columns={3} contained />
```

## Custom & Override Client Extensions (`client/`)

- **Custom / Overridden Section Blocks (`client/blocks/index.ts`)**: Export components inside `CLIENT_BLOCKS` (and list hero names in `CLIENT_HERO_BLOCKS`) to use bespoke sections or override built-in blocks in `sections:`, `ui.homeSections`, and `site:apply`.
- **Custom Chrome & Page Templates (`client/templates/index.ts`)**: Register `CLIENT_LAYOUT_TEMPLATES` (`header`, `mobileDrawer`, `footer`), `CLIENT_PAGE_TEMPLATES` (`"default"`, `"home"`, named templates), and `CLIENT_COLLECTION_TEMPLATES`.

## Public UI Helpers (8)

For custom `client/blocks/*.astro`, `client/templates/*.astro`, & `client/*Hooks.astro` (`@/components/ui/<Name>.astro`; never raw `<svg>`):
- `Button`: href?:string, variant?:ButtonVariant='primary', size?:ButtonSize='md', block?:boolean=false, icon?:string, iconPosition?:'start'|'end'='end', +6
- `Card`: as?:'div'|'article'…='div', href?:string, external?:boolean=false, variant?:CardVariant='surface', padding?:CardPadding='md', radius?:CardRadius='2xl', +2
- `Icon`: name:string, size?:number|string=20, class?:string='', 'aria-hidden'?:boolean|'true'|…=true, 'aria-label'?:string
- `IconButton`: icon?:string, label:string, size?:number=18, variant?:'glass'|'ghost'='glass', class?:string=''
- `ResponsiveImage`: src:Image, alt?:string='', widths?:number[]=[480, 768, 1280], sizes?:string, format?:'webp'|'avif'|'…='webp', quality?:number=78, +7
- `SectionHeader`: eyebrow?:string, heading?:string, subheading?:string, align?:'start'|'center'='start', class?:string
- `UiAlert`: id?:string, locale?:Locale, variant?:AlertVariant='info', title?:string, description?:string|null, icon?:string, +3
- `UiBadge`: label?:string, locale?:Locale, variant?:BadgeVariant='primary', size?:'sm'|'md'='md', icon?:string, href?:string, +2

# BLOCKS-API

> `npm run blocks:catalog`. Shared section props: `id?`,`locale?`,`surface?`(default|hero|surface|subtle),`backdrop?`,`spacing?`(sm|md|lg),`contained?`,`class?`.
> Shared hero props: `headingTag?`(h1|h2),`backdrop?`,`parallaxImage?`,`showPreviewNav?`,`topBanner?`,`compact?`. Compose: `sections: [{block,props}]`.

## Heroes (8)
HeroCenteredEditorial: titleLead?,titleAccent?,description?,eyebrow?,+18
HeroCommandCli: titleLead?,titleAccent?,description?,eyebrow?,+7
HeroDashboardShowcase: titleLead?,titleAccent?,description?,primaryCta?,+19
HeroFloatingOrbSplit: titleLead?,titleAccent?,titleHighlight?,titleSecondary?,+33
HeroInteractivePrompt: title?,description?,mode?,announcement?,+12
HeroProofMarquee: titleLead?,titleAccent?,description?,primaryCta?,+10
HomeHero: titleLead?,titleAccent?,description?,eyebrow?,+10
LandingHeroSplit: title?,titleAccent?,description?,eyebrow?,+24

## Sections (27)
AboutSplitSection: eyebrow?,heading?,description?,highlights?,+6
AuthFormCard: eyebrow?,heading?,subheading?,mode?,+6
BentoCapabilities: eyebrow?,heading?,subheading?,items?,+1
BentoGrid: eyebrow?,heading?,subheading?,metricCard?,+11
CarouselSection: eyebrow?,heading?,subheading?,slides?,+2
ComparisonTable: eyebrow?,heading?,subheading?,featureColumnLabel?,+2
ContactSplitSection: eyebrow?,heading?,subheading?,channels?,+20
CtaBanner: variant?,accentBar?,eyebrow?,title?,+4
FaqAccordion: eyebrow?,heading?,subheading?,items?,+7
FeatureCardGrid: eyebrow?,heading?,subheading?,items?,+2
FeatureTabsSection: eyebrow?,heading?,subheading?,tabs?,+1
ImageGallerySection: eyebrow?,heading?,subheading?,items?,+3
LatestPostsCarousel: eyebrow?,heading?,subheading?,limit?,+3
LatestPostsSection: eyebrow?,heading?,subheading?,limit?,+4
NewsletterBanner: eyebrow?,title?,subtitle?,baseUrl?,+4
ParallaxSection: image?,imageAlt?,eyebrow?,title?,+10
PartnerLogos: eyebrow?,heading?,items?,columns?,+1
PricingSection: eyebrow?,heading?,subheading?,tiers?,+5
ProcessSteps: eyebrow?,heading?,subheading?,steps?,+2
ProductShowcaseGrid: eyebrow?,heading?,subheading?,items?,+4
PromoBanner: badge?,message?,icon?,cta?,+2
ProofStatsRow: eyebrow?,heading?,items?,staggerMode?
SectionComposer: sections,entryDir?,hasPageH1?
SwipeableTabs: eyebrow?,heading?,subheading?,tabs?,+1
TeamSection: eyebrow?,heading?,subheading?,members?
TestimonialGrid: eyebrow?,heading?,subheading?,items?
TestimonialMarquee: eyebrow?,heading?,subheading?,items?,+6

## Chrome (3)
DefaultFooter(url,+17),DefaultHeader(url,+24),DefaultMobileDrawer(url,+27)

## Core (28)
AnalyticsScripts,BlogPostHeroContent(title,+8),BrandLogo(lightLogo?,+10),CollectionBrowser(collection,+13),ComponentDoc(name,+7),ContactForm(embedded?,+17),CookieConsent(privacyHref?,+1),DevThemePreview,DrawerMenuNode(item,+1),DrawerNavLink(item,+1),DrawerSearch,ExecutiveFooter(url?,+33),FooterMenuNode(item,+1),HeaderMenuBranch(item,+1),HeroCopy(title,+3),HorizontalNavItem(item,+1),LanguageSwitcher(currentLocale,+6),NavMenu(menuId,+4),PageHeader(title,+7),PageHero(image?,+8),PageSection(backdropScale?,+9),PostCard(post,+6),QuickContactWidget,SearchModal,Seo(title,+16),SiteTopBanner(url?,+1),ThemeToggle(variant?,+1),TopLoadingBar

## UI (38)
Accordion(items?,+10),AnnouncementPill(badge?,+9),AvatarGroup(locale?,+6),BackdropLayer(backdrop?,+7),Breadcrumbs(items?,+10),Button(href?,+11),Card(as?,+7),ChipGroup(items,+9),CodeBlock(title?,+9),Divider(orientation?,+6),FormFallbackCard(emailHref,+6),FormFeedbackBox(kind,+1),HeroHeadline(headingTag?,+12),HeroParallaxLayer(locale?,+5),HeroPreviewNav(locale?,+10),HeroShowcaseCard(id,+8),Icon(name,+4),IconBox(icon,+6),IconButton(icon?,+4),Kbd(as?,+4),PartnerStrip(items,+4),RatingStars(rating?,+7),ResponsiveImage(src,+12),SectionHeader(eyebrow?,+4),Skeleton(variant?,+5),SocialLinks(locale?,+5),StatTile(label?,+13),TopBanner(badge?,+6),UiAlert(id?,+8),UiBadge(label?,+7),UiCheckbox(id?,+11),UiDropdown(id?,+7),UiInput(id?,+19),UiModal(id?,+10),UiPagination(locale?,+9),UiProgress(locale?,+13),UiSwitch(id?,+8),UiTooltip(id?,+7)

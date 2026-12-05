#!/usr/bin/env node
/**
 * Synchronizes `.pages.yml` CMS collection definitions and `src/content/<type>/`
 * directories from `app.config.json` + `client/config.json` -> `content.types`.
 *
 * Usage:
 *   npm run content:sync
 *   npm run content:sync -- --check
 *   npm run content:sync -- --dry-run
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readMergedConfig } from './lib/config.mjs';
import { contentDirFor, readContentTypes, rootDir } from './lib/content-types.mjs';
import { readLocaleConfig } from './lib/locales.mjs';
import {
  BACKDROP_VARIANTS,
  COLLECTION_HERO_MODES,
  HERO_BACKGROUNDS,
  HERO_OVERLAYS,
  HERO_SURFACES,
  PAGE_HERO_MODES,
} from './lib/schema-rules.mjs';

function humanize(key) {
  return String(key)
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function yamlScalar(value) {
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  const str = String(value);
  if (/^[A-Za-z0-9_./-]+$/.test(str) && !['true', 'false', 'null'].includes(str)) {
    return `"${str}"`;
  }
  return JSON.stringify(str);
}

function yamlLabel(value) {
  const str = String(value ?? '');
  const needsQuotes =
    str === '' ||
    str.trim() !== str ||
    /^[-?:,[\]{}#&*!|>'"%@`~]/.test(str) ||
    /(?::(?:\s|$)|\s#)/.test(str) ||
    /[\r\n\t]/.test(str) ||
    /^(?:true|false|null|yes|no|on|off)$/i.test(str) ||
    /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(str);
  return needsQuotes ? JSON.stringify(str) : str;
}

function mapFieldToPagesCms(field) {
  const label =
    field.label?.trim() ||
    field.labels?.en?.trim() ||
    humanize(field.name);

  const lines = [
    `      - name: ${field.name}`,
    `        label: ${yamlLabel(label)}`,
  ];

  switch (field.type) {
    case 'text':
      lines.push('        type: text');
      break;
    case 'number':
      lines.push('        type: number');
      break;
    case 'boolean':
      lines.push('        type: boolean');
      break;
    case 'date':
      lines.push('        type: date');
      break;
    case 'image':
      lines.push('        type: image');
      break;
    case 'enum':
      lines.push('        type: select');
      lines.push('        options:');
      lines.push(
        `          values: [${(field.options ?? []).map((opt) => yamlScalar(opt)).join(', ')}]`
      );
      break;
    case 'string[]':
    case 'taxonomy[]':
      lines.push('        type: string');
      lines.push('        list: true');
      break;
    default:
      lines.push('        type: string');
      break;
  }

  if (field.required) {
    lines.push('        required: true');
  }
  if (field.default !== undefined && !Array.isArray(field.default)) {
    lines.push(`        default: ${yamlScalar(field.default)}`);
  }

  return lines.join('\n');
}

const yamlOptions = (values) => `[${values.map((v) => yamlScalar(v)).join(', ')}]`;

function renderOptionalHeroOverrideFields(heroValues) {
  return `      - name: hero
        label: Hero Variant Override
        type: select
        options:
          values: ${yamlOptions(heroValues)}
      - name: heroBackground
        label: Hero Background Mode
        type: select
        options:
          values: ${yamlOptions(HERO_BACKGROUNDS)}
      - name: heroBackdrop
        label: Hero Backdrop Pattern
        type: select
        options:
          values: ${yamlOptions(BACKDROP_VARIANTS)}
      - name: heroSurface
        label: Hero Surface Token
        type: select
        options:
          values: ${yamlOptions(HERO_SURFACES)}
      - name: heroOverlay
        label: Hero Scrim Overlay
        type: select
        options:
          values: ${yamlOptions(HERO_OVERLAYS)}
      - name: template
        label: Bespoke Template Key
        type: string`;
}

const CORE_COLLECTION_BLOCKS = {
  pages: {
    baseFields: new Set([
      'title',
      'slug',
      'description',
      'draft',
      'noindex',
      'hero',
      'heroBackground',
      'heroBackdrop',
      'heroSurface',
      'heroOverlay',
      'container',
      'flushTop',
      'template',
      'image',
    ]),
    yaml: `  - name: pages
    label: Static Pages
    type: collection
    path: src/content/pages
    filename: "{primary}/{locale}.mdx"
    subfolders: true
    format: yaml-frontmatter
    fields:
      - name: title
        label: Title
        type: string
        required: true
      - name: slug
        label: URL Slug (leave empty only for home)
        type: string
      - name: description
        label: Meta Description
        type: string
      - name: draft
        label: Draft
        type: boolean
        default: false
      - name: noindex
        label: Hide from Search (noindex)
        type: boolean
        default: false
      - name: hero
        label: Hero Variant
        type: select
        options:
          values: ${yamlOptions(PAGE_HERO_MODES)}
        default: "none"
      - name: heroBackground
        label: Hero Background Mode
        type: select
        options:
          values: ${yamlOptions(HERO_BACKGROUNDS)}
      - name: heroBackdrop
        label: Hero Backdrop Pattern
        type: select
        options:
          values: ${yamlOptions(BACKDROP_VARIANTS)}
      - name: heroSurface
        label: Hero Surface Token
        type: select
        options:
          values: ${yamlOptions(HERO_SURFACES)}
      - name: heroOverlay
        label: Hero Scrim Overlay
        type: select
        options:
          values: ${yamlOptions(HERO_OVERLAYS)}
      - name: container
        label: Page Container
        type: select
        options:
          values: ["canvas", "contained", "prose"]
        default: "canvas"
      - name: flushTop
        label: Flush Top (under sticky header)
        type: boolean
        default: false
      - name: template
        label: Bespoke Template Key
        type: string
      - name: image
        label: Hero Image
        type: image
      - name: body
        label: Body (MDX)
        type: rich-text`,
  },
  blog: {
    baseFields: new Set([
      'title',
      'slug',
      'description',
      'author',
      'publishedAt',
      'updatedAt',
      'categories',
      'tags',
      'draft',
      'noindex',
      'hero',
      'heroBackground',
      'heroBackdrop',
      'heroSurface',
      'heroOverlay',
      'template',
      'image',
    ]),
    yaml: `  - name: blog
    label: Blog Posts
    type: collection
    path: src/content/blog
    filename: "{primary}/{locale}.mdx"
    subfolders: true
    format: yaml-frontmatter
    fields:
      - name: title
        label: Title
        type: string
        required: true
      - name: slug
        label: Localized Slug
        type: string
        required: true
      - name: description
        label: Summary
        type: string
      - name: author
        label: Author
        type: string
      - name: publishedAt
        label: Publish Date
        type: date
        required: true
      - name: updatedAt
        label: Updated Date
        type: date
      - name: categories
        label: Categories
        type: string
        list: true
      - name: tags
        label: Tags
        type: string
        list: true
      - name: draft
        label: Draft
        type: boolean
        default: false
      - name: noindex
        label: Hide from Search (noindex)
        type: boolean
        default: false
${renderOptionalHeroOverrideFields(COLLECTION_HERO_MODES)}
      - name: image
        label: Cover Image
        type: image
      - name: body
        label: Content (MDX)
        type: rich-text`,
  },
  projects: {
    baseFields: new Set([
      'title',
      'slug',
      'description',
      'client',
      'year',
      'link',
      'stack',
      'categories',
      'tags',
      'draft',
      'noindex',
      'hero',
      'heroBackground',
      'heroBackdrop',
      'heroSurface',
      'heroOverlay',
      'template',
      'image',
    ]),
    yaml: `  - name: projects
    label: Projects & Case Studies
    type: collection
    path: src/content/projects
    filename: "{primary}/{locale}.mdx"
    subfolders: true
    format: yaml-frontmatter
    fields:
      - name: title
        label: Project Title
        type: string
        required: true
      - name: slug
        label: Localized Slug
        type: string
        required: true
      - name: description
        label: Summary
        type: string
      - name: client
        label: Client Name
        type: string
      - name: year
        label: Year
        type: number
      - name: link
        label: Live Project URL
        type: string
      - name: stack
        label: Technologies / Services
        type: string
        list: true
      - name: categories
        label: Categories
        type: string
        list: true
      - name: tags
        label: Tags
        type: string
        list: true
      - name: draft
        label: Draft
        type: boolean
        default: false
      - name: noindex
        label: Hide from Search (noindex)
        type: boolean
        default: false
${renderOptionalHeroOverrideFields(COLLECTION_HERO_MODES)}
      - name: image
        label: Cover Image
        type: image
      - name: body
        label: Case Study (MDX)
        type: rich-text`,
  },
};

export function renderCollectionCmsBlock(type) {
  const core = CORE_COLLECTION_BLOCKS[type.key];
  const configuredFields = Array.isArray(type.fields) ? type.fields : [];

  if (core) {
    const extraFields = configuredFields.filter(
      (f) => f?.name && f.cms !== false && !core.baseFields.has(f.name)
    );
    if (extraFields.length === 0) return core.yaml;

    const extraYaml = extraFields.map(mapFieldToPagesCms).join('\n');
    const bodyNeedle = '      - name: body\n';
    const idx = core.yaml.indexOf(bodyNeedle);
    if (idx === -1) return `${core.yaml}\n${extraYaml}`;
    return `${core.yaml.slice(0, idx)}${extraYaml}\n${core.yaml.slice(idx)}`;
  }

  const label = type.labels?.en?.trim() || humanize(type.key);
  const reserved = new Set([
    'title',
    'slug',
    'description',
    'draft',
    'noindex',
    'hero',
    'heroBackground',
    'heroBackdrop',
    'heroSurface',
    'heroOverlay',
    'template',
    'image',
    'body',
  ]);
  const customFields = configuredFields.filter(
    (f) => f?.name && f.cms !== false && !reserved.has(f.name)
  );

  const lines = [
    `  - name: ${type.key}`,
    `    label: ${yamlLabel(label)}`,
    `    type: collection`,
    `    path: src/content/${type.key}`,
    `    filename: "{primary}/{locale}.mdx"`,
    `    subfolders: true`,
    `    format: yaml-frontmatter`,
    `    fields:`,
    `      - name: title`,
    `        label: Title`,
    `        type: string`,
    `        required: true`,
    `      - name: slug`,
    `        label: Localized Slug`,
    `        type: string`,
    `        required: true`,
    `      - name: description`,
    `        label: Summary`,
    `        type: string`,
  ];

  for (const field of customFields) {
    lines.push(mapFieldToPagesCms(field));
  }

  lines.push(
    `      - name: draft`,
    `        label: Draft`,
    `        type: boolean`,
    `        default: false`,
    `      - name: noindex`,
    `        label: Hide from Search (noindex)`,
    `        type: boolean`,
    `        default: false`,
    renderOptionalHeroOverrideFields(COLLECTION_HERO_MODES),
    `      - name: image`,
    `        label: Cover Image`,
    `        type: image`,
    `      - name: body`,
    `        label: Content (MDX)`,
    `        type: rich-text`
  );

  return lines.join('\n');
}

const LOCALE_EN_DISPLAY_NAMES =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'language' })
    : null;

function formatCmsLocaleLabel(locale, metadata = {}) {
  let englishName = '';
  if (LOCALE_EN_DISPLAY_NAMES) {
    try {
      const resolved = LOCALE_EN_DISPLAY_NAMES.of(locale);
      if (resolved && resolved.toLowerCase() !== locale.toLowerCase()) {
        englishName = resolved;
      }
    } catch {
      // Fallback to metadata name
    }
  }
  const fallbackName = metadata?.[locale]?.name?.trim() || locale.toUpperCase();
  return `${englishName || fallbackName} (${locale})`;
}

function renderLocaleMapField(name, label, localeConfig, indent) {
  const locales = Array.isArray(localeConfig?.locales) && localeConfig.locales.length > 0
    ? localeConfig.locales
    : ['en'];
  const metadata = localeConfig?.metadata ?? {};
  const lines = [
    `${indent}- name: ${name}`,
    `${indent}  label: ${yamlLabel(label)}`,
    `${indent}  type: object`,
    `${indent}  fields:`,
  ];
  for (const loc of locales) {
    lines.push(`${indent}    - name: ${loc}`);
    lines.push(`${indent}      label: ${yamlLabel(formatCmsLocaleLabel(loc, metadata))}`);
    lines.push(`${indent}      type: string`);
  }
  return lines.join('\n');
}

function renderTopBannerFields(localeConfig, { includeItemFields = false, indent = '              ' } = {}) {
  const fields = [];
  if (includeItemFields) {
    fields.push(
      `${indent}- name: id`,
      `${indent}  label: Campaign ID`,
      `${indent}  type: string`,
      `${indent}  required: true`,
      `${indent}- name: enabled`,
      `${indent}  label: Enable Banner`,
      `${indent}  type: boolean`,
      `${indent}  default: true`,
    );
  } else {
    fields.push(
      `${indent}- name: enabled`,
      `${indent}  label: Enable Top Banner`,
      `${indent}  type: boolean`,
      `${indent}  default: false`,
      `${indent}- name: id`,
      `${indent}  label: Campaign ID`,
      `${indent}  type: string`,
      `${indent}  default: "site-announcement"`,
    );
  }

  fields.push(
    `${indent}- name: showDesktop`,
    `${indent}  label: Show on Desktop`,
    `${indent}  type: boolean`,
    `${indent}  default: true`,
    `${indent}- name: showTablet`,
    `${indent}  label: Show on Tablet`,
    `${indent}  type: boolean`,
    `${indent}  default: true`,
    `${indent}- name: showMobile`,
    `${indent}  label: Show on Mobile`,
    `${indent}  type: boolean`,
    `${indent}  default: true`,
    `${indent}- name: variant`,
    `${indent}  label: Visual Style`,
    `${indent}  type: select`,
    `${indent}  options:`,
    `${indent}    values: ["primary", "hero", "surface", "accent", "info", "warning"]`,
    `${indent}  default: "primary"`,
    `${indent}- name: icon`,
    `${indent}  label: Icon Name`,
    `${indent}  type: string`,
    `${indent}- name: heightPx`,
    `${indent}  label: Banner Height (px)`,
    `${indent}  type: number`,
    `${indent}- name: badge`,
    `${indent}  label: Badge Label (Fallback)`,
    `${indent}  type: string`,
    renderLocaleMapField('badgeByLocale', 'Badge Label by Locale', localeConfig, indent),
    `${indent}- name: message`,
    `${indent}  label: Announcement Text (Fallback)`,
    `${indent}  type: string`,
    renderLocaleMapField('messageByLocale', 'Announcement Text by Locale', localeConfig, indent),
    `${indent}- name: ctaLabel`,
    `${indent}  label: Button Label (Fallback)`,
    `${indent}  type: string`,
    renderLocaleMapField('ctaLabelByLocale', 'Button Label by Locale', localeConfig, indent),
    `${indent}- name: ctaHref`,
    `${indent}  label: Button Link (Fallback)`,
    `${indent}  type: string`,
    renderLocaleMapField('ctaHrefByLocale', 'Button Link by Locale', localeConfig, indent),
    `${indent}- name: external`,
    `${indent}  label: Open Link in New Tab`,
    `${indent}  type: boolean`,
    `${indent}  default: false`,
    `${indent}- name: dismissible`,
    `${indent}  label: Allow Dismiss`,
    `${indent}  type: boolean`,
    `${indent}  default: true`,
    `${indent}- name: dismissMode`,
    `${indent}  label: Dismiss Persistence`,
    `${indent}  type: select`,
    `${indent}  options:`,
    `${indent}    values: ["session", "persistent"]`,
    `${indent}  default: "session"`,
    `${indent}- name: dismissTtlDays`,
    `${indent}  label: Persistent Dismiss Days (1-365)`,
    `${indent}  type: number`,
    `${indent}- name: dismissVersion`,
    `${indent}  label: Campaign Version`,
    `${indent}  type: number`,
    `${indent}  default: 1`,
    `${indent}- name: startsAt`,
    `${indent}  label: Starts At (ISO Date/Time)`,
    `${indent}  type: string`,
    `${indent}- name: endsAt`,
    `${indent}  label: Ends At (ISO Date/Time)`,
    `${indent}  type: string`,
    `${indent}- name: excludePaths`,
    `${indent}  label: Exclude Paths`,
    `${indent}  type: string`,
    `${indent}  list: true`,
  );

  return fields.join('\n');
}

export function renderSettingsCmsBlock(localeConfig) {
  const singleFields = renderTopBannerFields(localeConfig, {
    includeItemFields: false,
    indent: '              ',
  });
  const stackedItemFields = renderTopBannerFields(localeConfig, {
    includeItemFields: true,
    indent: '                  ',
  });

  return `  - name: settings
    label: Site Settings (Client CMS)
    type: file
    path: client/cms.json
    format: json
    fields:
      - name: site
        label: Public Site Contact
        type: object
        fields:
          - name: contactEmail
            label: Public Contact Email
            type: string
      - name: business
        label: Business & Contact Details
        type: object
        fields:
          - name: legalName
            label: Legal Name
            type: string
          - name: phone
            label: Phone Number
            type: string
          - name: whatsapp
            label: WhatsApp (Phone or URL)
            type: string
          - name: telegram
            label: Telegram (@handle or URL)
            type: string
          - name: workingHours
            label: Working Hours
            type: string
          - name: address
            label: Street Address
            type: string
          - name: city
            label: City
            type: string
          - name: country
            label: Country
            type: string
          - name: mapEmbedUrl
            label: Map Embed URL (Optional)
            type: string
          - name: geo
            label: Map Coordinates (Geo)
            type: object
            fields:
              - name: lat
                label: Latitude
                type: number
              - name: lng
                label: Longitude
                type: number
      - name: social
        label: Social Profiles
        type: object
        fields:
          - name: github
            label: GitHub URL
            type: string
          - name: twitter
            label: X / Twitter URL
            type: string
          - name: linkedin
            label: LinkedIn URL
            type: string
          - name: instagram
            label: Instagram URL
            type: string
          - name: telegram
            label: Telegram Channel URL
            type: string
      - name: ui
        label: Announcements & UI
        type: object
        fields:
          - name: topBanner
            label: Top Announcement Banner
            type: object
            fields:
${singleFields}
              - name: items
                label: Stacked Banners (Optional)
                type: object
                list: true
                fields:
${stackedItemFields}
          - name: quickContact
            label: Floating Quick-Contact Widget
            type: object
            fields:
              - name: enabled
                label: Enable Quick-Contact Widget
                type: boolean
                default: true
              - name: mobileOnly
                label: Show on Mobile Only
                type: boolean
                default: true
              - name: channels
                label: Active Channels
                type: select
                options:
                  multiple: true
                  values: ["phone", "whatsapp", "telegram"]
      - name: redirects
        label: URL Redirects
        type: object
        list: true
        fields:
          - name: from
            label: Source Path (e.g. /old-page or /old-blog/*)
            type: string
            required: true
          - name: to
            label: Target Path or URL (e.g. /new-page/ or /blog/:splat)
            type: string
            required: true
          - name: status
            label: HTTP Status
            type: select
            options:
              values: [301, 302]
            default: 301`;
}

/**
 * Rewrites the collection blocks and dynamic locale/banner fields inside `.pages.yml`
 * while preserving the leading `media:` section.
 *
 * @param {string} existingYml
 * @param {any[]} types
 * @param {{ defaultLocale?: string, locales?: string[], metadata?: Record<string, { name?: string }> } | null} [localeConfig]
 */
export function buildSyncedPagesYml(existingYml, types, localeConfig = null) {
  const normalized = existingYml.replace(/\r\n/g, '\n');
  const contentMarker = '\ncontent:\n';
  const settingsMarker = '\n  - name: settings\n';

  const contentIdx = normalized.indexOf(contentMarker);
  const settingsIdx = normalized.indexOf(settingsMarker);
  if (contentIdx === -1 || settingsIdx === -1 || settingsIdx <= contentIdx) {
    throw new Error('Could not locate "content:" and "- name: settings" anchors in .pages.yml');
  }

  const prefix = normalized.slice(0, contentIdx + contentMarker.length);
  const resolvedLocales = localeConfig ?? readLocaleConfig(rootDir);

  const blocks = types
    .filter((type) => type.enabled || type.key === 'pages')
    .map((type) => renderCollectionCmsBlock(type));

  const nextYml = `${prefix}${blocks.join('\n\n')}\n\n${renderSettingsCmsBlock(resolvedLocales)}\n`;
  return existingYml.includes('\r\n') ? nextYml.replace(/\n/g, '\r\n') : nextYml;
}

export function syncCollections(targetRootDir = rootDir, { check = false, dryRun = false } = {}) {
  const config = readMergedConfig(targetRootDir);
  const types = readContentTypes(config, targetRootDir);
  const localeConfig = readLocaleConfig(targetRootDir);
  const pagesYmlPath = path.join(targetRootDir, '.pages.yml');
  const hasPagesYml = fs.existsSync(pagesYmlPath);
  if (!hasPagesYml && check) {
    throw new Error(`Missing ${pagesYmlPath}`);
  }
  const existingYml = hasPagesYml ? fs.readFileSync(pagesYmlPath, 'utf-8') : '';
  const nextYml = hasPagesYml ? buildSyncedPagesYml(existingYml, types, localeConfig) : '';

  const missingDirs = [];
  for (const type of types) {
    if (!type.enabled) continue;
    const dir = contentDirFor(type.key, targetRootDir);
    if (!fs.existsSync(dir)) {
      missingDirs.push(dir);
    }
  }

  const ymlChanged = hasPagesYml && existingYml !== nextYml;

  if (!check && !dryRun) {
    for (const dir of missingDirs) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, '.gitkeep'), '', 'utf-8');
    }
    if (ymlChanged) {
      fs.writeFileSync(pagesYmlPath, nextYml, 'utf-8');
    }
  }

  return {
    types,
    ymlChanged,
    missingDirs: missingDirs.map((dir) => path.relative(targetRootDir, dir)),
  };
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  const args = new Set(process.argv.slice(2));
  const check = args.has('--check');
  const dryRun = args.has('--dry-run');

  const result = syncCollections(rootDir, { check, dryRun });

  if (check) {
    if (result.ymlChanged || result.missingDirs.length > 0) {
      if (result.ymlChanged) {
        console.error('❌ .pages.yml is out of sync with content.types.');
      }
      if (result.missingDirs.length > 0) {
        console.error(`❌ Missing content directories: ${result.missingDirs.join(', ')}`);
      }
      console.error('   Run `npm run content:sync` to update.');
      process.exit(1);
    }
    console.log('✅ .pages.yml and content directories are in sync with content.types.');
    process.exit(0);
  }

  if (dryRun) {
    console.log(
      `Dry run: .pages.yml ${result.ymlChanged ? 'would be updated' : 'is up to date'}; ` +
        `${result.missingDirs.length} director(y/ies) would be created.`
    );
    process.exit(0);
  }

  console.log(
    `✅ Content sync complete (.pages.yml: ${result.ymlChanged ? 'updated' : 'unchanged'}, ` +
      `created dirs: ${result.missingDirs.length}).`
  );
}

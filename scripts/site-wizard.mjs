#!/usr/bin/env node
/**
 * Interactive & headless Website Setup Wizard (`npm run site:wizard`).
 *
 * Guides the developer through choosing one of the preset specs in
 * `scripts/schemas/examples/*.site-spec.json` (or starting from a blank
 * blueprint), customizing site identity, branding, locale mode, and applying
 * the complete site setup cleanly via `applySiteSpec()`.
 *
 * Usage:
 *   npm run site:wizard
 *   npm run site:wizard -- --spec=legal --name="My Law Firm" --email="hi@firm.com" --yes --skip-assets
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { VALID_BLUEPRINTS } from './lib/blueprints.mjs';
import { inspectCommercialFontSetup } from './lib/brand-fonts.mjs';
import { readLocaleConfig } from './lib/locales.mjs';
import { applySiteSpec, validateSiteSpec } from './lib/site-apply.mjs';
import { listSpecExamples, resolveSpecExampleOrFile } from './lib/spec-examples.mjs';

function loadThemePresets(rootDir) {
  const target = path.join(rootDir, 'src', 'libs', 'config', 'theme-presets.json');
  return JSON.parse(fs.readFileSync(target, 'utf-8'));
}

/**
 * Builds a complete site-spec payload from interactive or CLI wizard selections.
 *
 * @param {{
 *   baseSpec?: Record<string, any> | null;
 *   blueprint?: string;
 *   name?: string;
 *   shortName?: string;
 *   description?: string;
 *   contactEmail?: string;
 *   author?: string;
 *   robotsPolicy?: string;
 *   preset?: string;
 *   typography?: Record<string, any> | null;
 *   defaultLocale?: string;
 *   solo?: boolean;
 *   allowDraft?: boolean;
 * }} [options]
 */
export function buildWizardSpecFromChoices({
  baseSpec = null,
  blueprint = '',
  name = '',
  shortName = '',
  description = '',
  contactEmail = '',
  author = '',
  robotsPolicy = '',
  preset = '',
  typography = null,
  defaultLocale = '',
  solo = false,
  allowDraft = false,
} = {}) {
  const spec = baseSpec ? structuredClone(baseSpec) : {};
  delete spec.$schema;

  if (blueprint) {
    spec.blueprint = blueprint;
  }

  spec.site = { ...(spec.site ?? {}) };
  if (name) {
    spec.site.name = name;
    if (spec.site.localizedNames && defaultLocale) {
      spec.site.localizedNames = { ...spec.site.localizedNames, [defaultLocale]: name };
    }
  }
  if (shortName) spec.site.shortName = shortName;
  if (description) spec.site.description = description;
  if (contactEmail !== '') spec.site.contactEmail = contactEmail;
  if (author) spec.site.author = author;
  if (robotsPolicy) spec.site.robotsPolicy = robotsPolicy;

  if (preset) {
    spec.brand = {
      ...(spec.brand ?? {}),
      preset,
    };
  }

  const nextTypography = {
    ...(spec.locale?.typography ?? {}),
    ...(typography && typeof typography === 'object' ? typography : {}),
  };

  if (defaultLocale || solo || allowDraft || Object.keys(nextTypography).length > 0) {
    spec.locale = {
      ...(spec.locale ?? {}),
      ...(defaultLocale ? { defaultLocale } : {}),
      ...(solo ? { solo: true } : {}),
      ...(allowDraft ? { allowDraft: true } : {}),
      ...(Object.keys(nextTypography).length > 0 ? { typography: nextTypography } : {}),
    };
  }

  return spec;
}

function parseWizardArgs(argv) {
  const opts = {
    yes: argv.includes('--yes') || argv.includes('-y'),
    dryRun: argv.includes('--dry-run'),
    skipAssets: argv.includes('--skip-assets'),
    json: argv.includes('--json'),
    solo: argv.includes('--solo') || argv.includes('--single-lang'),
    allowDraft: argv.includes('--allow-draft'),
    list: argv.includes('--list'),
    help: argv.includes('--help') || argv.includes('-h'),
    localeFonts: /** @type {Array<{ locale: string; preset: string }>} */ ([]),
  };

  for (const arg of argv) {
    if (!arg.startsWith('--') || !arg.includes('=')) continue;
    const eq = arg.indexOf('=');
    const key = arg.slice(2, eq);
    const val = arg.slice(eq + 1);
    if (key === 'spec' || key === 'preset-spec') opts.spec = val;
    else if (key === 'blueprint') opts.blueprint = val;
    else if (key === 'name') opts.name = val;
    else if (key === 'short-name') opts.shortName = val;
    else if (key === 'desc' || key === 'description') opts.description = val;
    else if (key === 'email') opts.contactEmail = val;
    else if (key === 'author') opts.author = val;
    else if (key === 'robots-policy') opts.robotsPolicy = val;
    else if (key === 'preset') opts.preset = val;
    else if (key === 'font' || key === 'body-font') opts.bodyFont = val;
    else if (key === 'display-font') opts.displayFont = val;
    else if (key === 'locale-font') {
      const sep = val.indexOf(':');
      opts.localeFonts.push({
        locale: sep === -1 ? '' : val.slice(0, sep).trim(),
        preset: sep === -1 ? val.trim() : val.slice(sep + 1).trim(),
      });
    } else if (key === 'default-locale') opts.defaultLocale = val;
    else if (key === 'write-spec') opts.writeSpec = val;
  }
  return opts;
}

function createPromptHelper() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (question, fallback = '') =>
    new Promise((resolve) => {
      const suffix = fallback ? ` [${fallback}]` : '';
      rl.question(`${question}${suffix}: `, (answer) => {
        const trimmed = answer.trim();
        resolve(trimmed === '' ? fallback : trimmed);
      });
    });
  return { ask, close: () => rl.close() };
}

async function runCli() {
  const rootDir = process.cwd();
  const opts = parseWizardArgs(process.argv.slice(2));
  const examples = listSpecExamples(rootDir);

  if (opts.help) {
    console.log(`Usage: npm run site:wizard [options]

Interactive guided website setup wizard with preset site-spec selection.

Options:
  --list                     List available preset specs under scripts/schemas/examples/
  --spec=<id|path>           Preselect a preset ID (${examples.map((e) => e.id).join('|')}) or custom JSON path
  --blueprint=<name>         Blueprint when starting custom (${VALID_BLUEPRINTS.join('|')})
  --name="<Site Name>"       Override site.name
  --short-name="<Short>"     Override site.shortName
  --email="<email>"          Override site.contactEmail
  --author="<Author>"        Override site.author
  --desc="<Description>"     Override site.description
  --robots-policy=<mode>     Set site.robotsPolicy (index|staging-noindex)
  --preset=<palette>         Override brand.preset
  --font=<preset>            Override default-locale body typography preset
  --display-font=<preset>    Override default-locale display typography preset
  --locale-font=<loc:preset> Override typography preset for a specific locale
  --default-locale=<code>    Set default locale (e.g. en, fa)
  --solo / --single-lang     Enable single-language mode
  --allow-draft              Allow switching default locale to a draft home page
  --write-spec=<out.json>    Save the generated spec JSON to disk before applying
  --dry-run                  Preview planned changes without modifying files
  --skip-assets              Skip regenerating brand icons / artwork
  --json                     Output machine-readable JSON
  --yes / -y                 Run non-interactively using flags & chosen preset defaults
`);
    return;
  }

  if (opts.list) {
    if (opts.json) {
      console.log(
        JSON.stringify(
          examples.map(({ spec: _s, ...meta }) => meta),
          null,
          2
        )
      );
      return;
    }
    console.log('\nAvailable Preset Site Specs (scripts/schemas/examples/):');
    examples.forEach((ex, i) => {
      console.log(`  ${i + 1}. ${ex.id} — ${ex.name} [blueprint=${ex.blueprint}, preset=${ex.preset}]`);
      console.log(`     Pages: ${ex.pageKeys.join(', ') || 'none'} | Entries: ${ex.entryCollections.join(', ') || 'none'}`);
    });
    return;
  }

  const localeConfig = readLocaleConfig(rootDir);
  const themePresets = loadThemePresets(rootDir);
  const validPalettes = Object.keys(themePresets.palettes || {});
  const validTypography = Object.keys(themePresets.typographyPresets || {});

  let baseSpec = null;
  let chosenSourceLabel = 'custom';
  let blueprint = opts.blueprint || '';
  let name = opts.name || '';
  let shortName = opts.shortName || '';
  let description = opts.description || '';
  let contactEmail = opts.contactEmail ?? '';
  let author = opts.author || '';
  let robotsPolicy = opts.robotsPolicy || '';
  let preset = opts.preset || '';
  let bodyFont = opts.bodyFont || '';
  let displayFont = opts.displayFont || '';
  let defaultLocale = opts.defaultLocale || localeConfig.defaultLocale || 'en';
  let solo = Boolean(opts.solo);
  let dryRun = Boolean(opts.dryRun);
  let skipAssets = Boolean(opts.skipAssets);

  if (opts.spec) {
    const resolved = resolveSpecExampleOrFile(opts.spec, rootDir);
    baseSpec = resolved.spec;
    chosenSourceLabel = resolved.id;
  }

  if (!opts.yes) {
    if (!process.stdin.isTTY) {
      console.error('❌ Non-interactive terminal detected. Pass `--yes` (and optionally `--spec=<id|path>`).');
      process.exit(1);
    }
    const { ask, close } = createPromptHelper();
    try {
      console.log('\n=== Astro i18n Starter — Website Setup Wizard ===\n');
      if (!baseSpec) {
        console.log('Step 1 — Choose a starting site-spec example:');
        examples.forEach((ex, idx) => {
          console.log(`  ${idx + 1}) ${ex.id.padEnd(10)} ${ex.name} (${ex.blueprint} · ${ex.preset})`);
        });
        console.log(`  ${examples.length + 1}) custom     Start blank / choose blueprint manually`);
        const choiceRaw = await ask('Select option number or preset ID', '1');
        const asNum = Number.parseInt(choiceRaw, 10);
        if (Number.isInteger(asNum) && asNum >= 1 && asNum <= examples.length) {
          const ex = examples[asNum - 1];
          baseSpec = structuredClone(ex.spec);
          chosenSourceLabel = ex.id;
        } else if (Number.isInteger(asNum) && asNum === examples.length + 1) {
          baseSpec = null;
          chosenSourceLabel = 'custom';
        } else if (choiceRaw !== 'custom') {
          const resolved = resolveSpecExampleOrFile(choiceRaw, rootDir);
          baseSpec = resolved.spec;
          chosenSourceLabel = resolved.id;
        }
      } else {
        console.log(`Using spec template: ${chosenSourceLabel}`);
      }

      if (!baseSpec) {
        blueprint = await ask(
          `Blueprint (${VALID_BLUEPRINTS.join('/')})`,
          blueprint || 'corporate'
        );
      } else {
        blueprint = baseSpec.blueprint || blueprint;
      }

      name = await ask('Site Name', name || baseSpec?.site?.name || 'My Client Website');
      shortName = await ask('Short Name', shortName || baseSpec?.site?.shortName || name.split(/\s+/)[0] || 'Site');
      contactEmail = await ask('Contact Email', contactEmail || baseSpec?.site?.contactEmail || 'hello@example.com');
      author = await ask('Default Author', author || baseSpec?.site?.author || name);
      description = await ask('Site Description', description || baseSpec?.site?.description || `${name} official website.`);

      preset = await ask(
        `Brand Palette (${validPalettes.join('/')})`,
        preset || baseSpec?.brand?.preset || 'indigo'
      );
      defaultLocale = await ask(
        `Default Locale (${localeConfig.locales.join('/')})`,
        defaultLocale
      );
      bodyFont = await ask(
        `Body Typography for "${defaultLocale}" (${validTypography.join('/')})`,
        bodyFont ||
          baseSpec?.locale?.typography?.[defaultLocale]?.bodyPreset ||
          localeConfig.metadata?.[defaultLocale]?.typography?.bodyPreset ||
          'system'
      );
      const soloAns = await ask('Single-language solo mode? (yes/no)', solo ? 'yes' : 'no');
      solo = ['y', 'yes', 'true', '1'].includes(soloAns.toLowerCase());

      if (!opts.dryRun) {
        const dryAns = await ask('Dry-run preview only? (yes/no)', 'no');
        dryRun = ['y', 'yes', 'true', '1'].includes(dryAns.toLowerCase());
      }
    } finally {
      close();
    }
  }

  const wizardTypography = { ...(baseSpec?.locale?.typography ?? {}) };
  for (const { locale: loc, preset: locPreset } of opts.localeFonts) {
    if (loc && locPreset) {
      wizardTypography[loc] = { ...(wizardTypography[loc] ?? {}), bodyPreset: locPreset };
    }
  }
  if (bodyFont || displayFont) {
    const existingDefaultTypo =
      wizardTypography[defaultLocale] ?? localeConfig.metadata?.[defaultLocale]?.typography ?? {};
    const nextBody = bodyFont || existingDefaultTypo.bodyPreset || 'system';
    wizardTypography[defaultLocale] = {
      ...existingDefaultTypo,
      bodyPreset: nextBody,
      ...(displayFont ? { displayPreset: displayFont } : {}),
    };
  }

  const finalSpec = buildWizardSpecFromChoices({
    baseSpec,
    blueprint,
    name,
    shortName,
    description,
    contactEmail,
    author,
    robotsPolicy,
    preset,
    typography: wizardTypography,
    defaultLocale,
    solo,
    allowDraft: opts.allowDraft,
  });

  const errors = validateSiteSpec(finalSpec, { rootDir });
  if (errors.length > 0) {
    console.error(`❌ Generated spec has validation errors:\n- ${errors.join('\n- ')}`);
    process.exit(1);
  }

  if (opts.writeSpec && !dryRun) {
    const outPath = path.resolve(rootDir, opts.writeSpec);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(finalSpec, null, 2)}\n`, 'utf-8');
  }

  const result = applySiteSpec(finalSpec, { rootDir, dryRun, skipAssets });
  if (opts.json) {
    console.log(JSON.stringify({ source: chosenSourceLabel, ...result }, null, 2));
    return;
  }

  const label = dryRun ? 'Wizard dry-run complete' : 'Website setup wizard complete';
  console.log(`\n✅ ${label} (template: ${chosenSourceLabel}):`);
  console.log(`   - Blueprint: ${result.blueprint || 'none'}`);
  console.log(`   - Config keys: ${result.configKeysUpdated.join(', ') || 'none'}`);
  console.log(`   - Pages affected: ${result.pages.length}`);
  console.log(`   - Collection entries affected: ${result.entries.length}`);
  console.log(`   - Default locale: ${result.locale.defaultLocale} (${result.locale.locales.join(', ')})`);
  for (const [loc, typo] of Object.entries(finalSpec.locale?.typography ?? {})) {
    const fontCheck = inspectCommercialFontSetup(rootDir, typo?.bodyPreset);
    if (fontCheck.isCommercial && !fontCheck.ok) {
      console.log(
        `   Note: Locale "${loc}" commercial font "${fontCheck.preset}" (${fontCheck.label}) requires placing licensed .woff2 files in public/fonts/ and uncommenting @font-face in client/styles.css.`
      );
    }
  }
  if (!dryRun) {
    console.log('   Next: run `npm run studio` to refine content or `npm run check:quick && npm run build`.');
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  runCli().catch((err) => {
    console.error(`❌ ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}

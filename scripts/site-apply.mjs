#!/usr/bin/env node
/**
 * One-shot declarative site provisioner (`npm run site:apply`).
 *
 * Applies a complete client specification JSON (`--spec=<path>`) across
 * `client/config.json`, `client/locales.json`, `client/messages/*.json`,
 * `src/content/pages/`, `src/content/<collection>/`, brand assets, and
 * Paraglide compilation in one command.
 *
 * Usage:
 *   npm run site:apply -- --spec=client-spec.json [--dry-run] [--skip-assets] [--clear-cms] [--json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { applySiteSpec } from './lib/site-apply.mjs';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: npm run site:apply -- --spec=<path.json> [options]

Options:
  --spec=<path>               Path to declarative client site specification JSON (or "-" for stdin)
  --banner-mobile=true|false  Override spec.ui.topBanner.showMobile on mobile (< 768px)
  --no-banner-mobile          Shortcut for --banner-mobile=false
  --dry-run                   Validate spec and preview all planned changes without writing files
  --skip-assets               Skip regenerating brand icons and content cover placeholders
  --clear-cms                 Reset Layer 3 overrides (client/cms.json) back to {} so config values take effect
  --json                      Emit machine-readable JSON summary
`);
  process.exit(0);
}

function parseBoolFlag(value, flagName) {
  if (value === 'true' || value === '1' || value === 'yes') return true;
  if (value === 'false' || value === '0' || value === 'no') return false;
  console.error(`❌ Invalid boolean value for ${flagName}: "${value}". Expected true or false.`);
  process.exit(1);
}

const specArg = args.find((arg) => arg.startsWith('--spec='));
const positionalSpec = args.find((arg) => !arg.startsWith('--'));
const specPath = specArg ? specArg.slice('--spec='.length).trim() : positionalSpec;
const dryRun = args.includes('--dry-run');
const skipAssets = args.includes('--skip-assets');
const clearCms = args.includes('--clear-cms');
const wantsJson = args.includes('--json');

let bannerMobileOverride;
for (const arg of args) {
  if (arg === '--no-banner-mobile' || arg === '--no-top-banner-mobile') {
    bannerMobileOverride = false;
  } else if (arg === '--banner-mobile' || arg === '--top-banner-mobile') {
    bannerMobileOverride = true;
  } else if (arg.startsWith('--banner-mobile=')) {
    bannerMobileOverride = parseBoolFlag(arg.slice('--banner-mobile='.length), '--banner-mobile');
  } else if (arg.startsWith('--top-banner-mobile=')) {
    bannerMobileOverride = parseBoolFlag(
      arg.slice('--top-banner-mobile='.length),
      '--top-banner-mobile'
    );
  }
}

if (!specPath) {
  console.error('❌ Missing required `--spec=<path.json>` argument.');
  process.exit(1);
}

const rootDir = process.cwd();
let rawSpec;
try {
  rawSpec =
    specPath === '-'
      ? fs.readFileSync(0, 'utf-8')
      : fs.readFileSync(path.resolve(rootDir, specPath), 'utf-8');
} catch (error) {
  console.error(`❌ Failed to read spec file "${specPath}": ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

let spec;
try {
  spec = JSON.parse(rawSpec);
} catch (error) {
  console.error(`❌ Invalid JSON in "${specPath}": ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

if (bannerMobileOverride !== undefined && spec && typeof spec === 'object' && !Array.isArray(spec)) {
  spec.ui = spec.ui && typeof spec.ui === 'object' ? spec.ui : {};
  spec.ui.topBanner =
    spec.ui.topBanner && typeof spec.ui.topBanner === 'object' ? spec.ui.topBanner : {};
  spec.ui.topBanner.showMobile = bannerMobileOverride;
}

try {
  const result = applySiteSpec(spec, { rootDir, dryRun, skipAssets, clearCms });
  if (wantsJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const modeLabel = dryRun ? 'Dry-run preview' : 'Applied site spec';
    console.log(`✅ ${modeLabel}:`);
    console.log(`   - Config keys: ${result.configKeysUpdated.join(', ') || 'none'}`);
    console.log(`   - Pages affected: ${result.pages.length}`);
    console.log(`   - Collection entries affected: ${result.entries.length}`);
    console.log(`   - Missing dictionary keys synced: ${result.i18nSync.totalAdded}`);
    if (result.cmsCleared) {
      console.log('   - Cleared Layer 3 client/cms.json overrides.');
    } else if (Array.isArray(result.cmsShadowingPaths) && result.cmsShadowingPaths.length > 0) {
      const preview = result.cmsShadowingPaths.slice(0, 6).join(', ');
      const suffix = result.cmsShadowingPaths.length > 6 ? ` (+${result.cmsShadowingPaths.length - 6} more)` : '';
      console.warn(
        `⚠️  Warning: client/cms.json contains active Layer 3 override(s) (${preview}${suffix}) that shadow client/config.json. Pass --clear-cms to reset them.`
      );
    }
    if (!dryRun) {
      console.log('   Next: run `npm run check:quick && npm run audit:i18n && npm run build`.');
    }
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (wantsJson) {
    console.log(JSON.stringify({ ok: false, error: message }, null, 2));
  } else {
    console.error(`❌ ${message}`);
  }
  process.exit(1);
}

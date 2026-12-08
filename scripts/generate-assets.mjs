#!/usr/bin/env node
/**
 * Generates the raster brand assets that social platforms and mobile browsers
 * require. Everything is drawn from code so the assets stay reproducible and
 * no binary image editing tool is needed in contributor environments.
 *
 * Existing files are kept so real client artwork is never overwritten by a
 * placeholder; pass `--force` to regenerate every asset in place.
 */
/**
 * Existing files are kept unless `--force` is passed.
 *
 * The generator draws placeholder artwork, so overwriting by default would
 * silently replace a real client photograph or logo with a generated one every
 * time a page or post is scaffolded. `--force` still regenerates everything.
 *
 * When `--from-logo[=<path>]` is passed (or `brand.logo.light` resolves to a
 * file in `src/assets/`), `sharp` derives `apple-touch-icon.png`, PWA icons
 * (`icon-192.png`, `icon-512.png`), `favicon.ico` (16×16 + 32×32 PNG-in-ICO),
 * `favicon.svg` (if SVG source), and `src/assets/og-default.png` cleanly from that logo.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { readAppConfig, rootDir } from './lib/content-types.mjs';
import { isSafeSvg } from './lib/svg-sanitize.mjs';

let cachedSharp = null;
async function getSharp() {
  if (!cachedSharp) {
    const mod = await import('sharp');
    cachedSharp = mod.default ?? mod;
  }
  return cachedSharp;
}

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`Usage: npm run assets:generate -- [options]

Options:
  --brand-only                 Only regenerate favicons, PWA icons, and og-default.png
  --force / -f                 Overwrite existing asset files
  --from-logo[=<path>]         Source logo for light surfaces / icons (defaults to brand.logo.light)
  --from-dark-logo[=<path>]    Source logo for dark OG backgrounds/badges (defaults to brand.logo.dark)
  --og-theme=brand|dark|light  OG default card background style (default: brand)
  --badge-bg=dark|light|transparent  Logo container card on og-default.png (default: dark, or light on --og-theme=light)`);
  process.exit(0);
}

const force = process.argv.includes('--force') || process.argv.includes('-f');
const brandOnly = process.argv.includes('--brand-only');
const fromLogoArg = process.argv.find((arg) => arg === '--from-logo' || arg.startsWith('--from-logo='));
const fromDarkLogoArg = process.argv.find(
  (arg) => arg === '--from-dark-logo' || arg.startsWith('--from-dark-logo=')
);
const ogThemeArg = process.argv.find((arg) => arg.startsWith('--og-theme='));
const badgeBgArg = process.argv.find((arg) => arg.startsWith('--badge-bg='));
const ogTheme = ogThemeArg ? ogThemeArg.slice('--og-theme='.length).trim().toLowerCase() : 'brand';
if (!['brand', 'dark', 'light'].includes(ogTheme)) {
  console.error(`❌ Invalid --og-theme="${ogTheme}". Expected "brand", "dark", or "light".`);
  process.exit(1);
}
const badgeBg = badgeBgArg
  ? badgeBgArg.slice('--badge-bg='.length).trim().toLowerCase()
  : ogTheme === 'light'
    ? 'light'
    : 'dark';
if (!['dark', 'light', 'transparent'].includes(badgeBg)) {
  console.error(`❌ Invalid --badge-bg="${badgeBg}". Expected "dark", "light", or "transparent".`);
  process.exit(1);
}
const skippedAssets = [];

const publicDir = path.join(rootDir, 'public');
// Brand dimensions and the default social-card path are owned by
// `app.config.json` via `readAppConfig()`, so the generator and app agree.
const appConfig = readAppConfig();
// Artwork lives next to the content that uses it, so Astro's `image()`
// helper can resolve it relative to the entry file and optimize it.
// `public/` is reserved for files that need a stable, unprocessed URL.
const contentDir = path.join(rootDir, 'src', 'content');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, pixel) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);

  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0;
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = pixel(x, y);
      const offset = y * stride + 1 + x * 4;
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
      raw[offset + 3] = a;
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Scales a colour to a target relative luminance, keeping its hue.
 *
 * Equal HSL lightness looks very different across hues — a teal reads far
 * brighter than a blue — so the artwork is normalised to keep every hue at a
 * comparable perceived brightness.
 */
function withLuminance([r, g, b], target) {
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (luminance <= 0) return [r, g, b];
  const k = target / luminance;
  return [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k)];
}

function parseHexRgb(hex) {
  if (typeof hex !== 'string') return null;
  const match = hex.trim().match(/^#([0-9a-fA-F]{6})$/);
  if (!match) return null;
  const n = Number.parseInt(match[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h =
    max === rn
      ? (gn - bn) / d + (gn < bn ? 6 : 0)
      : max === gn
        ? (bn - rn) / d + 2
        : (rn - gn) / d + 4;
  h *= 60;
  return [h, s, l];
}

function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

const GLYPH_SEGMENTS = {
  A: [[0, -0.27, -0.21, 0.27], [0, -0.27, 0.21, 0.27], [-0.115, 0.1, 0.115, 0.1]],
  B: [[-0.17, -0.27, -0.17, 0.27], [-0.17, -0.27, 0.1, -0.27], [0.1, -0.27, 0.16, -0.15], [0.16, -0.15, 0.1, -0.01], [-0.17, -0.01, 0.11, -0.01], [0.11, -0.01, 0.18, 0.13], [0.18, 0.13, 0.11, 0.27], [-0.17, 0.27, 0.11, 0.27]],
  C: [[0.16, -0.19, 0.02, -0.27], [0.02, -0.27, -0.14, -0.16], [-0.14, -0.16, -0.14, 0.16], [-0.14, 0.16, 0.02, 0.27], [0.02, 0.27, 0.16, 0.19]],
  D: [[-0.17, -0.27, -0.17, 0.27], [-0.17, -0.27, 0.05, -0.27], [0.05, -0.27, 0.18, -0.11], [0.18, -0.11, 0.18, 0.11], [0.18, 0.11, 0.05, 0.27], [-0.17, 0.27, 0.05, 0.27]],
  E: [[-0.16, -0.27, -0.16, 0.27], [-0.16, -0.27, 0.17, -0.27], [-0.16, 0, 0.11, 0], [-0.16, 0.27, 0.17, 0.27]],
  F: [[-0.16, -0.27, -0.16, 0.27], [-0.16, -0.27, 0.17, -0.27], [-0.16, 0, 0.11, 0]],
  G: [[0.16, -0.19, 0.01, -0.27], [0.01, -0.27, -0.15, -0.16], [-0.15, -0.16, -0.15, 0.16], [-0.15, 0.16, 0.02, 0.27], [0.02, 0.27, 0.17, 0.18], [0.17, 0.18, 0.17, 0.02], [0.03, 0.02, 0.17, 0.02]],
  H: [[-0.17, -0.27, -0.17, 0.27], [0.17, -0.27, 0.17, 0.27], [-0.17, 0, 0.17, 0]],
  I: [[0, -0.27, 0, 0.27], [-0.11, -0.27, 0.11, -0.27], [-0.11, 0.27, 0.11, 0.27]],
  J: [[0.12, -0.27, 0.12, 0.15], [0.12, 0.15, 0.02, 0.27], [0.02, 0.27, -0.11, 0.22], [-0.11, 0.22, -0.15, 0.12]],
  K: [[-0.16, -0.27, -0.16, 0.27], [0.16, -0.27, -0.16, 0.04], [-0.04, -0.04, 0.17, 0.27]],
  L: [[-0.15, -0.27, -0.15, 0.27], [-0.15, 0.27, 0.16, 0.27]],
  M: [[-0.2, 0.27, -0.2, -0.27], [-0.2, -0.27, 0, 0.06], [0, 0.06, 0.2, -0.27], [0.2, -0.27, 0.2, 0.27]],
  N: [[-0.17, 0.27, -0.17, -0.27], [-0.17, -0.27, 0.17, 0.27], [0.17, 0.27, 0.17, -0.27]],
  O: [[0, -0.27, 0.16, -0.15], [0.16, -0.15, 0.16, 0.15], [0.16, 0.15, 0, 0.27], [0, 0.27, -0.16, 0.15], [-0.16, 0.15, -0.16, -0.15], [-0.16, -0.15, 0, -0.27]],
  P: [[-0.16, -0.27, -0.16, 0.27], [-0.16, -0.27, 0.1, -0.27], [0.1, -0.27, 0.17, -0.14], [0.17, -0.14, 0.1, 0], [-0.16, 0, 0.1, 0]],
  Q: [[0, -0.27, 0.16, -0.15], [0.16, -0.15, 0.16, 0.15], [0.16, 0.15, 0, 0.27], [0, 0.27, -0.16, 0.15], [-0.16, 0.15, -0.16, -0.15], [-0.16, -0.15, 0, -0.27], [0.05, 0.11, 0.2, 0.28]],
  R: [[-0.16, -0.27, -0.16, 0.27], [-0.16, -0.27, 0.1, -0.27], [0.1, -0.27, 0.17, -0.14], [0.17, -0.14, 0.1, 0], [-0.16, 0, 0.1, 0], [0.02, 0, 0.18, 0.27]],
  S: [[0.15, -0.21, 0.01, -0.27], [0.01, -0.27, -0.14, -0.18], [-0.14, -0.18, -0.12, -0.04], [-0.12, -0.04, 0.13, 0.04], [0.13, 0.04, 0.15, 0.18], [0.15, 0.18, 0, 0.27], [0, 0.27, -0.15, 0.2]],
  T: [[-0.19, -0.27, 0.19, -0.27], [0, -0.27, 0, 0.27]],
  U: [[-0.16, -0.27, -0.16, 0.14], [-0.16, 0.14, 0, 0.27], [0, 0.27, 0.16, 0.14], [0.16, 0.14, 0.16, -0.27]],
  V: [[-0.19, -0.27, 0, 0.27], [0, 0.27, 0.19, -0.27]],
  W: [[-0.21, -0.27, -0.11, 0.27], [-0.11, 0.27, 0, -0.05], [0, -0.05, 0.11, 0.27], [0.11, 0.27, 0.21, -0.27]],
  X: [[-0.17, -0.27, 0.17, 0.27], [0.17, -0.27, -0.17, 0.27]],
  Y: [[-0.18, -0.27, 0, 0.01], [0.18, -0.27, 0, 0.01], [0, 0.01, 0, 0.27]],
  Z: [[-0.17, -0.27, 0.17, -0.27], [0.17, -0.27, -0.17, 0.27], [-0.17, 0.27, 0.17, 0.27]],
  '0': [[0, -0.27, 0.15, -0.15], [0.15, -0.15, 0.15, 0.15], [0.15, 0.15, 0, 0.27], [0, 0.27, -0.15, 0.15], [-0.15, 0.15, -0.15, -0.15], [-0.15, -0.15, 0, -0.27]],
  '1': [[-0.08, -0.17, 0.02, -0.27], [0.02, -0.27, 0.02, 0.27], [-0.11, 0.27, 0.13, 0.27]],
  '2': [[-0.14, -0.16, -0.02, -0.27], [-0.02, -0.27, 0.13, -0.17], [0.13, -0.17, -0.15, 0.27], [-0.15, 0.27, 0.16, 0.27]],
  '3': [[-0.14, -0.22, 0.02, -0.27], [0.02, -0.27, 0.15, -0.14], [0.15, -0.14, -0.02, -0.01], [-0.02, -0.01, 0.16, 0.13], [0.16, 0.13, 0.01, 0.27], [0.01, 0.27, -0.15, 0.2]],
  '4': [[0.1, 0.27, 0.1, -0.27], [0.1, -0.27, -0.17, 0.08], [-0.17, 0.08, 0.17, 0.08]],
  '5': [[0.14, -0.27, -0.14, -0.27], [-0.14, -0.27, -0.14, -0.04], [-0.14, -0.04, 0.04, -0.04], [0.04, -0.04, 0.16, 0.11], [0.16, 0.11, 0.01, 0.27], [0.01, 0.27, -0.15, 0.2]],
  '6': [[0.12, -0.23, -0.03, -0.27], [-0.03, -0.27, -0.16, -0.06], [-0.16, -0.06, -0.15, 0.15], [-0.15, 0.15, 0, 0.27], [0, 0.27, 0.16, 0.14], [0.16, 0.14, 0.02, 0], [0.02, 0, -0.15, 0.04]],
  '7': [[-0.16, -0.27, 0.16, -0.27], [0.16, -0.27, -0.05, 0.27]],
  '8': [[0, -0.27, 0.14, -0.15], [0.14, -0.15, 0, -0.01], [0, -0.01, -0.14, -0.15], [-0.14, -0.15, 0, -0.27], [0, -0.01, 0.16, 0.13], [0.16, 0.13, 0, 0.27], [0, 0.27, -0.16, 0.13], [-0.16, 0.13, 0, -0.01]],
  '9': [[0.15, -0.04, 0, 0], [0, 0, -0.15, -0.13], [-0.15, -0.13, 0, -0.27], [0, -0.27, 0.15, -0.14], [0.15, -0.14, 0.14, 0.08], [0.14, 0.08, -0.02, 0.27], [-0.02, 0.27, -0.14, 0.22]],
};

const PRISM_SEGMENTS = [
  [0, -0.27, 0.21, 0],
  [0.21, 0, 0, 0.27],
  [0, 0.27, -0.21, 0],
  [-0.21, 0, 0, -0.27],
  [0, -0.11, 0.09, 0],
  [0.09, 0, 0, 0.11],
  [0, 0.11, -0.09, 0],
  [-0.09, 0, 0, -0.11],
];

function resolveBrandSegments() {
  const shortName = String(appConfig.site?.shortName || appConfig.site?.name || '').trim();
  const initial = shortName.toUpperCase().match(/[A-Z0-9]/)?.[0];
  return (initial && GLYPH_SEGMENTS[initial]) || PRISM_SEGMENTS;
}

const brandSegments = resolveBrandSegments();
const themePresetsPath = path.join(rootDir, 'src', 'libs', 'config', 'theme-presets.json');
const themePresets = fs.existsSync(themePresetsPath)
  ? JSON.parse(fs.readFileSync(themePresetsPath, 'utf-8'))
  : { palettes: {} };
const activePreset = appConfig.brand?.preset ? themePresets.palettes?.[appConfig.brand.preset] : null;
const resolvedPrimaryHex =
  appConfig.brand?.primaryColor ?? activePreset?.primary ?? appConfig.brand?.themeColor;
const resolvedAccentHex = appConfig.brand?.accentColor ?? activePreset?.accent ?? null;

const primaryBrandRgb = parseHexRgb(resolvedPrimaryHex) ?? [67, 56, 202];
const [brandHue, brandSat, brandLight] = rgbToHsl(...primaryBrandRgb);
const companionBrandRgb =
  parseHexRgb(resolvedAccentHex) ??
  hslToRgb(
    (brandHue + 305) % 360,
    Math.min(0.9, Math.max(0.55, brandSat)),
    Math.min(0.46, Math.max(0.32, brandLight * 0.78))
  );

/** Draws a white, round-capped brand monogram or prism emblem centred in a square of `size` pixels. */
function glyphCoverage(px, py, size, scale = 1, offsetX = 0, offsetY = 0) {
  const cx = offsetX + size / 2;
  const cy = offsetY + size / 2;
  const s = size * scale;

  let distance = Number.POSITIVE_INFINITY;
  for (const [ax, ay, bx, by] of brandSegments) {
    const segDist = distanceToSegment(
      px,
      py,
      cx + s * ax,
      cy + s * ay,
      cx + s * bx,
      cy + s * by
    );
    if (segDist < distance) distance = segDist;
  }
  const thickness = s * 0.055;

  return Math.max(0, Math.min(1, thickness + 0.75 - distance));
}

function brandPixel(width, height, options = {}) {
  const { icon = false } = options;
  return (x, y) => {
    const nx = x / width;
    const ny = y / height;
    const t = Math.min(1, nx * 0.65 + ny * 0.35);
    let r = mix(primaryBrandRgb[0], companionBrandRgb[0], t);
    let g = mix(primaryBrandRgb[1], companionBrandRgb[1], t);
    let b = mix(primaryBrandRgb[2], companionBrandRgb[2], t);

    // Soft radial light in the upper-left keeps flat gradients from looking dead.
    const glow = Math.max(0, 1 - Math.hypot(nx - 0.25, ny - 0.2) * 1.7);
    r = Math.min(255, r + glow * 26);
    g = Math.min(255, g + glow * 16);
    b = Math.min(255, b + glow * 20);

    const size = icon ? Math.min(width, height) : Math.min(width, height) * 0.62;
    const offsetX = icon ? (width - size) / 2 : width * 0.06;
    const offsetY = icon ? (height - size) / 2 : (height - size) / 2;
    const coverage = glyphCoverage(x, y, size, 1, offsetX, offsetY);

    if (coverage > 0) {
      r = mix(r, 255, coverage);
      g = mix(g, 255, coverage);
      b = mix(b, 255, coverage);
    }

    if (!icon) {
      // Thin ring framing the glyph, echoing the favicon's orbit.
      const cx = width * 0.36;
      const cy = height / 2;
      const radius = Math.min(width, height) * 0.31;
      const ring = Math.abs(Math.hypot(x - cx, y - cy) - radius);
      const ringCoverage = Math.max(0, Math.min(1, 1.5 - ring));
      r = mix(r, 255, ringCoverage * 0.28);
      g = mix(g, 255, ringCoverage * 0.28);
      b = mix(b, 255, ringCoverage * 0.28);

      // Three tonal bars suggest a title block without embedding a font.
      const bars = [
        { y: 0.64, x0: 0.62, x1: 0.9, weight: 0.03, alpha: 0.75 },
        { y: 0.71, x0: 0.62, x1: 0.84, weight: 0.018, alpha: 0.45 },
        { y: 0.76, x0: 0.62, x1: 0.78, weight: 0.018, alpha: 0.28 },
      ];
      for (const bar of bars) {
        const bx = nx >= bar.x0 && nx <= bar.x1;
        const by = Math.abs(ny - bar.y) <= bar.weight / 2;
        if (bx && by) {
          r = mix(r, 255, bar.alpha);
          g = mix(g, 255, bar.alpha);
          b = mix(b, 255, bar.alpha);
        }
      }
    }

    return [Math.round(r), Math.round(g), Math.round(b), 255];
  };
}

function hslToRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hue = ((h % 360) + 360) % 360 / 60;
  const x = c * (1 - Math.abs((hue % 2) - 1));
  const [r1, g1, b1] =
    hue < 1
      ? [c, x, 0]
      : hue < 2
        ? [x, c, 0]
        : hue < 3
          ? [0, c, x]
          : hue < 4
            ? [0, x, c]
            : hue < 5
              ? [x, 0, c]
              : [c, 0, x];
  const m = l - c / 2;
  return [(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255];
}

/**
 * Abstract editorial artwork: a deep saturated wash, two colour glows,
 * technical rings and a dot grid. Deterministic for a given hue, so covers
 * stay reproducible.
 *
 * The palette is deliberately luminous. This artwork is used as the *background*
 * of the hero band, where only a light scrim may sit on top of it — a dark
 * illustration would be swallowed by the scrim that keeps the copy legible,
 * and the hero would read as a plain black bar.
 *
 * The features are placed in the vertical middle so the artwork still reads
 * after the wide crop a short, full-bleed hero band takes out of a 16:9 image.
 */
function artPixel(width, height, hue) {
  const accent = withLuminance(hslToRgb(hue, 0.82, 0.62), 118);
  const secondary = withLuminance(hslToRgb((hue + 46) % 360, 0.78, 0.58), 96);
  const deep = withLuminance(hslToRgb((hue + 8) % 360, 0.64, 0.24), 42);

  return (x, y) => {
    const nx = x / width;
    const ny = y / height;

    // Base wash — deep and saturated, never flat black.
    let r = mix(deep[0] * 0.62, deep[0] * 1.25, ny);
    let g = mix(deep[1] * 0.62, deep[1] * 1.25, ny);
    let b = mix(deep[2] * 0.62, deep[2] * 1.25, ny);

    // Two wide, soft glows carry the colour.
    const glowA = Math.max(0, 1 - Math.hypot((nx - 0.26) * 0.92, (ny - 0.4) * 1.3)) ** 1.8;
    const glowB = Math.max(0, 1 - Math.hypot((nx - 0.8) * 0.88, (ny - 0.58) * 1.2)) ** 1.9;
    r += glowA * accent[0] * 0.95 + glowB * secondary[0] * 0.82;
    g += glowA * accent[1] * 0.95 + glowB * secondary[1] * 0.82;
    b += glowA * accent[2] * 0.95 + glowB * secondary[2] * 0.82;

    // Concentric rings anchored in the middle-end.
    const centerX = 0.74;
    const centerY = 0.44;
    const ringDistance = Math.hypot(nx - centerX, ny - centerY);
    const ringPhase = (ringDistance % 0.07) / 0.07;
    const ring = ringDistance < 0.62 && ringPhase < 0.055 ? 0.4 * (1 - ringDistance * 1.05) : 0;

    // Dot grid across the lower-start quadrant.
    const dotX = (nx % 0.04) - 0.02;
    const dotY = (ny % 0.04) - 0.02;
    const dot =
      nx < 0.5 && ny > 0.5 && Math.hypot(dotX, dotY) < 0.0038
        ? 0.34 * Math.min(1, (0.95 - ny) * 2.2 + 0.45)
        : 0;

    // Diagonal light sweep for depth.
    const band = Math.max(0, 1 - Math.abs(nx * 0.75 + ny * 0.66 - 0.86) * 4.2) * 0.16;

    const veil = Math.min(1, ring + dot + band);
    r = mix(r, 255, veil);
    g = mix(g, 255, veil);
    b = mix(b, 255, veil);

    // Soft vignette so the edges read as deliberate.
    const vignette = Math.max(0, Math.hypot(nx - 0.5, ny - 0.5) - 0.34) * 0.26;
    r = mix(r, 6, vignette);
    g = mix(g, 8, vignette);
    b = mix(b, 22, vignette);

    return [
      Math.round(Math.min(255, Math.max(0, r))),
      Math.round(Math.min(255, Math.max(0, g))),
      Math.round(Math.min(255, Math.max(0, b))),
      255,
    ];
  };
}

function buildMultiSizeIco(pngBuffers) {
  const count = pngBuffers.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, buffer } of pngBuffers) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffers.map((item) => item.buffer)]);
}

function resolveConfiguredLogoFile(configuredValue) {
  const cleanVal = String(configuredValue || '').trim();
  if (!cleanVal) return null;
  if (/^\/?src\/assets\//i.test(cleanVal)) {
    const assetsRoot = path.resolve(rootDir, 'src', 'assets');
    const rel = cleanVal.replace(/^\/?src\/assets\/+/i, '');
    const candidate = path.resolve(assetsRoot, rel);
    if (
      candidate.startsWith(assetsRoot + path.sep) &&
      fs.existsSync(candidate) &&
      fs.statSync(candidate).isFile()
    ) {
      return candidate;
    }
    return null;
  }
  const candidate = path.resolve(publicDir, cleanVal.replace(/^\/+/, ''));
  if (
    candidate.startsWith(publicDir + path.sep) &&
    fs.existsSync(candidate) &&
    fs.statSync(candidate).isFile()
  ) {
    return candidate;
  }
  return null;
}

function resolveLogoSourcePath() {
  if (fromLogoArg && fromLogoArg.includes('=')) {
    const raw = fromLogoArg.slice('--from-logo='.length).trim();
    if (!raw) return null;
    const candidate = path.resolve(rootDir, raw);
    if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
      console.error(`❌ Logo file not found for --from-logo: "${raw}"`);
      process.exit(1);
    }
    return candidate;
  }

  const configuredLight = resolveConfiguredLogoFile(appConfig.brand?.logo?.light);
  if (configuredLight) return configuredLight;

  if (fromLogoArg) {
    console.error('❌ --from-logo requested, but neither a path nor an existing brand.logo.light file was found.');
    process.exit(1);
  }
  return null;
}

function resolveDarkLogoSourcePath() {
  if (fromDarkLogoArg && fromDarkLogoArg.includes('=')) {
    const raw = fromDarkLogoArg.slice('--from-dark-logo='.length).trim();
    if (!raw) return null;
    const candidate = path.resolve(rootDir, raw);
    if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
      console.error(`❌ Dark logo file not found for --from-dark-logo: "${raw}"`);
      process.exit(1);
    }
    return candidate;
  }

  const configuredDark = resolveConfiguredLogoFile(appConfig.brand?.logo?.dark);
  if (configuredDark) return configuredDark;

  if (fromDarkLogoArg) {
    console.error(
      '❌ --from-dark-logo requested, but neither a path nor an existing brand.logo.dark file was found.'
    );
    process.exit(1);
  }
  return null;
}

async function renderLogoIconPng(logoPath, size, { opaqueBackground = false } = {}) {
  const sharp = await getSharp();
  const padding = Math.max(4, Math.round(size * 0.14));
  const innerSize = Math.max(8, size - padding * 2);
  const bgHex = appConfig.brand?.backgroundColor || '#f8fafc';
  const bgRgb = parseHexRgb(bgHex) ?? [248, 250, 252];
  const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

  const fgLogo = await sharp(logoPath)
    .resize(innerSize, innerSize, { fit: 'contain', background: transparent })
    .png()
    .toBuffer();

  return await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: opaqueBackground ? { r: bgRgb[0], g: bgRgb[1], b: bgRgb[2], alpha: 1 } : transparent,
    },
  })
    .composite([{ input: fgLogo, left: padding, top: padding }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function renderLogoOgPng(
  lightLogoPath,
  darkLogoPath,
  width,
  height,
  { themeMode = 'brand', badgeMode = 'dark' } = {}
) {
  const sharp = await getSharp();
  const darkBaseRgb = parseHexRgb(appConfig.brand?.darkThemeColor) ?? [15, 23, 42];
  const lightBaseRgb = parseHexRgb(appConfig.brand?.backgroundColor) ?? [248, 250, 252];

  const baseCanvas = encodePng(width, height, (x, y) => {
    const nx = x / width;
    const ny = y / height;
    const t = Math.min(1, nx * 0.65 + ny * 0.35);
    const glow = Math.max(0, 1 - Math.hypot(nx - 0.25, ny - 0.2) * 1.7);

    if (themeMode === 'dark') {
      const tintR = mix(darkBaseRgb[0], primaryBrandRgb[0], 0.14);
      const tintG = mix(darkBaseRgb[1], primaryBrandRgb[1], 0.14);
      const tintB = mix(darkBaseRgb[2], primaryBrandRgb[2], 0.14);
      const r = Math.min(255, mix(darkBaseRgb[0], tintR, t) + glow * primaryBrandRgb[0] * 0.18);
      const g = Math.min(255, mix(darkBaseRgb[1], tintG, t) + glow * primaryBrandRgb[1] * 0.18);
      const b = Math.min(255, mix(darkBaseRgb[2], tintB, t) + glow * primaryBrandRgb[2] * 0.18);
      return [Math.round(r), Math.round(g), Math.round(b), 255];
    }

    if (themeMode === 'light') {
      const tintR = mix(lightBaseRgb[0], primaryBrandRgb[0], 0.08);
      const tintG = mix(lightBaseRgb[1], primaryBrandRgb[1], 0.08);
      const tintB = mix(lightBaseRgb[2], primaryBrandRgb[2], 0.08);
      const r = Math.min(255, mix(lightBaseRgb[0], tintR, t) + glow * 8);
      const g = Math.min(255, mix(lightBaseRgb[1], tintG, t) + glow * 8);
      const b = Math.min(255, mix(lightBaseRgb[2], tintB, t) + glow * 8);
      return [Math.round(r), Math.round(g), Math.round(b), 255];
    }

    const r = Math.min(255, mix(primaryBrandRgb[0], companionBrandRgb[0], t) + glow * 24);
    const g = Math.min(255, mix(primaryBrandRgb[1], companionBrandRgb[1], t) + glow * 16);
    const b = Math.min(255, mix(primaryBrandRgb[2], companionBrandRgb[2], t) + glow * 20);
    return [Math.round(r), Math.round(g), Math.round(b), 255];
  });

  const surfaceIsDark =
    badgeMode === 'dark' || (badgeMode === 'transparent' && themeMode !== 'light');
  const selectedLogoPath = surfaceIsDark && darkLogoPath ? darkLogoPath : lightLogoPath;

  const badgeWidth = Math.round(Math.min(width, height) * 0.42);
  const badgeHeight = badgeWidth;
  const innerSize = badgeMode === 'transparent' ? Math.round(badgeWidth * 0.78) : Math.round(badgeWidth * 0.68);
  const logoOverlay = await sharp(selectedLogoPath)
    .resize(innerSize, innerSize, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  const cardLeft = Math.round((width - badgeWidth) / 2);
  const cardTop = Math.round((height - badgeHeight) / 2);
  const composites = [];

  if (badgeMode === 'dark') {
    const badgeBackdrop = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${badgeWidth}" height="${badgeHeight}"><rect width="${badgeWidth}" height="${badgeHeight}" rx="36" fill="#0f172a" fill-opacity="0.28" stroke="#ffffff" stroke-opacity="0.22" stroke-width="2" /></svg>`
    );
    composites.push({ input: badgeBackdrop, left: cardLeft, top: cardTop });
  } else if (badgeMode === 'light') {
    const badgeBackdrop = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${badgeWidth}" height="${badgeHeight}"><rect width="${badgeWidth}" height="${badgeHeight}" rx="36" fill="#ffffff" fill-opacity="0.92" stroke="#0f172a" stroke-opacity="0.12" stroke-width="2" /></svg>`
    );
    composites.push({ input: badgeBackdrop, left: cardLeft, top: cardTop });
  }

  composites.push({
    input: logoOverlay,
    left: cardLeft + Math.round((badgeWidth - innerSize) / 2),
    top: cardTop + Math.round((badgeHeight - innerSize) / 2),
  });

  return await sharp(baseCanvas).composite(composites).png({ compressionLevel: 9 }).toBuffer();
}

function writeTargetBufferIfAllowed(relFromRoot, buffer) {
  const cleanRel = relFromRoot.replace(/\\/g, '/').replace(/^\/+/, '');
  const filePath = path.join(rootDir, cleanRel);
  if (!force && fs.existsSync(filePath)) {
    skippedAssets.push(path.relative(rootDir, filePath));
    return false;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
  const kb = (buffer.length / 1024).toFixed(1);
  console.log(`✅ ${cleanRel} (${kb} KB)`);
  return true;
}

function writeBufferIfAllowed(filename, buffer) {
  return writeTargetBufferIfAllowed(path.posix.join('public', filename), buffer);
}

/** Writes the generated artwork of a content group under `src/assets/content/`. */
function writeArtwork(collection, group, width, height, hue) {
  const relPath = path.posix.join('src', 'assets', 'content', collection, group, `${group}.png`);
  const filePath = path.join(rootDir, relPath);
  if (!force && fs.existsSync(filePath)) {
    skippedAssets.push(path.relative(rootDir, filePath));
    return;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, encodePng(width, height, artPixel(width, height, hue)));
  const kb = (fs.statSync(filePath).size / 1024).toFixed(1);
  console.log(`✅ ${relPath} (${width}×${height}, ${kb} KB)`);
}

function writeTargetAsset(relFromRoot, width, height, options) {
  const cleanRel = relFromRoot.replace(/\\/g, '/').replace(/^\/+/, '');
  const filePath = path.join(rootDir, cleanRel);
  if (!force && fs.existsSync(filePath)) {
    skippedAssets.push(path.relative(rootDir, filePath));
    return;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, encodePng(width, height, brandPixel(width, height, options)));
  const kb = (fs.statSync(filePath).size / 1024).toFixed(1);
  console.log(`✅ ${cleanRel} (${width}×${height}, ${kb} KB)`);
}

function writeAsset(filename, width, height, options) {
  writeTargetAsset(path.posix.join('public', filename), width, height, options);
}

fs.mkdirSync(publicDir, { recursive: true });

const logoSourcePath = resolveLogoSourcePath();
const darkLogoSourcePath = resolveDarkLogoSourcePath();
const effectiveLightLogoPath = logoSourcePath ?? darkLogoSourcePath;
const rawAppleTouchIcon = appConfig.brand.appleTouchIcon;
const appleTouchIcon =
  typeof rawAppleTouchIcon === 'string'
    ? { file: rawAppleTouchIcon.trim() || 'apple-touch-icon.png', size: 180 }
    : rawAppleTouchIcon;
const { icons } = appConfig.brand;
const { socialImage } = appConfig.site;

const resolveOgTargetRel = () => {
  const raw = String(socialImage.path || 'src/assets/og-default.png')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!raw) return 'src/assets/og-default.png';
  if (/^src\/assets\//i.test(raw)) return raw.replace(/^src\/assets\//i, 'src/assets/');
  return `src/assets/${path.posix.basename(raw)}`;
};

if (effectiveLightLogoPath) {
  console.log(`🎨 Generating brand icon suite from logo: ${path.relative(rootDir, effectiveLightLogoPath)}`);
  if (darkLogoSourcePath && darkLogoSourcePath !== effectiveLightLogoPath) {
    console.log(`🌙 Using dark-surface logo when applicable: ${path.relative(rootDir, darkLogoSourcePath)}`);
  }
  const applePng = await renderLogoIconPng(effectiveLightLogoPath, appleTouchIcon.size, {
    opaqueBackground: true,
  });
  writeBufferIfAllowed(appleTouchIcon.file, applePng);

  for (const icon of icons) {
    const iconPng = await renderLogoIconPng(effectiveLightLogoPath, icon.size, { opaqueBackground: false });
    writeBufferIfAllowed(icon.file, iconPng);
  }

  const ico16 = await renderLogoIconPng(effectiveLightLogoPath, 16, { opaqueBackground: false });
  const ico32 = await renderLogoIconPng(effectiveLightLogoPath, 32, { opaqueBackground: false });
  writeBufferIfAllowed('favicon.ico', buildMultiSizeIco([
    { size: 16, buffer: ico16 },
    { size: 32, buffer: ico32 },
  ]));

  if (path.extname(effectiveLightLogoPath).toLowerCase() === '.svg') {
    const rawSvg = fs.readFileSync(effectiveLightLogoPath, 'utf-8');
    if (isSafeSvg(rawSvg)) {
      writeBufferIfAllowed('favicon.svg', Buffer.from(rawSvg, 'utf-8'));
    }
  }

  const defaultOgBuffer = await renderLogoOgPng(
    effectiveLightLogoPath,
    darkLogoSourcePath,
    socialImage.width,
    socialImage.height,
    { themeMode: ogTheme, badgeMode: badgeBg }
  );
  writeTargetBufferIfAllowed(resolveOgTargetRel(), defaultOgBuffer);
} else {
  writeAsset(appleTouchIcon.file, appleTouchIcon.size, appleTouchIcon.size, { icon: true });
  for (const icon of icons) {
    writeAsset(icon.file, icon.size, icon.size, { icon: true });
  }
  writeTargetAsset(resolveOgTargetRel(), socialImage.width, socialImage.height, {
    icon: false,
  });
}

// The shared hero background is a photograph (`src/assets/hero/hero-0.jpg`),
// not generated artwork, so it is not produced here.

/** Lists the group folder names of a content collection, sorted. */
function contentGroups(collectionDir) {
  if (!fs.existsSync(collectionDir)) return [];
  return fs
    .readdirSync(collectionDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

// One cover per entry group of every declared content type, so `assets:generate`
// keeps artwork in sync with the collections `content.types` declares.
const COVER_HUES = [262, 198, 330, 158, 32, 286, 210, 350];
const TYPE_HUES = {
  projects: [212, 168, 318, 24, 276],
};

// Artwork is generated into `src/assets/content/<type>/<group>/<group>.png` for every
// declared collection so Astro optimizes every cover during the build.
if (!brandOnly) {
  for (const [type] of Object.entries(appConfig.content?.types ?? {})) {
    if (type === 'pages') continue;
    const hues = TYPE_HUES[type] ?? COVER_HUES;
    contentGroups(path.join(contentDir, type)).forEach((group, index) => {
      writeArtwork(type, group, 1200, 675, hues[index % hues.length]);
    });
  }

  // One cover per page group, so every page has its own hero background.
  const PAGE_HUES = [232, 292, 172, 336, 208, 24];
  contentGroups(path.join(contentDir, 'pages')).forEach((group, index) => {
    writeArtwork('pages', group, 1200, 675, PAGE_HUES[index % PAGE_HUES.length]);
  });
}

if (skippedAssets.length > 0) {
  console.log(
    `⏭️  Kept ${skippedAssets.length} existing asset(s) (pass --force to regenerate): ${skippedAssets.join(', ')}`
  );
}

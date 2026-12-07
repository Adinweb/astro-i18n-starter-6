/**
 * Studio i18n dictionary and locale metadata handlers.
 */
import fs from 'node:fs';
import path from 'node:path';
import { compileMessages } from '../compile-messages.mjs';
import { readLocaleConfig, writeLocaleConfig } from '../locales.mjs';
import {
  readClientMessages,
  readCoreMessages,
  stripSchema,
  writeClientMessages,
} from '../merge-messages.mjs';
import { resolveDefaultLocaleTypography } from '../brand-fonts.mjs';
import {
  LOCALE_CALENDARS,
  SAFE_I18N_KEY_RE,
  TYPOGRAPHY_LETTER_SPACING_MODES,
  TYPOGRAPHY_PRESET_KEYS,
  VALID_LOCALE_CALENDARS,
  assertSafeLocale,
  isPlainObject,
} from '../schema-rules.mjs';
import { validateCustomOgFontPath } from '../validate.mjs';

const VALID_TYPOGRAPHY_PRESETS = new Set(TYPOGRAPHY_PRESET_KEYS);
const VALID_LETTER_SPACINGS = new Set(TYPOGRAPHY_LETTER_SPACING_MODES);

export function sanitizeLocaleTypography(rawTypo, locale, dir = 'ltr', rootDir = process.cwd()) {
  if (!isPlainObject(rawTypo)) {
    throw new Error('Locale typography must be an object.');
  }
  const fallback = resolveDefaultLocaleTypography(locale, dir);
  const bodyPreset = String(rawTypo.bodyPreset ?? fallback.bodyPreset).trim();
  if (!VALID_TYPOGRAPHY_PRESETS.has(bodyPreset)) {
    throw new Error(
      `Invalid typography.bodyPreset "${bodyPreset}". Expected one of: ${TYPOGRAPHY_PRESET_KEYS.join(', ')}.`
    );
  }
  const next = { bodyPreset };

  if (rawTypo.displayPreset !== undefined && String(rawTypo.displayPreset).trim() !== '') {
    const displayPreset = String(rawTypo.displayPreset).trim();
    if (!VALID_TYPOGRAPHY_PRESETS.has(displayPreset)) {
      throw new Error(
        `Invalid typography.displayPreset "${displayPreset}". Expected one of: ${TYPOGRAPHY_PRESET_KEYS.join(', ')}.`
      );
    }
    if (displayPreset !== bodyPreset) {
      next.displayPreset = displayPreset;
    }
  }

  if (rawTypo.weights !== undefined) {
    if (!Array.isArray(rawTypo.weights) || rawTypo.weights.length === 0) {
      throw new Error('typography.weights must be a non-empty array of integers (100..900).');
    }
    const cleanWeights = rawTypo.weights.map((w) => Number(w));
    if (cleanWeights.some((w) => !Number.isInteger(w) || w < 100 || w > 900)) {
      throw new Error('typography.weights must contain integers between 100 and 900.');
    }
    next.weights = [...new Set(cleanWeights)];
  }

  if (rawTypo.italic !== undefined) {
    if (typeof rawTypo.italic !== 'boolean') {
      throw new Error('typography.italic must be a boolean.');
    }
    next.italic = rawTypo.italic;
  }

  if (rawTypo.opsz !== undefined) {
    if (typeof rawTypo.opsz !== 'boolean') {
      throw new Error('typography.opsz must be a boolean.');
    }
    next.opsz = rawTypo.opsz;
  }

  if (rawTypo.lineHeight !== undefined && rawTypo.lineHeight !== '' && rawTypo.lineHeight !== null) {
    const lh = Number(rawTypo.lineHeight);
    if (!Number.isFinite(lh) || lh < 0.9 || lh > 3) {
      throw new Error('typography.lineHeight must be a number between 0.9 and 3.0.');
    }
    next.lineHeight = lh;
  }

  if (rawTypo.letterSpacing !== undefined && String(rawTypo.letterSpacing).trim() !== '') {
    const ls = String(rawTypo.letterSpacing).trim();
    if (!VALID_LETTER_SPACINGS.has(ls)) {
      throw new Error(
        `Invalid typography.letterSpacing "${ls}". Expected one of: ${TYPOGRAPHY_LETTER_SPACING_MODES.join(', ')}.`
      );
    }
    next.letterSpacing = ls;
  }

  if (rawTypo.ogFontPath !== undefined) {
    const rawOg = String(rawTypo.ogFontPath ?? '').trim();
    if (rawOg) {
      const check = validateCustomOgFontPath(rawOg, rootDir);
      if (!check.ok && check.reason === 'missing') {
        throw new Error(`typography.ogFontPath ("${check.cleanFont}") does not exist inside the workspace.`);
      } else if (!check.ok && check.reason === 'format') {
        throw new Error(`typography.ogFontPath ("${check.cleanFont}") must use .ttf, .otf, or .woff2.`);
      }
      next.ogFontPath = check.cleanFont;
    }
  }

  return next;
}

export function listArchivedLocales(rootDir) {
  const archiveDir = path.join(rootDir, '.locale-archive');
  if (!fs.existsSync(archiveDir)) return [];
  return fs
    .readdirSync(archiveDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

export function saveMessagesUpdates(rootDir, payload) {
  if (!isPlainObject(payload)) throw new Error('Messages payload must be an object.');
  const localeConfig = readLocaleConfig(rootDir);
  const activeSet = new Set(localeConfig.locales);
  const updatedLocales = [];

  if (isPlainObject(payload.updatesByLocale)) {
    for (const [locRaw, updates] of Object.entries(payload.updatesByLocale)) {
      const loc = assertSafeLocale(locRaw);
      if (!activeSet.has(loc)) {
        throw new Error(`Locale "${loc}" is not registered in client/locales.json.`);
      }
      if (!isPlainObject(updates)) continue;

      const currentClient = stripSchema(readClientMessages(loc, rootDir));
      const coreDict = stripSchema(readCoreMessages(loc, rootDir));
      let changed = false;

      for (const [key, value] of Object.entries(updates)) {
        if (!SAFE_I18N_KEY_RE.test(key)) {
          throw new Error(`Invalid dictionary key "${key}".`);
        }
        if (value === null) {
          if (key in currentClient) {
            delete currentClient[key];
            changed = true;
          }
        } else if (typeof value === 'string' || Array.isArray(value)) {
          if (key in coreDict && JSON.stringify(coreDict[key]) === JSON.stringify(value)) {
            if (key in currentClient) {
              delete currentClient[key];
              changed = true;
            }
          } else {
            currentClient[key] = value;
            changed = true;
          }
        }
      }

      if (changed) {
        writeClientMessages(loc, currentClient, rootDir);
        updatedLocales.push(loc);
      }
    }
  }

  if (Array.isArray(payload.deleteKeys) && payload.deleteKeys.length > 0) {
    for (const loc of localeConfig.locales) {
      const coreDict = stripSchema(readCoreMessages(loc, rootDir));
      const currentClient = stripSchema(readClientMessages(loc, rootDir));
      let changed = false;
      for (const key of payload.deleteKeys) {
        if (!SAFE_I18N_KEY_RE.test(key)) {
          throw new Error(`Invalid dictionary key "${key}".`);
        }
        if (key in coreDict) {
          throw new Error(`Key "${key}" is a core message key and cannot be deleted (only overridden).`);
        }
        if (key in currentClient) {
          delete currentClient[key];
          changed = true;
        }
      }
      if (changed) {
        writeClientMessages(loc, currentClient, rootDir);
        if (!updatedLocales.includes(loc)) updatedLocales.push(loc);
      }
    }
  }

  compileMessages(rootDir);
  return { ok: true, updatedLocales, compiled: true };
}

export function saveLocaleMeta(rootDir, payload) {
  if (!isPlainObject(payload)) throw new Error('Locale metadata payload must be an object.');
  const locale = assertSafeLocale(payload.locale);
  const localeConfig = readLocaleConfig(rootDir);
  if (!localeConfig.locales.includes(locale)) {
    throw new Error(`Locale "${locale}" is not registered in client/locales.json.`);
  }

  const currentMeta = { ...(localeConfig.metadata?.[locale] ?? {}) };
  if (payload.name !== undefined) {
    const name = String(payload.name).trim();
    if (!name) throw new Error('Locale display name cannot be empty.');
    currentMeta.name = name;
  }
  if (payload.dir !== undefined) {
    if (!['ltr', 'rtl'].includes(payload.dir)) {
      throw new Error('Locale dir must be "ltr" or "rtl".');
    }
    currentMeta.dir = payload.dir;
  }
  if (payload.htmlLang !== undefined) {
    const hl = assertSafeLocale(payload.htmlLang);
    currentMeta.htmlLang = hl;
  }
  if (payload.typography !== undefined) {
    const effectiveDir = currentMeta.dir === 'rtl' ? 'rtl' : 'ltr';
    currentMeta.typography = sanitizeLocaleTypography(payload.typography, locale, effectiveDir, rootDir);
    delete currentMeta.fontFamily;
  }
  if (payload.calendar !== undefined) {
    const cal = String(payload.calendar).trim().toLowerCase();
    if (!cal) {
      delete currentMeta.calendar;
    } else if (!VALID_LOCALE_CALENDARS.has(cal)) {
      throw new Error(`Locale calendar must be one of: ${LOCALE_CALENDARS.join(', ')}.`);
    } else {
      currentMeta.calendar = cal;
    }
  }

  localeConfig.metadata = {
    ...localeConfig.metadata,
    [locale]: currentMeta,
  };
  writeLocaleConfig(localeConfig, rootDir);
  compileMessages(rootDir);
  return { ok: true, locale, meta: currentMeta };
}

export function saveLocaleOrder(rootDir, payload) {
  if (!isPlainObject(payload)) throw new Error('Locale order payload must be an object.');
  if (!Array.isArray(payload.locales) || payload.locales.length === 0) {
    throw new Error('locales must be a non-empty array.');
  }
  const localeConfig = readLocaleConfig(rootDir);
  const currentSet = new Set(localeConfig.locales);
  const nextLocales = [];
  const seen = new Set();

  for (const raw of payload.locales) {
    const loc = assertSafeLocale(raw);
    if (!currentSet.has(loc)) {
      throw new Error(`Locale "${loc}" is not registered in client/locales.json.`);
    }
    if (seen.has(loc)) {
      throw new Error(`Duplicate locale "${loc}" in locale order.`);
    }
    seen.add(loc);
    nextLocales.push(loc);
  }

  if (nextLocales.length !== localeConfig.locales.length) {
    throw new Error('Locale order must include every active locale from client/locales.json.');
  }

  localeConfig.locales = nextLocales;
  writeLocaleConfig(localeConfig, rootDir);
  compileMessages(rootDir);
  return {
    ok: true,
    locales: nextLocales,
    defaultLocale: localeConfig.defaultLocale,
    compiled: true,
  };
}

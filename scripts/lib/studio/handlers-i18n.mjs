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
import {
  LOCALE_CALENDARS,
  SAFE_I18N_KEY_RE,
  VALID_LOCALE_CALENDARS,
  assertSafeLocale,
  isPlainObject,
} from '../schema-rules.mjs';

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
  if (payload.fontFamily !== undefined) {
    const ff = String(payload.fontFamily).trim();
    if (!ff || /[;{}]/.test(ff)) {
      throw new Error('Invalid fontFamily value.');
    }
    currentMeta.fontFamily = ff;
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

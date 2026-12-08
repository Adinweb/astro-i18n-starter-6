/**
 * Studio content-type management, page section editing, and localized entry CRUD handlers.
 */
import fs from 'node:fs';
import path from 'node:path';
import { syncCollections } from '../../content-sync.mjs';
import {
  buildBlocksCatalog,
  extractClientBlockSchemas,
  extractSectionArraySchemas,
  HERO_PRIORITY_PROPS,
} from '../blocks-catalog.mjs';
import { inspectClientBlockRegistrations } from '../client-templates.mjs';
import {
  deepMergeConfig,
  readClientConfig,
  readCoreAndClientConfig,
  readCoreConfig,
  readMergedConfig,
  writeClientConfig,
} from '../config.mjs';
import {
  CORE_TYPES,
  countTodos,
  countWords,
  getKnownTypes,
  readClientCollectionKeys,
  readContentTypes,
} from '../content-types.mjs';
import { parseFrontmatter, stringifyFrontmatter } from '../frontmatter.mjs';
import { syncDictionaryKeys } from '../i18n-sync.mjs';
import { readLocaleConfig } from '../locales.mjs';
import { parseMdxSections, serializeSectionsToMdx } from '../mdx-sections.mjs';
import {
  TAXONOMY_KEY_RE,
  VALID_BACKDROP_VARIANTS,
  VALID_CONTAINER_VALUES,
  VALID_HERO_BACKGROUNDS,
  VALID_HERO_OVERLAYS,
  VALID_HERO_SURFACES,
  VALID_HERO_VALUES,
  assertSafeGroupKey,
  assertSafeKey,
  assertSafeLocale,
  assertValidHttpUrl,
  isPlainObject,
  isValidPageSlug,
  isValidSlug,
} from '../schema-rules.mjs';
import { assertConfinedPath } from './http.mjs';
import {
  SECTION_BLOCKS_META,
  validateAndNormalizeContentType,
} from './validators.mjs';

export function readClientTemplateKeys(rootDir, exportName = 'CLIENT_PAGE_TEMPLATES') {
  const tplPath = path.join(rootDir, 'client', 'templates', 'index.ts');
  if (!fs.existsSync(tplPath)) return [];
  const raw = fs.readFileSync(tplPath, 'utf-8');
  const escaped = exportName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = raw.match(new RegExp(`${escaped}[^=]*=\\s*\\{([\\s\\S]*?)\\}`));
  if (!match) return [];
  const keys = [];
  for (const line of match[1].split(',')) {
    const m = line.trim().match(/^['"]?([a-zA-Z0-9_:-]+)['"]?\s*(?::|$)/);
    if (m && m[1]) keys.push(m[1]);
  }
  return keys;
}

export function listContentGroups(rootDir, collectionKey, locales) {
  const colDir = path.join(rootDir, 'src', 'content', collectionKey);
  if (!fs.existsSync(colDir)) return [];

  const clientBlockKeys =
    collectionKey === 'pages' ? inspectClientBlockRegistrations(rootDir).blockKeys : undefined;

  const groups = [];
  for (const entry of fs.readdirSync(colDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const group = entry.name;
    const groupDir = path.join(colDir, group);
    const localeInfo = {};

    for (const loc of locales) {
      const mdxPath = path.join(groupDir, `${loc}.mdx`);
      const mdPath = path.join(groupDir, `${loc}.md`);
      const target = fs.existsSync(mdxPath) ? mdxPath : fs.existsSync(mdPath) ? mdPath : null;
      if (!target) continue;
      const raw = fs.readFileSync(target, 'utf-8');
      const { data, body } = parseFrontmatter(raw);
      const yamlSections = Array.isArray(data.sections) ? data.sections : [];
      const parsedBody =
        collectionKey === 'pages' ? parseMdxSections(body, clientBlockKeys) : null;
      const mdxSections = parsedBody
        ? parsedBody.sections.map((s) => ({
            block: s.block,
            props: s.props && typeof s.props === 'object' ? s.props : {},
          }))
        : [];
      const hasYamlSections = yamlSections.length > 0;
      const hasBodySections = mdxSections.length > 0;
      const hasCustomBody = Boolean(parsedBody?.hasCustomContent);
      const hasDynamicExpr = Boolean(parsedBody?.hasDynamicExpr);
      let sectionsMode = 'yaml';
      if (hasYamlSections && (hasBodySections || hasCustomBody)) {
        sectionsMode = 'hybrid';
      } else if (!hasYamlSections && parsedBody?.isPureSections) {
        sectionsMode = 'mdx';
      } else if (!hasYamlSections && (hasBodySections || hasCustomBody)) {
        sectionsMode = hasBodySections ? 'hybrid' : 'custom';
      }
      const effectiveSections = hasYamlSections
        ? yamlSections
        : hasBodySections
          ? mdxSections
          : [];

      localeInfo[loc] = {
        file: path.relative(rootDir, target),
        title: typeof data.title === 'string' ? data.title : '',
        slug: typeof data.slug === 'string' ? data.slug : '',
        description: typeof data.description === 'string' ? data.description : '',
        draft: Boolean(data.draft),
        noindex: Boolean(data.noindex),
        hero: data.hero ?? 'none',
        heroBackground: typeof data.heroBackground === 'string' ? data.heroBackground : '',
        heroBackdrop: typeof data.heroBackdrop === 'string' ? data.heroBackdrop : '',
        heroSurface: typeof data.heroSurface === 'string' ? data.heroSurface : '',
        heroOverlay: typeof data.heroOverlay === 'string' ? data.heroOverlay : '',
        container: data.container ?? 'canvas',
        flushTop: Boolean(data.flushTop),
        template: typeof data.template === 'string' ? data.template : undefined,
        sections: effectiveSections,
        ...(collectionKey === 'pages'
          ? {
              sectionsMode,
              hasCustomBody,
              hasDynamicExpr,
            }
          : {}),
        words: countWords(body),
        todos: countTodos(raw),
      };
    }

    groups.push({ group, locales: localeInfo });
  }

  return groups.sort((a, b) => a.group.localeCompare(b.group));
}

export function buildSectionSchemaCatalog(rootDir) {
  const rawCatalog = buildBlocksCatalog(rootDir);
  const arraySchemas = extractSectionArraySchemas(rootDir);
  const clientSchemas = extractClientBlockSchemas(rootDir);
  const byName = new Map();
  for (const entry of [...rawCatalog.heroes, ...rawCatalog.sections]) {
    byName.set(entry.name, entry.props);
  }

  const normalizeBlockProps = (rawProps, isHero) => {
    const filtered = (rawProps ?? []).filter(
      (p) => !['locale', 'headingTag', 'class'].includes(p.name)
    );
    const sorted = isHero
      ? [...filtered].sort((a, b) => {
          const ai = HERO_PRIORITY_PROPS.indexOf(a.name);
          const bi = HERO_PRIORITY_PROPS.indexOf(b.name);
          if (ai !== -1 && bi !== -1) return ai - bi;
          if (ai !== -1) return -1;
          if (bi !== -1) return 1;
          return 0;
        })
      : filtered;
    return sorted.map((p) => ({
      name: p.name,
      optional: p.optional,
      type: p.type,
      defaultValue: p.defaultValue,
    }));
  };

  const builtin = SECTION_BLOCKS_META.map((meta) => {
    const clientOverride = clientSchemas[meta.name];
    const hasCustomProps = Boolean(clientOverride?.props?.length);
    const rawProps = hasCustomProps ? clientOverride.props : (byName.get(meta.name) ?? []);
    const blockArraySchemas =
      hasCustomProps && Object.keys(clientOverride.arraySchemas || {}).length > 0
        ? clientOverride.arraySchemas
        : arraySchemas[meta.name] || {};
    return {
      name: meta.name,
      category: meta.category,
      props: normalizeBlockProps(rawProps, meta.category === 'hero'),
      arraySchemas: blockArraySchemas,
      ...(clientOverride ? { clientOverride: true } : {}),
    };
  });

  const knownNames = new Set(builtin.map((b) => b.name));
  const clientBlocks = inspectClientBlockRegistrations(rootDir);
  for (const name of clientBlocks.blockKeys) {
    if (knownNames.has(name)) continue;
    const isHero = clientBlocks.heroKeys.has(name);
    const extracted = clientSchemas[name];
    builtin.push({
      name,
      category: isHero ? 'hero' : 'section',
      props: normalizeBlockProps(extracted?.props ?? [], isHero),
      arraySchemas: extracted?.arraySchemas ?? {},
      clientCustom: true,
    });
  }
  return builtin;
}

export function enrichContentTypes(mergedConfig, rootDir) {
  const baseList = readContentTypes(mergedConfig, rootDir);
  const typesMap = mergedConfig.content?.types ?? {};
  const clientCodeKeys = new Set(readClientCollectionKeys(rootDir));

  return baseList.map((item) => {
    const raw = typesMap[item.key] ?? {};
    const source = CORE_TYPES.includes(item.key)
      ? 'core'
      : clientCodeKeys.has(item.key)
        ? 'client-code'
        : 'schema';
    return {
      ...item,
      source,
      icon: raw.icon,
      perPage: raw.perPage,
      sortBy: raw.sortBy,
      sortOrder: raw.sortOrder,
      card: raw.card,
      search: raw.search,
      hero: raw.hero,
    };
  });
}

export function savePageSections(rootDir, payload) {
  const group = assertSafeGroupKey(payload.group, 'page group');
  const locale = assertSafeLocale(payload.locale);
  const pagesRoot = path.join(rootDir, 'src', 'content', 'pages');
  const groupDir = assertConfinedPath(pagesRoot, path.join(pagesRoot, group));
  const mdxPath = assertConfinedPath(groupDir, path.join(groupDir, `${locale}.mdx`));
  const mdPath = assertConfinedPath(groupDir, path.join(groupDir, `${locale}.md`));
  const filePath = fs.existsSync(mdxPath) ? mdxPath : fs.existsSync(mdPath) ? mdPath : null;
  if (!filePath) {
    throw new Error(`Page "${group}" does not have a "${locale}" entry.`);
  }

  const raw = fs.readFileSync(filePath, 'utf-8');
  const { data, body } = parseFrontmatter(raw);
  const nextData = { ...data };

  if (payload.hero !== undefined) {
    if (!VALID_HERO_VALUES.has(payload.hero)) throw new Error('Invalid hero mode.');
    nextData.hero = payload.hero;
  }
  const heroAppearanceChecks = [
    ['heroBackground', VALID_HERO_BACKGROUNDS],
    ['heroBackdrop', VALID_BACKDROP_VARIANTS],
    ['heroSurface', VALID_HERO_SURFACES],
    ['heroOverlay', VALID_HERO_OVERLAYS],
  ];
  for (const [key, validSet] of heroAppearanceChecks) {
    if (payload[key] !== undefined) {
      if (payload[key] === '' || payload[key] === null) {
        delete nextData[key];
      } else {
        if (!validSet.has(payload[key])) throw new Error(`Invalid ${key} "${String(payload[key])}".`);
        nextData[key] = payload[key];
      }
    }
  }
  if (payload.container !== undefined) {
    if (!VALID_CONTAINER_VALUES.has(payload.container)) throw new Error('Invalid container mode.');
    nextData.container = payload.container;
  }
  if (payload.flushTop !== undefined) {
    nextData.flushTop = Boolean(payload.flushTop);
  }
  const clientBlocks = inspectClientBlockRegistrations(rootDir);
  const parsedBody = parseMdxSections(body, clientBlocks.blockKeys);
  const validSet = new Set([
    ...SECTION_BLOCKS_META.map((b) => b.name),
    ...clientBlocks.blockKeys,
  ]);
  const hasExistingYaml = Array.isArray(data.sections);
  const explicitMode =
    payload.storageMode === 'mdx' || payload.storageMode === 'yaml'
      ? payload.storageMode
      : undefined;
  const requestedMode =
    explicitMode ?? (!hasExistingYaml && parsedBody.isPureSections ? 'mdx' : 'yaml');

  let normalizedSections = null;
  if (payload.sections !== undefined) {
    if (!Array.isArray(payload.sections)) {
      throw new Error('sections must be an array.');
    }
    for (const sec of payload.sections) {
      if (!sec || typeof sec !== 'object' || !validSet.has(sec.block)) {
        throw new Error(`Invalid section block "${sec?.block ?? ''}".`);
      }
      if (sec.props !== undefined && !isPlainObject(sec.props)) {
        throw new Error(`Section "${sec.block}" props must be a plain JSON object.`);
      }
    }
    normalizedSections = payload.sections.map((s) => ({
      block: s.block,
      props: isPlainObject(s.props) ? s.props : {},
    }));
  } else if (explicitMode === 'mdx') {
    normalizedSections = (hasExistingYaml ? data.sections : parsedBody.sections).map((s) => ({
      block: s.block,
      props: isPlainObject(s.props) ? s.props : {},
    }));
  } else if (explicitMode === 'yaml' && !hasExistingYaml && parsedBody.isPureSections) {
    normalizedSections = parsedBody.sections.map((s) => ({
      block: s.block,
      props: isPlainObject(s.props) ? s.props : {},
    }));
  }

  let nextBody = body;
  let savedStorageMode =
    !hasExistingYaml && parsedBody.isPureSections ? 'mdx' : 'yaml';

  if (requestedMode === 'mdx' && (explicitMode === 'mdx' || normalizedSections !== null)) {
    if (!filePath.endsWith('.mdx')) {
      throw new Error('Clean MDX section storage requires an .mdx page file.');
    }
    if (
      (parsedBody.hasCustomContent || parsedBody.hasDynamicExpr) &&
      payload.forceOverwriteBody !== true
    ) {
      throw new Error(
        'Page body contains custom prose or dynamic expressions. Cannot overwrite MDX body without forceOverwriteBody.'
      );
    }
    delete nextData.sections;
    nextBody =
      normalizedSections && normalizedSections.length > 0
        ? serializeSectionsToMdx(normalizedSections, { omitLocale: true })
        : '\n';
    savedStorageMode = 'mdx';
  } else if (requestedMode === 'yaml') {
    if (normalizedSections !== null) {
      if (normalizedSections.length === 0) {
        delete nextData.sections;
      } else {
        nextData.sections = normalizedSections;
      }
    }
    if (parsedBody.isPureSections && body.trim() !== '') {
      nextBody = '\n';
    }
    savedStorageMode = 'yaml';
  }

  fs.writeFileSync(filePath, stringifyFrontmatter(nextData, nextBody), 'utf-8');
  return { file: path.relative(rootDir, filePath), data: nextData, storageMode: savedStorageMode };
}

export function saveContentType(rootDir, payload) {
  const current = readCoreAndClientConfig(rootDir);
  const { key, config: ctConfig } = validateAndNormalizeContentType(payload, current, rootDir);

  current.content = current.content ?? {};
  current.content.types = current.content.types ?? {};
  current.content.types[key] = ctConfig;

  const sparse = writeClientConfig(current, { rootDir, sparse: true });
  const syncResult = syncCollections(rootDir, { check: false });
  const i18nResult = syncDictionaryKeys(rootDir, { dryRun: false, compile: true });

  return {
    ok: true,
    key,
    typeConfig: ctConfig,
    clientOverrides: sparse,
    syncResult,
    i18nSync: i18nResult,
  };
}

export function deleteContentType(rootDir, payload) {
  const key = assertSafeKey(payload.key, 'content type key');
  if (CORE_TYPES.includes(key)) {
    throw new Error(`Core content type "${key}" cannot be deleted; disable it instead.`);
  }
  const clientCodeKeys = new Set(readClientCollectionKeys(rootDir));
  if (clientCodeKeys.has(key)) {
    throw new Error(
      `Content type "${key}" is exported from client/content.ts; remove it there or disable it instead.`
    );
  }

  const clientCfg = readClientConfig(rootDir);
  if (isPlainObject(clientCfg.content?.types) && key in clientCfg.content.types) {
    delete clientCfg.content.types[key];
    if (Object.keys(clientCfg.content.types).length === 0) {
      delete clientCfg.content.types;
    }
    if (clientCfg.content && Object.keys(clientCfg.content).length === 0) {
      delete clientCfg.content;
    }
  }
  const coreCfg = readCoreConfig(rootDir);
  const nextMerged = deepMergeConfig(coreCfg, clientCfg);
  const sparse = writeClientConfig(nextMerged, { rootDir, sparse: true });

  if (payload.deleteFiles === true) {
    const contentRoot = path.join(rootDir, 'src', 'content');
    const colDir = assertConfinedPath(contentRoot, path.join(contentRoot, key));
    if (fs.existsSync(colDir)) {
      fs.rmSync(colDir, { recursive: true, force: true });
    }
    const assetsContentRoot = path.join(rootDir, 'src', 'assets', 'content');
    const assetColDir = assertConfinedPath(assetsContentRoot, path.join(assetsContentRoot, key));
    if (fs.existsSync(assetColDir)) {
      fs.rmSync(assetColDir, { recursive: true, force: true });
    }
  }

  const syncResult = syncCollections(rootDir, { check: false });
  return { ok: true, key, clientOverrides: sparse, syncResult };
}

export function readContentEntry(rootDir, collectionRaw, groupRaw, localeRaw) {
  const collection = assertSafeKey(collectionRaw, 'collection');
  const known = new Set(getKnownTypes(rootDir));
  if (!known.has(collection)) {
    throw new Error(`Unknown collection "${collection}".`);
  }
  const group = assertSafeGroupKey(groupRaw, 'entry group');
  const locale = assertSafeLocale(localeRaw);

  const contentRoot = path.join(rootDir, 'src', 'content');
  const colDir = assertConfinedPath(contentRoot, path.join(contentRoot, collection));
  const groupDir = assertConfinedPath(colDir, path.join(colDir, group));
  const mdxPath = assertConfinedPath(groupDir, path.join(groupDir, `${locale}.mdx`));
  const mdPath = assertConfinedPath(groupDir, path.join(groupDir, `${locale}.md`));
  const existingPath = fs.existsSync(mdxPath) ? mdxPath : fs.existsSync(mdPath) ? mdPath : null;

  const mergedCfg = readMergedConfig(rootDir);
  const typeFields = mergedCfg.content?.types?.[collection]?.fields ?? [];
  const coerceEntryBySchema = (fmObj) => {
    for (const field of typeFields) {
      if (field.type === 'number' && typeof fmObj[field.name] === 'string' && fmObj[field.name].trim() !== '') {
        const n = Number(fmObj[field.name]);
        if (Number.isFinite(n)) fmObj[field.name] = n;
      }
    }
    if (collection === 'projects' && typeof fmObj.year === 'string' && fmObj.year.trim() !== '') {
      const y = Number(fmObj.year);
      if (Number.isFinite(y)) fmObj.year = y;
    }
    return fmObj;
  };

  if (existingPath) {
    const raw = fs.readFileSync(existingPath, 'utf-8');
    const { data, body } = parseFrontmatter(raw);
    return {
      ok: true,
      exists: true,
      collection,
      group,
      locale,
      file: path.relative(rootDir, existingPath),
      frontmatter: coerceEntryBySchema(data),
      body: body.replace(/^\n+/, ''),
    };
  }

  const { defaultLocale } = readLocaleConfig(rootDir);
  let sourceData = {};
  if (fs.existsSync(groupDir)) {
    const candidates = [
      path.join(groupDir, `${defaultLocale}.mdx`),
      path.join(groupDir, `${defaultLocale}.md`),
      ...fs
        .readdirSync(groupDir)
        .filter((f) => /\.(mdx|md)$/.test(f))
        .map((f) => path.join(groupDir, f)),
    ];
    const sourceFile = candidates.find((c) => fs.existsSync(c));
    if (sourceFile) {
      sourceData = coerceEntryBySchema(parseFrontmatter(fs.readFileSync(sourceFile, 'utf-8')).data);
    }
  }

  const customSuggested = {};
  for (const field of typeFields) {
    if (sourceData[field.name] !== undefined) {
      customSuggested[field.name] = sourceData[field.name];
    } else if (field.default !== undefined) {
      customSuggested[field.name] = field.default;
    }
  }

  const suggestedFrontmatter = {
    title: sourceData.title ? `[TODO: ${locale}] ${sourceData.title}` : group,
    slug: collection === 'pages' && group === 'home' ? '' : `${group}-${locale}`,
    description: sourceData.description ? `[TODO: ${locale}] ${sourceData.description}` : '',
    draft: true,
    ...(sourceData.image ? { image: sourceData.image } : {}),
    ...(collection !== 'pages' && sourceData.hero !== undefined ? { hero: sourceData.hero } : {}),
    ...(sourceData.heroBackground ? { heroBackground: sourceData.heroBackground } : {}),
    ...(sourceData.heroBackdrop ? { heroBackdrop: sourceData.heroBackdrop } : {}),
    ...(sourceData.heroSurface ? { heroSurface: sourceData.heroSurface } : {}),
    ...(sourceData.heroOverlay ? { heroOverlay: sourceData.heroOverlay } : {}),
    ...(collection === 'pages'
      ? {
          hero: sourceData.hero ?? 'none',
          container: sourceData.container ?? 'canvas',
          flushTop: Boolean(sourceData.flushTop),
          ...(sourceData.template ? { template: sourceData.template } : {}),
          ...(Array.isArray(sourceData.sections) && sourceData.sections.length > 0
            ? { sections: structuredClone(sourceData.sections) }
            : {}),
        }
      : {}),
    ...(collection === 'blog'
      ? {
          publishedAt: sourceData.publishedAt || new Date().toISOString().slice(0, 10),
          ...(sourceData.author ? { author: sourceData.author } : {}),
          ...(Array.isArray(sourceData.categories) ? { categories: sourceData.categories } : {}),
          ...(Array.isArray(sourceData.tags) ? { tags: sourceData.tags } : {}),
        }
      : {}),
    ...(collection === 'projects'
      ? {
          ...(sourceData.client ? { client: sourceData.client } : {}),
          ...(sourceData.year !== undefined ? { year: sourceData.year } : {}),
          ...(sourceData.link ? { link: sourceData.link } : {}),
          ...(Array.isArray(sourceData.stack) ? { stack: sourceData.stack } : {}),
          ...(Array.isArray(sourceData.categories) ? { categories: sourceData.categories } : {}),
          ...(Array.isArray(sourceData.tags) ? { tags: sourceData.tags } : {}),
        }
      : {}),
    ...customSuggested,
  };

  return {
    ok: true,
    exists: false,
    collection,
    group,
    locale,
    file: path.relative(rootDir, mdxPath),
    frontmatter: suggestedFrontmatter,
    body: '',
  };
}

export function saveContentEntry(rootDir, payload) {
  if (!isPlainObject(payload)) throw new Error('Entry payload must be an object.');
  const collection = assertSafeKey(payload.collection, 'collection');
  const known = new Set(getKnownTypes(rootDir));
  if (!known.has(collection)) {
    throw new Error(`Unknown collection "${collection}".`);
  }
  const group = assertSafeGroupKey(payload.group, 'entry group');
  const locale = assertSafeLocale(payload.locale);
  if (!isPlainObject(payload.frontmatter)) {
    throw new Error('frontmatter must be an object.');
  }

  const fm = { ...payload.frontmatter };
  const title = String(fm.title ?? '').trim();
  if (!title) throw new Error('frontmatter.title is required.');
  fm.title = title;

  const slug = fm.slug !== undefined ? String(fm.slug).trim() : '';
  if (collection !== 'pages') {
    if (!slug) throw new Error('Non-page entries require a non-empty frontmatter.slug.');
    if (slug === 'page') throw new Error('Slug "page" is reserved for pagination.');
    if (!isValidSlug(slug)) {
      throw new Error(`Invalid slug "${slug}": use letters, digits, and single hyphens or zero-width joiners only.`);
    }
  } else {
    if (!isValidPageSlug(slug)) {
      throw new Error(`Invalid page slug "${slug}": omit leading/trailing "/" and avoid empty segments.`);
    }
  }
  fm.slug = slug;

  if (fm.hero !== undefined && fm.hero !== '' && !VALID_HERO_VALUES.has(fm.hero)) {
    throw new Error(`Invalid hero "${String(fm.hero)}".`);
  }
  if (fm.heroBackground !== undefined && fm.heroBackground !== '' && !VALID_HERO_BACKGROUNDS.has(fm.heroBackground)) {
    throw new Error(`Invalid heroBackground "${String(fm.heroBackground)}".`);
  }
  if (fm.heroBackdrop !== undefined && fm.heroBackdrop !== '' && !VALID_BACKDROP_VARIANTS.has(fm.heroBackdrop)) {
    throw new Error(`Invalid heroBackdrop "${String(fm.heroBackdrop)}".`);
  }
  if (fm.heroSurface !== undefined && fm.heroSurface !== '' && !VALID_HERO_SURFACES.has(fm.heroSurface)) {
    throw new Error(`Invalid heroSurface "${String(fm.heroSurface)}".`);
  }
  if (fm.heroOverlay !== undefined && fm.heroOverlay !== '' && !VALID_HERO_OVERLAYS.has(fm.heroOverlay)) {
    throw new Error(`Invalid heroOverlay "${String(fm.heroOverlay)}".`);
  }

  if (collection === 'pages') {
    if (fm.container !== undefined && !VALID_CONTAINER_VALUES.has(fm.container)) {
      throw new Error(`Invalid page container "${String(fm.container)}".`);
    }
    if (fm.sections !== undefined) {
      if (!Array.isArray(fm.sections)) throw new Error('sections must be an array.');
      const clientBlocks = inspectClientBlockRegistrations(rootDir);
      const validSet = new Set([
        ...SECTION_BLOCKS_META.map((b) => b.name),
        ...clientBlocks.blockKeys,
      ]);
      for (const sec of fm.sections) {
        if (!isPlainObject(sec) || !validSet.has(sec.block)) {
          throw new Error(`Invalid section block "${sec?.block ?? ''}".`);
        }
        if (sec.props !== undefined && !isPlainObject(sec.props)) {
          throw new Error(`Section "${sec.block}" props must be a JSON object.`);
        }
      }
      if (fm.sections.length === 0) delete fm.sections;
    }
  }

  if (collection === 'blog') {
    if (!fm.publishedAt || !Number.isFinite(Date.parse(String(fm.publishedAt)))) {
      throw new Error('Blog entries require a valid frontmatter.publishedAt date (YYYY-MM-DD).');
    }
  }
  if (fm.publishedAt && !Number.isFinite(Date.parse(String(fm.publishedAt)))) {
    throw new Error(`Invalid publishedAt date "${fm.publishedAt}".`);
  }
  if (fm.updatedAt && !Number.isFinite(Date.parse(String(fm.updatedAt)))) {
    throw new Error(`Invalid updatedAt date "${fm.updatedAt}".`);
  }

  for (const taxKey of ['categories', 'tags']) {
    if (Array.isArray(fm[taxKey])) {
      for (const tagVal of fm[taxKey]) {
        if (!TAXONOMY_KEY_RE.test(String(tagVal))) {
          throw new Error(
            `Invalid ${taxKey} key "${tagVal}": use lowercase ASCII letters, digits, and single hyphens.`
          );
        }
      }
    }
  }

  if (collection === 'projects') {
    if (fm.year !== undefined && fm.year !== '') {
      const y = Number(fm.year);
      if (!Number.isInteger(y) || y < 1990 || y > 2100) {
        throw new Error('projects.year must be an integer between 1990 and 2100.');
      }
      fm.year = y;
    }
    if (fm.link !== undefined && String(fm.link).trim() !== '') {
      assertValidHttpUrl(fm.link, 'projects.link');
    }
  }

  const mergedCfg = readMergedConfig(rootDir);
  const typeFields = mergedCfg.content?.types?.[collection]?.fields ?? [];
  const reservedFieldKeys = new Set([
    'title',
    'slug',
    'description',
    'image',
    'author',
    'publishedAt',
    'updatedAt',
    'categories',
    'tags',
    'draft',
    'noindex',
    'template',
    'hero',
    'heroBackground',
    'heroBackdrop',
    'heroSurface',
    'heroOverlay',
    ...(collection === 'projects' ? ['client', 'year', 'link', 'stack'] : []),
  ]);

  if (fm.noindex !== undefined) {
    if (typeof fm.noindex !== 'boolean') {
      fm.noindex = fm.noindex === 'true' || fm.noindex === true;
    }
    if (!fm.noindex) delete fm.noindex;
  }

  for (const field of typeFields) {
    if (!field?.name) continue;
    if (reservedFieldKeys.has(field.name)) {
      if (field.name === 'categories' || field.name === 'tags' || field.name === 'stack') {
        const val = fm[field.name];
        const hasNonEmptyDefault = Array.isArray(field.default) && field.default.length > 0;
        if (val !== undefined && !Array.isArray(val)) {
          throw new Error(`Field "${field.name}" must be an array.`);
        }
        if (field.required) {
          if (Array.isArray(val) && val.length === 0) {
            throw new Error(`Required field "${field.name}" must contain at least one item.`);
          }
          if (val === undefined && !hasNonEmptyDefault) {
            throw new Error(`Required field "${field.name}" must contain at least one item.`);
          }
        }
        if (Array.isArray(val) && field.type === 'taxonomy[]') {
          for (const item of val) {
            if (!TAXONOMY_KEY_RE.test(String(item))) {
              throw new Error(
                `Field "${field.name}" item "${item}" must use lowercase ASCII letters, digits, and single hyphens.`
              );
            }
          }
        }
      } else if (field.required) {
        const rawReserved = fm[field.name];
        const hasDefault =
          field.default !== undefined &&
          field.default !== null &&
          !(typeof field.default === 'string' && field.default.trim() === '');
        const isReservedEmpty =
          rawReserved === undefined ||
          rawReserved === null ||
          (typeof rawReserved === 'string' && rawReserved.trim() === '');
        if (!hasDefault && isReservedEmpty) {
          throw new Error(`Required field "${field.name}" cannot be empty.`);
        }
      }
      if (field.name === 'year' && fm.year !== undefined && fm.year !== '') {
        const n = Number(fm.year);
        if (!Number.isFinite(n)) throw new Error('Field "year" must be a valid number.');
        if (typeof field.min === 'number' && n < field.min) {
          throw new Error(`Field "year" (${n}) must be >= ${field.min}.`);
        }
        if (typeof field.max === 'number' && n > field.max) {
          throw new Error(`Field "year" (${n}) must be <= ${field.max}.`);
        }
      }
      continue;
    }
    const rawVal = fm[field.name];
    const isArrayField = field.type === 'string[]' || field.type === 'taxonomy[]';
    const isEmpty =
      rawVal === undefined ||
      rawVal === null ||
      (typeof rawVal === 'string' && rawVal.trim() === '');

    if (field.required && field.default === undefined) {
      if (isEmpty) {
        throw new Error(`Required field "${field.name}" cannot be empty.`);
      }
      if (isArrayField && !Array.isArray(rawVal)) {
        throw new Error(`Field "${field.name}" must be an array.`);
      }
      if (isArrayField && Array.isArray(rawVal) && rawVal.length === 0) {
        throw new Error(`Required field "${field.name}" must contain at least one item.`);
      }
    }

    if (isEmpty) continue;

    if (field.type === 'number') {
      const n = Number(rawVal);
      if (!Number.isFinite(n)) throw new Error(`Field "${field.name}" must be a valid number.`);
      if (typeof field.min === 'number' && n < field.min) {
        throw new Error(`Field "${field.name}" (${n}) must be >= ${field.min}.`);
      }
      if (typeof field.max === 'number' && n > field.max) {
        throw new Error(`Field "${field.name}" (${n}) must be <= ${field.max}.`);
      }
      fm[field.name] = n;
    } else if (field.type === 'date') {
      if (!Number.isFinite(Date.parse(String(rawVal)))) {
        throw new Error(`Field "${field.name}" must be a valid date.`);
      }
    } else if (field.type === 'url') {
      assertValidHttpUrl(rawVal, `field "${field.name}"`);
    } else if (field.type === 'enum' && Array.isArray(field.options) && field.options.length > 0) {
      if (!field.options.includes(String(rawVal))) {
        throw new Error(`Field "${field.name}" value "${rawVal}" must be one of: ${field.options.join(', ')}.`);
      }
    } else if (field.type === 'taxonomy[]' && Array.isArray(rawVal)) {
      for (const item of rawVal) {
        if (!TAXONOMY_KEY_RE.test(String(item))) {
          throw new Error(
            `Field "${field.name}" item "${item}" must use lowercase ASCII letters, digits, and single hyphens.`
          );
        }
      }
    }
  }

  const fieldsWithNonEmptyDefaults = new Set(['stack']);
  for (const field of typeFields) {
    if (
      field?.name &&
      (field.type === 'string[]' || field.type === 'taxonomy[]') &&
      Array.isArray(field.default) &&
      field.default.length > 0
    ) {
      fieldsWithNonEmptyDefaults.add(field.name);
    }
  }

  for (const [k, v] of Object.entries(fm)) {
    if (k === 'slug' || k === 'title' || k === 'draft') continue;
    if (v === '' || v === undefined || v === null) delete fm[k];
    if (Array.isArray(v) && v.length === 0 && !fieldsWithNonEmptyDefaults.has(k)) delete fm[k];
  }

  const contentRoot = path.join(rootDir, 'src', 'content');
  const colDir = assertConfinedPath(contentRoot, path.join(contentRoot, collection));
  const groupDir = assertConfinedPath(colDir, path.join(colDir, group));
  fs.mkdirSync(groupDir, { recursive: true });

  const mdPath = assertConfinedPath(groupDir, path.join(groupDir, `${locale}.md`));
  const mdxPath = assertConfinedPath(groupDir, path.join(groupDir, `${locale}.mdx`));
  const targetPath = fs.existsSync(mdPath) && !fs.existsSync(mdxPath) ? mdPath : mdxPath;

  const bodyText = typeof payload.body === 'string' ? payload.body.trimEnd() : '';
  const formattedBody = bodyText ? `\n${bodyText.replace(/^\n+/, '')}\n` : '\n';

  fs.writeFileSync(targetPath, stringifyFrontmatter(fm, formattedBody), 'utf-8');
  return {
    ok: true,
    file: path.relative(rootDir, targetPath),
    frontmatter: fm,
  };
}

import { describe, it, expect } from 'vitest';
import {
  applyCollectionChipClick,
  buildCollectionFilterQuery,
  buildCollectionSearchHaystack,
  buildGenericCollectionFilterQuery,
  extractLockedFilterState,
  hasActiveCollectionFilters,
  hasActiveGenericCollectionFilters,
  matchesCollectionFilters,
  matchesGenericCollectionFilters,
  mergeInitialGenericFilters,
  normalizeLockedFilters,
  parseCollectionFilterPage,
  parseCollectionFilters,
  parseGenericCollectionFilters,
  stripLockedFilters,
  type GenericFilterState,
} from './collection-filters';
import type { GenericFilterFieldDef } from './schema-config';

describe('src/libs/content/collection-filters.ts', () => {
  it('parses and serializes category, stack, query, and page parameters consistently', () => {
    const parsed = parseCollectionFilters('?category=engineering&stack=Astro,TypeScript&q=atlas&page=2');
    expect(parsed).toEqual({
      category: 'engineering',
      stacks: ['Astro', 'TypeScript'],
      query: 'atlas',
    });
    expect(parseCollectionFilterPage('?page=3')).toBe(3);
    expect(parseCollectionFilterPage('?page=0')).toBe(1);
    expect(buildCollectionFilterQuery(parsed, 2)).toBe(
      '?category=engineering&stack=Astro%2CTypeScript&q=atlas&page=2'
    );
    expect(buildCollectionFilterQuery({ category: '', stacks: [], query: '' }, 2)).toBe('');
  });

  it('matches entries against normalized Persian/Latin search haystacks, category, and stack', () => {
    const entry = {
      categories: ['engineering'],
      stack: ['Astro', 'TypeScript'],
      searchHaystack: buildCollectionSearchHaystack(['Atlas Cloud', 'بیمه ۱۴۰۰', 'Astro']),
    };

    expect(matchesCollectionFilters(entry, { category: 'engineering', stacks: ['Astro'], query: 'atlas' })).toBe(true);
    expect(matchesCollectionFilters(entry, { category: '', stacks: [], query: '1400' })).toBe(true);
    expect(matchesCollectionFilters(entry, { category: 'guides', stacks: [], query: '' })).toBe(false);
    expect(hasActiveCollectionFilters({ category: '', stacks: [], query: ' ' })).toBe(false);
  });

  it('parses, serializes, and matches generic filter definitions (single, multi, select, toggle, range)', () => {
    const defs: GenericFilterFieldDef[] = [
      { name: 'medium', param: 'medium', mode: 'single', type: 'enum' },
      { name: 'styles', param: 'style', mode: 'multi', type: 'taxonomy[]' },
      { name: 'location', param: 'loc', mode: 'select', type: 'string' },
      { name: 'featured', param: 'featured', mode: 'toggle', type: 'boolean' },
      { name: 'year', param: 'year', mode: 'range', type: 'number' },
    ];

    const parsed = parseGenericCollectionFilters(
      '?medium=oil&style=minimal,abstract&loc=Tehran&featured=true&year_min=2020&year_max=2025&q=سفارش',
      defs
    );

    expect(parsed).toEqual({
      query: 'سفارش',
      values: {
        medium: 'oil',
        styles: ['minimal', 'abstract'],
        location: 'Tehran',
        featured: true,
        year: { min: 2020, max: 2025 },
      },
    });
    expect(hasActiveGenericCollectionFilters(parsed)).toBe(true);
    expect(buildGenericCollectionFilterQuery(parsed, defs, 2)).toBe(
      '?medium=oil&style=minimal%2Cabstract&loc=Tehran&featured=true&year_min=2020&year_max=2025&q=%D8%B3%D9%81%D8%A7%D8%B1%D8%B4&page=2'
    );

    const matchingEntry = {
      values: {
        medium: 'oil',
        styles: ['minimal', 'abstract', 'modern'],
        location: 'Tehran',
        featured: true,
        year: 2024,
      },
      searchHaystack: buildCollectionSearchHaystack(['تابلو سفارش خاص', 'Tehran']),
    };

    expect(matchesGenericCollectionFilters(matchingEntry, parsed, defs)).toBe(true);
    expect(
      matchesGenericCollectionFilters(
        {
          ...matchingEntry,
          values: { ...matchingEntry.values, year: 2018 },
        },
        parsed,
        defs
      )
    ).toBe(false);
    expect(
      matchesGenericCollectionFilters(
        {
          ...matchingEntry,
          values: { ...matchingEntry.values, featured: false },
        },
        parsed,
        defs
      )
    ).toBe(false);
    expect(hasActiveGenericCollectionFilters({ query: '', values: {} })).toBe(false);
  });

  it('toggles both single-select and multi-select filter chips off on repeated click', () => {
    const state: GenericFilterState = { query: '', values: {} };

    // Clicking "All" when nothing is selected is a no-op
    expect(applyCollectionChipClick(state, 'categories', 'single', '')).toBe(false);
    expect(state.values).toEqual({});

    // Select a single category
    expect(applyCollectionChipClick(state, 'categories', 'single', 'engineering')).toBe(true);
    expect(state.values.categories).toBe('engineering');

    // Switch to another single category directly
    expect(applyCollectionChipClick(state, 'categories', 'single', 'guides')).toBe(true);
    expect(state.values.categories).toBe('guides');

    // Clicking the currently active single category toggles it back off
    expect(applyCollectionChipClick(state, 'categories', 'single', 'guides')).toBe(true);
    expect(state.values.categories).toBeUndefined();

    // Selecting then clicking "All" clears single category
    expect(applyCollectionChipClick(state, 'categories', 'single', 'engineering')).toBe(true);
    expect(applyCollectionChipClick(state, 'categories', 'single', '')).toBe(true);
    expect(state.values.categories).toBeUndefined();

    // Multi-select mode remains additive and toggles individual values
    expect(applyCollectionChipClick(state, 'tags', 'multi', '')).toBe(false);
    expect(applyCollectionChipClick(state, 'tags', 'multi', 'astro')).toBe(true);
    expect(applyCollectionChipClick(state, 'tags', 'multi', 'rtl')).toBe(true);
    expect(state.values.tags).toEqual(['astro', 'rtl']);
    expect(applyCollectionChipClick(state, 'tags', 'multi', 'astro')).toBe(true);
    expect(state.values.tags).toEqual(['rtl']);
    expect(applyCollectionChipClick(state, 'tags', 'multi', 'rtl')).toBe(true);
    expect(state.values.tags).toBeUndefined();
  });

  it('normalizes, merges, extracts, and strips initial/locked collection filters without letting URL params override locks', () => {
    const lockNorm = normalizeLockedFilters(['categories', 'q']);
    expect(lockNorm.lockAll).toBe(false);
    expect(lockNorm.lockQuery).toBe(true);
    expect([...lockNorm.lockedFields]).toEqual(['categories']);

    const fullLock = normalizeLockedFilters(true);
    expect(fullLock.lockAll).toBe(true);
    expect(fullLock.lockQuery).toBe(true);

    const initial = {
      query: 'cloud',
      values: { categories: 'engineering', tags: ['astro'] },
    };

    expect(extractLockedFilterState(initial, ['categories'])).toEqual({
      query: '',
      values: { categories: 'engineering' },
    });
    expect(extractLockedFilterState(initial, true)).toEqual({
      query: 'cloud',
      values: { categories: 'engineering', tags: ['astro'] },
    });

    const urlState: GenericFilterState = {
      query: 'mobile',
      values: { categories: 'marketing', tags: ['seo'] },
    };

    const merged = mergeInitialGenericFilters(initial, urlState, ['categories']);
    expect(merged).toEqual({
      query: 'mobile',
      values: { categories: 'engineering', tags: ['seo'] },
    });

    const mergedFullLock = mergeInitialGenericFilters(initial, urlState, true);
    expect(mergedFullLock).toEqual({
      query: 'cloud',
      values: { categories: 'engineering', tags: ['astro'] },
    });

    expect(stripLockedFilters(merged, ['categories'])).toEqual({
      query: 'mobile',
      values: { tags: ['seo'] },
    });
    expect(stripLockedFilters(mergedFullLock, true)).toEqual({
      query: '',
      values: {},
    });
  });
});


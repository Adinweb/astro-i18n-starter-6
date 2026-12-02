import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'astro/zod';
import { inspectClientBlockRegistrations } from '../../../scripts/lib/client-templates.mjs';
import {
  ALL_SECTION_BLOCK_NAMES,
  HERO_SECTION_NAMES,
} from '../../../scripts/lib/schema-rules.mjs';

export { HERO_SECTION_NAMES };

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/**
 * Single source of truth for built-in composable section block names supported by
 * `<SectionComposer />`, `pages` frontmatter (`sections`), and `ui.homeSections`.
 */
export const SECTION_BLOCK_NAMES = ALL_SECTION_BLOCK_NAMES;

export type SectionBlockName = (typeof SECTION_BLOCK_NAMES)[number];

const BUILTIN_SECTION_BLOCK_SET = new Set<string>(SECTION_BLOCK_NAMES);

export const pageSectionItemSchema = z.object({
  block: z
    .string()
    .min(1)
    .refine(
      (value) =>
        BUILTIN_SECTION_BLOCK_SET.has(value) ||
        inspectClientBlockRegistrations(ROOT_DIR).blockKeys.has(value),
      {
        message: 'Unknown section block name (not a built-in block or registered in client/blocks/index.ts).',
      }
    ),
  props: z.record(z.string(), z.unknown()).optional().default({}),
});

export type PageSectionConfig = z.infer<typeof pageSectionItemSchema>;

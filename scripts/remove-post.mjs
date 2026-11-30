#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { confirmDeletion } from './lib/prompt.mjs';
import { collectionError, entryKeyError, localeCodeError } from './lib/validate.mjs';

const args = process.argv.slice(2);
const groupSlug = args.find((a) => !a.startsWith('--'));
let collection = 'blog';
let targetLocale = '';
let force = false;

for (const arg of args) {
  if (arg.startsWith('--collection=')) collection = arg.slice(13);
  else if (arg.startsWith('--locale=')) targetLocale = arg.slice(9);
  else if (arg === '--force' || arg === '-y' || arg === '--yes') force = true;
}

if (!groupSlug) {
  console.error('Usage: npm run remove:post -- <group-slug> [--collection=<name>] [--locale=<locale>] [--force]');
  process.exit(1);
}

const keyError = entryKeyError(groupSlug, 'article group slug');
if (keyError) {
  console.error(keyError);
  process.exit(1);
}
const collectionNameError = collectionError(collection);
if (collectionNameError) {
  console.error(collectionNameError);
  process.exit(1);
}
if (targetLocale) {
  const localeError = localeCodeError(targetLocale);
  if (localeError) {
    console.error(localeError);
    process.exit(1);
  }
}

const rootDir = process.cwd();
const targetGroupDir = path.join(rootDir, 'src', 'content', collection, groupSlug);

if (!fs.existsSync(targetGroupDir)) {
  console.error(`❌ Post group directory not found: ${targetGroupDir}`);
  process.exit(1);
}

if (!force && !process.stdin.isTTY) {
  console.error('❌ Refusing to delete in a non-interactive session without --force.');
  console.error('   Re-run with --force once you have verified the target.');
  process.exit(1);
}

const targetDesc = targetLocale
  ? `"${targetLocale}.mdx" in post "${groupSlug}"`
  : `entire post directory for "${groupSlug}" (all languages)`;

const proceed = await confirmDeletion({
  question: `⚠️ Are you sure you want to delete ${targetDesc}? (y/n) [default: n]: `,
  force,
});
if (!proceed) {
  console.log('🛑 Operation cancelled. No changes were made.');
  process.exit(0);
}

if (targetLocale) {
  const targetFile = path.join(targetGroupDir, `${targetLocale}.mdx`);
  const targetMd = path.join(targetGroupDir, `${targetLocale}.md`);

  if (fs.existsSync(targetFile)) {
    fs.unlinkSync(targetFile);
    console.log(`✅ Deleted: src/content/${collection}/${groupSlug}/${targetLocale}.mdx`);
  } else if (fs.existsSync(targetMd)) {
    fs.unlinkSync(targetMd);
    console.log(`✅ Deleted: src/content/${collection}/${groupSlug}/${targetLocale}.md`);
  } else {
    console.error(`❌ File for locale "${targetLocale}" not found in ${targetGroupDir}`);
    process.exit(1);
  }
} else {
  fs.rmSync(targetGroupDir, { recursive: true, force: true });
  const targetAssetDir = path.join(rootDir, 'src', 'assets', 'content', collection, groupSlug);
  if (fs.existsSync(targetAssetDir)) {
    fs.rmSync(targetAssetDir, { recursive: true, force: true });
  }
  console.log(`✅ Successfully removed article group: src/content/${collection}/${groupSlug}/`);
}

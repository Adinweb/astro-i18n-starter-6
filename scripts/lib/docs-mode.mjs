/**
 * Dual-mode documentation & skill switcher (`template-dev` <-> `client`).
 *
 * Keeps template-development docs/skills active on the upstream starter while
 * allowing cloned client projects to swap root `AGENTS.md`, `.agents/skills/`,
 * and `docs/` with the lean `/docs-client` package via `npm run mode:client`.
 */
import fs from 'node:fs';
import path from 'node:path';

export const DOCS_MODE_FILE = '.docs-mode.json';
export const TEMPLATE_DOCS_BACKUP_DIR = '.template-docs-backup';
export const CLIENT_DOCS_DIR = 'docs-client';

const REQUIRED_CLIENT_SOURCE_FILES = [
  'AGENTS.md',
  'BLOCKS-REFERENCE.md',
  'GUIDE-FA.md',
  path.join('skills', 'client-site-builder', 'SKILL.md'),
];

const PRESERVED_ROOT_DOCS = new Set(['STATUS.md']);

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

export function getDocsMode(rootDir) {
  const markerPath = path.join(rootDir, DOCS_MODE_FILE);
  if (fs.existsSync(markerPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(markerPath, 'utf-8'));
      if (parsed?.mode === 'client' || parsed?.mode === 'template-dev') {
        return parsed.mode;
      }
    } catch {
      // Fall through to heuristic detection
    }
  }

  const clientRef = path.join(rootDir, 'docs', 'BLOCKS-REFERENCE.md');
  const coreApi = path.join(rootDir, 'docs', 'BLOCKS-API.md');
  if (fs.existsSync(clientRef) && !fs.existsSync(coreApi)) {
    return 'client';
  }
  return 'template-dev';
}

export function validateClientDocsSource(rootDir) {
  const sourceDir = path.join(rootDir, CLIENT_DOCS_DIR);
  if (!fs.existsSync(sourceDir)) {
    return {
      ok: false,
      sourceDir,
      missing: [CLIENT_DOCS_DIR],
    };
  }
  const missing = REQUIRED_CLIENT_SOURCE_FILES.filter(
    (rel) => !fs.existsSync(path.join(sourceDir, rel))
  );
  return {
    ok: missing.length === 0,
    sourceDir,
    missing,
  };
}

export function getModeStatus(rootDir) {
  const mode = getDocsMode(rootDir);
  const agentsPath = path.join(rootDir, 'AGENTS.md');
  const skillsDir = path.join(rootDir, '.agents', 'skills');
  const docsDir = path.join(rootDir, 'docs');

  const activeSkills = fs.existsSync(skillsDir)
    ? fs
        .readdirSync(skillsDir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort()
    : [];

  const activeDocs = fs.existsSync(docsDir)
    ? fs
        .readdirSync(docsDir, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith('.md'))
        .map((e) => e.name)
        .sort()
    : [];

  return {
    mode,
    rootAgentsBytes: fs.existsSync(agentsPath) ? fs.statSync(agentsPath).size : 0,
    activeSkills,
    activeDocs,
    hasClientSource: validateClientDocsSource(rootDir).ok,
    hasBackup: fs.existsSync(path.join(rootDir, TEMPLATE_DOCS_BACKUP_DIR)),
  };
}

export function switchToClientMode(
  rootDir,
  { dryRun = false, backup = true, pruneSource = false, force = false } = {}
) {
  const currentMode = getDocsMode(rootDir);
  if (currentMode === 'client' && !force) {
    return {
      ok: true,
      alreadyActive: true,
      mode: 'client',
      actions: [],
    };
  }

  const validation = validateClientDocsSource(rootDir);
  if (!validation.ok) {
    throw new Error(
      `Missing required files in ${CLIENT_DOCS_DIR}/: ${validation.missing.join(', ')}`
    );
  }

  const sourceDir = validation.sourceDir;
  const docsDir = path.join(rootDir, 'docs');
  const skillsDir = path.join(rootDir, '.agents', 'skills');
  const agentsPath = path.join(rootDir, 'AGENTS.md');
  const backupDir = path.join(rootDir, TEMPLATE_DOCS_BACKUP_DIR);

  const templateMdFiles = fs.existsSync(docsDir)
    ? fs
        .readdirSync(docsDir, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith('.md') && !PRESERVED_ROOT_DOCS.has(e.name))
        .map((e) => e.name)
        .sort()
    : [];

  const existingSkills = fs.existsSync(skillsDir)
    ? fs
        .readdirSync(skillsDir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort()
    : [];

  const clientSkillNames = fs
    .readdirSync(path.join(sourceDir, 'skills'), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

  const clientDocFiles = fs
    .readdirSync(sourceDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.md') && e.name !== 'AGENTS.md')
    .map((e) => e.name)
    .sort();

  const actions = [];
  if (backup) {
    actions.push(`Backup template AGENTS.md, .agents/skills/, and docs/*.md -> ${TEMPLATE_DOCS_BACKUP_DIR}/`);
  }
  if (templateMdFiles.length > 0) {
    actions.push(`Remove ${templateMdFiles.length} template-dev doc(s) from docs/`);
  }
  if (existingSkills.length > 0) {
    actions.push(`Replace template skill(s) (${existingSkills.join(', ')}) -> ${clientSkillNames.join(', ')}`);
  }
  actions.push('Replace root AGENTS.md <- docs-client/AGENTS.md');
  actions.push(`Install ${clientDocFiles.join(', ')} into docs/`);
  actions.push(`Write ${DOCS_MODE_FILE} (mode: "client")`);
  if (pruneSource) {
    actions.push(`Prune ${CLIENT_DOCS_DIR}/ source folder`);
  }

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      alreadyActive: false,
      mode: 'client',
      actions,
    };
  }

  if (backup && currentMode === 'template-dev') {
    fs.rmSync(backupDir, { recursive: true, force: true });
    fs.mkdirSync(backupDir, { recursive: true });
    if (fs.existsSync(agentsPath)) {
      fs.copyFileSync(agentsPath, path.join(backupDir, 'AGENTS.md'));
    }
    if (fs.existsSync(skillsDir)) {
      copyDirRecursive(skillsDir, path.join(backupDir, '.agents', 'skills'));
    }
    if (fs.existsSync(docsDir)) {
      fs.mkdirSync(path.join(backupDir, 'docs'), { recursive: true });
      for (const file of templateMdFiles) {
        fs.copyFileSync(path.join(docsDir, file), path.join(backupDir, 'docs', file));
      }
    }
  }

  // Replace docs/*.md with client docs
  fs.mkdirSync(docsDir, { recursive: true });
  for (const file of templateMdFiles) {
    fs.rmSync(path.join(docsDir, file), { force: true });
  }
  for (const file of clientDocFiles) {
    fs.copyFileSync(path.join(sourceDir, file), path.join(docsDir, file));
  }

  // Replace root AGENTS.md
  fs.copyFileSync(path.join(sourceDir, 'AGENTS.md'), agentsPath);

  // Replace .agents/skills/
  fs.rmSync(skillsDir, { recursive: true, force: true });
  copyDirRecursive(path.join(sourceDir, 'skills'), skillsDir);

  // Write mode marker
  fs.writeFileSync(
    path.join(rootDir, DOCS_MODE_FILE),
    `${JSON.stringify(
      {
        mode: 'client',
        activatedAt: new Date().toISOString(),
        hasBackup: backup,
        sourcePruned: pruneSource,
      },
      null,
      2
    )}\n`,
    'utf-8'
  );

  if (pruneSource) {
    fs.rmSync(sourceDir, { recursive: true, force: true });
  }

  return {
    ok: true,
    alreadyActive: false,
    mode: 'client',
    actions,
  };
}

export function restoreTemplateMode(rootDir, { dryRun = false } = {}) {
  const backupDir = path.join(rootDir, TEMPLATE_DOCS_BACKUP_DIR);
  if (!fs.existsSync(backupDir)) {
    throw new Error(
      `Cannot restore template-dev docs: backup directory "${TEMPLATE_DOCS_BACKUP_DIR}" not found (did you run with --no-backup?).`
    );
  }

  const actions = [
    `Restore AGENTS.md, .agents/skills/, and docs/*.md from ${TEMPLATE_DOCS_BACKUP_DIR}/`,
    `Remove ${TEMPLATE_DOCS_BACKUP_DIR}/ and ${DOCS_MODE_FILE}`,
  ];

  if (dryRun) {
    return { ok: true, dryRun: true, mode: 'template-dev', actions };
  }

  const docsDir = path.join(rootDir, 'docs');
  const skillsDir = path.join(rootDir, '.agents', 'skills');
  const agentsBackup = path.join(backupDir, 'AGENTS.md');
  const skillsBackup = path.join(backupDir, '.agents', 'skills');
  const docsBackup = path.join(backupDir, 'docs');

  if (fs.existsSync(agentsBackup)) {
    fs.copyFileSync(agentsBackup, path.join(rootDir, 'AGENTS.md'));
  }
  if (fs.existsSync(skillsBackup)) {
    fs.rmSync(skillsDir, { recursive: true, force: true });
    copyDirRecursive(skillsBackup, skillsDir);
  }
  if (fs.existsSync(docsBackup)) {
    fs.mkdirSync(docsDir, { recursive: true });
    for (const entry of fs.readdirSync(docsDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.md') && !PRESERVED_ROOT_DOCS.has(entry.name)) {
        fs.rmSync(path.join(docsDir, entry.name), { force: true });
      }
    }
    copyDirRecursive(docsBackup, docsDir);
  }

  const markerPath = path.join(rootDir, DOCS_MODE_FILE);
  let wasSourcePruned = false;
  if (fs.existsSync(markerPath)) {
    try {
      wasSourcePruned = Boolean(JSON.parse(fs.readFileSync(markerPath, 'utf-8'))?.sourcePruned);
    } catch {
      wasSourcePruned = false;
    }
  }

  fs.rmSync(backupDir, { recursive: true, force: true });
  fs.rmSync(markerPath, { force: true });

  if (wasSourcePruned) {
    actions.push(`Note: ${CLIENT_DOCS_DIR}/ was previously removed via --prune-source.`);
  }

  return { ok: true, mode: 'template-dev', actions };
}

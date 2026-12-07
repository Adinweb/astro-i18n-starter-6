/**
 * Local Dev & Standalone Studio API router (`/__studio/` in `astro dev`, or `npm run studio`).
 *
 * Thin orchestration layer composing modular domain handlers under `scripts/lib/studio/*`
 * while preserving the public API surface (`createStudioHandler`, `getStudioState`, `getStudioHealth`).
 */
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applySiteSpec, validateSiteSpec } from './site-apply.mjs';
import { renderStudioHtml } from './studio-ui.mjs';
import {
  assertSafeStudioHttpRequest,
  readJsonBody,
  sendHtml,
  sendJson,
} from './studio/http.mjs';
import {
  exportClientBundle,
  importClientBundle,
  saveCmsConfig,
  saveConfigPatch,
  saveProjectMeta,
} from './studio/handlers-config.mjs';
import {
  deleteContentType,
  readContentEntry,
  saveContentEntry,
  saveContentType,
  savePageSections,
} from './studio/handlers-content.mjs';
import { saveLocaleMeta, saveLocaleOrder, saveMessagesUpdates } from './studio/handlers-i18n.mjs';
import {
  deleteStudioAsset,
  listStudioAssets,
  readStudioAssetPreview,
  saveUploadedAsset,
  saveUploadedLogo,
} from './studio/handlers-media.mjs';
import {
  buildAllowListedCommand,
  getStudioHealth,
  getStudioState,
  runCommandSteps,
  testWebhookEndpoint,
} from './studio/handlers-ops.mjs';

const defaultRootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export { getStudioHealth, getStudioState };

export function createStudioHandler({ rootDir = defaultRootDir, previewUrl = '' } = {}) {
  const csrfToken = randomBytes(24).toString('hex');
  let writeLock = Promise.resolve();
  const withWriteLock = (fn) => {
    const run = writeLock.then(fn, fn);
    writeLock = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  };

  return async function handleStudioRequest(req, res) {
    try {
      const rawUrl = req.url || '/';
      const parsed = new URL(rawUrl, 'http://localhost');
      let pathname = parsed.pathname;
      if (pathname.startsWith('/__studio')) {
        pathname = pathname.slice('/__studio'.length) || '/';
      }

      // Ensure `/__studio` (without trailing slash) redirects to `/__studio/` so relative fetch('api/...') always resolves
      const origUrl = req.originalUrl || '';
      const origPath = origUrl.split('?')[0];
      if (origPath === '/__studio') {
        const queryIdx = origUrl.indexOf('?');
        const suffix = queryIdx !== -1 ? origUrl.slice(queryIdx) : '';
        res.statusCode = 302;
        res.setHeader('Location', `/__studio/${suffix}`);
        res.end();
        return;
      }

      assertSafeStudioHttpRequest(req, pathname, csrfToken);

      if ((req.method === 'GET' || req.method === 'HEAD') && (pathname === '/' || pathname === '')) {
        if (req.method === 'HEAD') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end();
          return;
        }
        const mountedInDev = origUrl.startsWith('/__studio');
        sendHtml(res, renderStudioHtml({ mountedInDev, previewUrl, csrfToken }));
        return;
      }

      if (req.method === 'GET' && pathname === '/api/state') {
        const state = getStudioState(rootDir);
        sendJson(res, 200, { ok: true, ...state });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/health') {
        const health = getStudioHealth(rootDir);
        sendJson(res, 200, health);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/content-entry') {
        const collection = parsed.searchParams.get('collection') || '';
        const group = parsed.searchParams.get('group') || '';
        const locale = parsed.searchParams.get('locale') || '';
        const result = readContentEntry(rootDir, collection, group, locale);
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/content-entry') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => saveContentEntry(rootDir, body));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/project-meta') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => saveProjectMeta(rootDir, body));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/site-apply') {
        const body = await readJsonBody(req);
        const spec = body.spec && typeof body.spec === 'object' ? body.spec : body;
        const dryRun = Boolean(body.dryRun);
        const skipAssets = body.skipAssets !== undefined ? Boolean(body.skipAssets) : false;
        const clearCms = Boolean(body.clearCms);

        const errors = validateSiteSpec(spec, { rootDir });
        if (errors.length > 0) {
          sendJson(res, 400, { ok: false, errors, error: errors.join('\n') });
          return;
        }

        const result = await withWriteLock(() =>
          applySiteSpec(spec, { rootDir, dryRun, skipAssets, clearCms })
        );
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/config-save') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => saveConfigPatch(rootDir, body));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/cms-save') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => saveCmsConfig(rootDir, body));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/content-type-save') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => saveContentType(rootDir, body));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/content-type-delete') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => deleteContentType(rootDir, body));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/messages-save') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => saveMessagesUpdates(rootDir, body));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/locale-meta') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => saveLocaleMeta(rootDir, body));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/locale-order') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => saveLocaleOrder(rootDir, body));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/page-sections') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => savePageSections(rootDir, body));
        sendJson(res, 200, { ok: true, ...result });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/upload-logo') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => saveUploadedLogo(rootDir, body));
        sendJson(res, 200, { ok: true, ...result });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/assets') {
        sendJson(res, 200, listStudioAssets(rootDir));
        return;
      }

      if (req.method === 'GET' && pathname === '/api/asset-preview') {
        const assetPath = parsed.searchParams.get('path') || '';
        const { mime, bytes } = readStudioAssetPreview(rootDir, assetPath);
        res.statusCode = 200;
        res.setHeader('Content-Type', mime);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-store');
        if (mime === 'image/svg+xml') {
          res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
        }
        res.end(bytes);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/upload-asset') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => saveUploadedAsset(rootDir, body));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/delete-asset') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => deleteStudioAsset(rootDir, body));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/client-bundle') {
        sendJson(res, 200, exportClientBundle(rootDir));
        return;
      }

      if (req.method === 'POST' && pathname === '/api/client-bundle') {
        const body = await readJsonBody(req);
        const result = await withWriteLock(() => importClientBundle(rootDir, body));
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/test-webhook') {
        const body = await readJsonBody(req);
        const result = await testWebhookEndpoint(rootDir, body);
        sendJson(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/run-cli') {
        const body = await readJsonBody(req);
        const action = String(body.action ?? '').trim();
        const payload = body.payload ?? body;
        const cmdSpec = buildAllowListedCommand(action, payload, rootDir);
        const result = await withWriteLock(async () => {
          const cliRes = await runCommandSteps(cmdSpec, rootDir);
          if (action === 'i18n:add-lang' && (payload.typography || payload.htmlLang || payload.calendar)) {
            saveLocaleMeta(rootDir, {
              locale: payload.code,
              ...(payload.typography ? { typography: payload.typography } : {}),
              ...(payload.htmlLang ? { htmlLang: payload.htmlLang } : {}),
              ...(payload.calendar ? { calendar: payload.calendar } : {}),
            });
          }
          return cliRes;
        });
        sendJson(res, 200, { ok: true, action, ...result });
        return;
      }

      sendJson(res, 404, { ok: false, error: `Unknown Studio route: ${req.method} ${pathname}` });
    } catch (error) {
      const status = Number(error?.statusCode) || 400;
      const stdout = typeof error?.stdout === 'string' ? error.stdout.trim() : '';
      const stderr = typeof error?.stderr === 'string' ? error.stderr.trim() : '';
      const details = [stdout, stderr].filter(Boolean).join('\n');
      sendJson(res, status, {
        ok: false,
        error: error?.message || 'Unexpected Studio error.',
        output: details || undefined,
      });
    }
  };
}

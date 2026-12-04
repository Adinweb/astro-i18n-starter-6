/**
 * HTTP transport helpers, CSRF / origin guards, and workspace path confinement
 * for the local Dev Studio API.
 */
import path from 'node:path';

export const MAX_BODY_BYTES = 4 * 1024 * 1024;

export function assertConfinedPath(baseDir, targetPath) {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw Object.assign(new Error('Invalid path outside allowed workspace directory.'), {
      statusCode: 400,
    });
  }
  return resolvedTarget;
}

export function sendJson(res, status, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(body);
}

export function sendHtml(res, html) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(html);
}

export async function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        const limitMb = Math.round(MAX_BODY_BYTES / (1024 * 1024));
        reject(Object.assign(new Error(`Request payload exceeds ${limitMb} MB limit.`), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf-8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Malformed JSON request body.'), { statusCode: 400 }));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

function collectAllowedHosts(headers) {
  const hosts = new Set();
  const rawHost = String(headers.host ?? '').trim().toLowerCase();
  if (rawHost) hosts.add(rawHost);
  const rawForwardedHost = String(headers['x-forwarded-host'] ?? '').trim().toLowerCase();
  if (rawForwardedHost) {
    const first = rawForwardedHost.split(',')[0].trim();
    if (first) hosts.add(first);
  }
  return hosts;
}

export function assertSafeStudioHttpRequest(req, pathname, expectedToken) {
  if (!req.headers) return;
  const headers = req.headers;
  const isApiRoute = pathname.startsWith('/api/');

  if (isApiRoute) {
    const fetchSite = String(headers['sec-fetch-site'] ?? '').trim().toLowerCase();
    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'same-site' && fetchSite !== 'none') {
      throw Object.assign(new Error('Forbidden cross-site request to Studio API.'), { statusCode: 403 });
    }

    const allowedHosts = collectAllowedHosts(headers);
    if (allowedHosts.size > 0) {
      for (const headerName of ['origin', 'referer']) {
        const rawOrigin = headers[headerName];
        if (!rawOrigin) continue;
        let parsedOrigin;
        try {
          parsedOrigin = new URL(String(rawOrigin));
        } catch {
          throw Object.assign(new Error(`Invalid ${headerName} header.`), { statusCode: 403 });
        }
        if (!allowedHosts.has(parsedOrigin.host.toLowerCase())) {
          throw Object.assign(new Error(`Forbidden cross-origin ${headerName} for Studio API.`), {
            statusCode: 403,
          });
        }
      }
    }
  } else if (req.method !== 'GET' && req.method !== 'HEAD') {
    throw Object.assign(new Error('Method not allowed on Studio page route.'), { statusCode: 405 });
  }

  if (req.method === 'POST' && isApiRoute) {
    const contentType = String(headers['content-type'] ?? '').toLowerCase();
    if (!contentType.includes('application/json')) {
      throw Object.assign(new Error('Studio API requires Content-Type: application/json.'), {
        statusCode: 415,
      });
    }
    const token = String(headers['x-studio-token'] ?? '');
    if (!token || token !== expectedToken) {
      throw Object.assign(new Error('Invalid or missing Studio CSRF token.'), { statusCode: 403 });
    }
  }
}

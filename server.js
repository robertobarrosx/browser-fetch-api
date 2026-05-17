import 'dotenv/config';
import http from 'node:http';
import { URL } from 'node:url';
import { launch } from 'cloakbrowser';

const PORT = Number(process.env.PORT);
const API_KEY = process.env.FETCH_API_KEY || '';
const ALLOWED_HOSTS = (process.env.ALLOWED_HOSTS || '')
  .split(',')
  .map((host) => host.trim().toLowerCase())
  .filter(Boolean);
const MAX_BODY_BYTES = Number(process.env.MAX_BODY_BYTES || 32 * 1024);
const MAX_HTML_BYTES = Number(process.env.MAX_HTML_BYTES || 5 * 1024 * 1024);
const DEFAULT_TIMEOUT_MS = Number(process.env.DEFAULT_TIMEOUT_MS || 45000);

let browserPromise;

function getBrowser() {
  if (!browserPromise) {
    browserPromise = launch({
      headless: process.env.HEADLESS !== 'false',
      args: ['--disable-dev-shm-usage']
    });
  }
  return browserPromise;
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const body = Buffer.concat(chunks).toString('utf8') || '{}';
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error('Invalid JSON body.'));
      }
    });

    req.on('error', reject);
  });
}

function normalizeTargetUrl(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error('Missing url.');
  }

  const url = new URL(value.trim());
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only http and https URLs are allowed.');
  }

  if (ALLOWED_HOSTS.length > 0 && !ALLOWED_HOSTS.includes(url.hostname.toLowerCase())) {
    throw new Error('Host is not allowed by this API.');
  }

  return url.toString();
}

function requireAuth(req) {
  if (!API_KEY) return true;
  const auth = req.headers.authorization || '';
  return auth === `Bearer ${API_KEY}` || req.headers['x-api-key'] === API_KEY;
}

function parseFetchOptionsFromQuery(reqUrl) {
  const url = reqUrl.searchParams.get('url');
  if (!url) {
    throw new Error('Missing url query parameter.');
  }

  const options = { url };
  const keys = [
    'waitUntil',
    'selector',
    'timeoutMs',
    'locale',
    'userAgent',
    'width',
    'height'
  ];

  for (const key of keys) {
    const value = reqUrl.searchParams.get(key);
    if (value !== null && value !== '') {
      options[key] = value;
    }
  }

  return options;
}

async function fetchWithBrowser(options) {
  const targetUrl = normalizeTargetUrl(options.url);
  const timeoutMs = Math.min(Number(options.timeoutMs || DEFAULT_TIMEOUT_MS), 120000);
  const waitUntil = ['domcontentloaded', 'load', 'networkidle'].includes(options.waitUntil)
    ? options.waitUntil
    : 'networkidle';

  const browser = await getBrowser();
  const context = await browser.newContext({
    locale: options.locale || 'pt-BR',
    userAgent: options.userAgent || undefined,
    viewport: {
      width: Number(options.width || 1366),
      height: Number(options.height || 768)
    }
  });

  const page = await context.newPage();

  try {
    const response = await page.goto(targetUrl, { waitUntil, timeout: timeoutMs });

    if (options.selector) {
      await page.waitForSelector(String(options.selector), { timeout: timeoutMs });
    }

    const html = await page.content();
    const title = await page.title().catch(() => '');
    const status = response ? response.status() : 0;
    const finalUrl = page.url();

    return {
      ok: status === 0 || status < 400,
      status,
      url: finalUrl,
      title,
      html: html.length > MAX_HTML_BYTES ? html.slice(0, MAX_HTML_BYTES) : html,
      truncated: html.length > MAX_HTML_BYTES
    };
  } finally {
    await context.close();
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && reqUrl.pathname === '/health') {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (reqUrl.pathname !== '/fetch' || !['GET', 'POST'].includes(req.method)) {
      sendJson(res, 404, { ok: false, error: 'Use GET or POST /fetch.' });
      return;
    }

    if (!requireAuth(req)) {
      sendJson(res, 401, { ok: false, error: 'Unauthorized.' });
      return;
    }

    const options =
      req.method === 'GET' ? parseFetchOptionsFromQuery(reqUrl) : await readJsonBody(req);
    const result = await fetchWithBrowser(options);
    sendJson(res, result.ok ? 200 : 502, result);
  } catch (error) {
    sendJson(res, 400, { ok: false, error: error.message || 'Request failed.' });
  }
});

async function shutdown() {
  server.close();
  if (browserPromise) {
    const browser = await browserPromise.catch(() => null);
    if (browser) await browser.close();
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

if (!PORT) {
  console.error('PORT is required. Set it in .env or the environment.');
  process.exit(1);
}

server.listen(PORT, () => {
  console.log(`browser-fetch-api listening on http://127.0.0.1:${PORT}`);
});

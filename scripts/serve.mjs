#!/usr/bin/env node
/**
 * GateWave's production web server: serves a built `dist/` folder over HTTP. Node built-ins only,
 * so it can be copied anywhere on its own (see deploy/install.sh).
 *
 * Hardening:
 * - Only the files present in the build when the server starts are served, from memory. A
 *   request path is never joined onto the file system, so path traversal has nothing to reach.
 *   Dotfiles and source maps are not loaded.
 * - GET and HEAD only. Request bodies, long URLs and large headers are refused.
 * - Security headers on every response: a Content-Security-Policy that allows inline scripts
 *   only by hash and inline styles only with a nonce that is new for every page load (React
 *   Aria reads it from <meta property="csp-nonce">), nosniff, frame denial, no referrer, a
 *   permissions policy, COOP and CORP.
 * - Limits against slow or flooding clients: header, request and keep-alive timeouts, a global
 *   connection cap, a per-client connection cap and a per-client request rate (token bucket).
 *   IPv6 clients are counted per /64, since one host usually owns the whole /64.
 *
 * Environment: HOST (0.0.0.0), PORT (59500), ROOT (./dist), BASE_PATH (/), RATE (requests per
 * second per client, 100), BURST (600), MAX_CONN_PER_CLIENT (128), MAX_CONN (4096).
 * SIGHUP reloads the files; SIGTERM and SIGINT stop it gracefully.
 */
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants as zlib, gzipSync } from 'node:zlib';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.isc': 'text/plain; charset=utf-8',
  '.vec': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};
const COMPRESSIBLE = /^(text\/|application\/(json|manifest\+json)|image\/svg)/;
const MAX_URL_LENGTH = 2048;

/** Inline `<script>` and `<style>` bodies of an HTML page, as CSP hash sources. */
export function inlineHashes(html) {
  const hash = (body) => `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`;
  const scripts = [...html.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)];
  const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)];
  return { scripts: scripts.map((m) => hash(m[1])), styles: styles.map((m) => hash(m[1])) };
}

/**
 * The Content-Security-Policy for a GateWave page. `connect-src https:` lets the app read the
 * course samples from GitHub / jsDelivr and files from URLs the user types in.
 * @param {string} html the page, for the hashes of its inline scripts and styles
 * @param {{ meta?: boolean, nonce?: string }} [opts]
 *   nonce: allows the <style> elements React Aria adds at run time (with that nonce);
 *   meta: for a <meta> policy (a static page cannot have a fresh nonce, so inline styles are
 *   allowed, and frame-ancestors is left out because a <meta> policy cannot carry it)
 */
export function contentSecurityPolicy(html, { meta = false, nonce } = {}) {
  const { scripts, styles } = inlineHashes(html);
  const styleSources = nonce
    ? ["'self'", `'nonce-${nonce}'`, ...styles]
    : meta
      ? ["'self'", "'unsafe-inline'"]
      : ["'self'", ...styles];
  const directives = [
    "default-src 'self'",
    `script-src ${["'self'", ...scripts].join(' ')}`,
    `style-src ${styleSources.join(' ')}`,
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "media-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    ...(meta ? [] : ["frame-ancestors 'none'"]),
  ];
  return directives.join('; ');
}

const PERMISSIONS_POLICY = [
  'accelerometer',
  'autoplay',
  'bluetooth',
  'browsing-topics',
  'camera',
  'display-capture',
  'geolocation',
  'gyroscope',
  'hid',
  'idle-detection',
  'magnetometer',
  'microphone',
  'midi',
  'payment',
  'publickey-credentials-get',
  'screen-wake-lock',
  'serial',
  'usb',
  'xr-spatial-tracking',
]
  .map((f) => `${f}=()`)
  .join(', ');

function securityHeaders(csp) {
  return {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': PERMISSIONS_POLICY,
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Origin-Agent-Cluster': '?1',
    'X-DNS-Prefetch-Control': 'off',
    'X-Permitted-Cross-Domain-Policies': 'none',
  };
}

/** Reads every servable file under `root` into memory, with gzip and brotli variants. */
export function loadSite(root) {
  const base = realpathSync(resolve(root));
  const files = new Map();
  const walk = (dir, prefix) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name.endsWith('.map')) continue;
      const path = join(dir, e.name);
      const url = `${prefix}/${e.name}`;
      if (e.isDirectory()) walk(path, url);
      else if (e.isFile()) files.set(url, readFileSync(path));
    }
  };
  walk(base, '');
  const indexHtml = files.get('/index.html');
  if (!indexHtml) throw new Error(`${base} has no index.html; run npm run build first.`);
  const page = indexHtml.toString('utf8');

  const entries = new Map();
  for (const [url, body] of files) {
    const type = TYPES[extname(url).toLowerCase()] ?? 'application/octet-stream';
    const entry = {
      type,
      body,
      etag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 22)}"`,
      cache: url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      variants: {},
    };
    if (COMPRESSIBLE.test(type) && body.length > 1024) {
      const br = brotliCompressSync(body, {
        params: {
          [zlib.BROTLI_PARAM_QUALITY]: 11,
          [zlib.BROTLI_PARAM_SIZE_HINT]: body.length,
          [zlib.BROTLI_PARAM_MODE]: zlib.BROTLI_MODE_TEXT,
        },
      });
      const gz = gzipSync(body, { level: 9 });
      if (br.length < body.length) entry.variants.br = br;
      if (gz.length < body.length) entry.variants.gzip = gz;
    }
    entries.set(url, entry);
  }
  return { root: base, entries, page, headers: securityHeaders(contentSecurityPolicy(page)) };
}

/** index.html with a fresh style nonce, and the policy that names it. */
export function renderPage(site) {
  const nonce = randomBytes(18).toString('base64');
  const body = site.page.replace(
    /<head\b[^>]*>/i,
    (head) => `${head}\n    <meta property="csp-nonce" nonce="${nonce}" />`,
  );
  return {
    body: Buffer.from(body),
    headers: {
      ...site.headers,
      'Content-Security-Policy': contentSecurityPolicy(site.page, { nonce }),
    },
  };
}

/** Rate and connection limits are kept per client: an IPv4 address, or an IPv6 /64. */
export function clientKey(address = '') {
  const a = address.startsWith('::ffff:') && address.includes('.') ? address.slice(7) : address;
  if (!a.includes(':')) return a;
  const [head, tail = ''] = a.split('::');
  const left = head ? head.split(':') : [];
  const right = a.includes('::') && tail ? tail.split(':') : [];
  const groups = a.includes('::')
    ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
    : left;
  return `${groups
    .slice(0, 4)
    .map((g) => (parseInt(g, 16) || 0).toString(16))
    .join(':')}::/64`;
}

/** Token bucket per client, with a bounded number of tracked clients. */
export class RateLimiter {
  constructor({ rate = 100, burst = 600, maxClients = 100_000 } = {}) {
    this.rate = rate;
    this.burst = burst;
    this.maxClients = maxClients;
    this.buckets = new Map();
  }

  /** @returns {boolean} false when the client has used up its requests */
  take(key, now = Date.now()) {
    let b = this.buckets.get(key);
    if (!b) {
      if (this.buckets.size >= this.maxClients) this.sweep(now);
      if (this.buckets.size >= this.maxClients) this.buckets.clear();
      b = { tokens: this.burst, at: now, logStart: now, logs: 0 };
      this.buckets.set(key, b);
    }
    b.tokens = Math.min(this.burst, b.tokens + ((now - b.at) / 1000) * this.rate);
    b.at = now;
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }

  /** At most 10 log lines a minute per client, so floods do not fill the journal. */
  shouldLog(key, now = Date.now()) {
    const b = this.buckets.get(key);
    if (!b) return false;
    if (now - b.logStart >= 60_000) {
      b.logStart = now;
      b.logs = 0;
    }
    return ++b.logs <= 10;
  }

  /** Forgets clients whose bucket has refilled. */
  sweep(now = Date.now()) {
    const full = this.burst / this.rate;
    for (const [key, b] of this.buckets) if ((now - b.at) / 1000 >= full) this.buckets.delete(key);
  }
}

/** Picks the best encoding the client accepts among those available. */
function pickEncoding(accept = '', variants) {
  const ok = (name) =>
    accept.split(',').some((part) => {
      const [token, ...params] = part.trim().toLowerCase().split(';');
      const q = params.map((p) => /^\s*q=([\d.]+)/.exec(p)).find(Boolean);
      return token === name && !(q && Number(q[1]) === 0);
    });
  if (variants.br && ok('br')) return 'br';
  if (variants.gzip && ok('gzip')) return 'gzip';
  return null;
}

/**
 * @param {{ root: string, basePath?: string, rate?: number, burst?: number,
 *   maxConnPerClient?: number, maxConnections?: number, log?: (line: string) => void }} opts
 */
export function createGateWaveServer({
  root,
  basePath = '/',
  rate = 100,
  burst = 600,
  maxConnPerClient = 128,
  maxConnections = 4096,
  log = (line) => console.log(line),
}) {
  let site = loadSite(root);
  const base = `/${basePath.replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');
  const limiter = new RateLimiter({ rate, burst });
  const connections = new Map();

  const send = (req, res, status, text, extra = {}) => {
    const body = Buffer.from(`${text}\n`);
    res.writeHead(status, {
      ...site.headers,
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
      ...extra,
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  const reject = (req, res, key, status, text, extra) => {
    if (limiter.shouldLog(key))
      log(`${status} ${key} ${req.method} ${String(req.url).slice(0, 200)}`);
    send(req, res, status, text, extra);
  };

  const server = createServer(
    {
      maxHeaderSize: 8 * 1024,
      headersTimeout: 10_000,
      requestTimeout: 15_000,
      keepAliveTimeout: 5_000,
      connectionsCheckingInterval: 2_000,
      requireHostHeader: true,
      insecureHTTPParser: false,
    },
    (req, res) => {
      const key = clientKey(req.socket.remoteAddress);
      req.on('error', () => req.socket.destroy());
      res.on('error', () => req.socket.destroy());
      if (!limiter.take(key))
        return reject(req, res, key, 429, 'Too many requests', {
          'Retry-After': '2',
          Connection: 'close',
        });
      if (req.method !== 'GET' && req.method !== 'HEAD')
        return reject(req, res, key, 405, 'Method not allowed', {
          Allow: 'GET, HEAD',
          Connection: 'close',
        });
      const length = req.headers['content-length'];
      if ((length && length !== '0') || req.headers['transfer-encoding'])
        return reject(req, res, key, 413, 'Request bodies are not accepted', {
          Connection: 'close',
        });
      if (req.url.length > MAX_URL_LENGTH) return reject(req, res, key, 414, 'URL too long');

      let path;
      try {
        path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      } catch {
        return reject(req, res, key, 400, 'Bad request');
      }
      if (/[\0\\]/.test(path)) return reject(req, res, key, 400, 'Bad request');
      if (base !== '/') {
        if (path === '/' || path === base.slice(0, -1))
          return send(req, res, 308, 'Moved', { Location: base });
        if (!path.startsWith(base)) return reject(req, res, key, 404, 'Not found');
        path = path.slice(base.length - 1);
      }
      if (path === '/' || path === '/index.html') {
        // A new nonce every time, so this response is never reused from a cache.
        const page = renderPage(site);
        res.writeHead(200, {
          ...page.headers,
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
          'Content-Length': page.body.length,
        });
        return res.end(req.method === 'HEAD' ? undefined : page.body);
      }
      const entry = site.entries.get(path);
      if (!entry) return reject(req, res, key, 404, 'Not found');

      const headers = {
        ...site.headers,
        'Content-Type': entry.type,
        'Cache-Control': entry.cache,
        ETag: entry.etag,
        Vary: 'Accept-Encoding',
      };
      const tags = String(req.headers['if-none-match'] ?? '')
        .split(',')
        .map((s) => s.trim().replace(/^W\//, ''));
      if (tags.includes(entry.etag) || tags.includes('*')) {
        res.writeHead(304, headers);
        return res.end();
      }
      const encoding = pickEncoding(req.headers['accept-encoding'], entry.variants);
      const body = encoding ? entry.variants[encoding] : entry.body;
      if (encoding) headers['Content-Encoding'] = encoding;
      headers['Content-Length'] = body.length;
      res.writeHead(200, headers);
      res.end(req.method === 'HEAD' ? undefined : body);
    },
  );

  server.maxConnections = maxConnections;
  server.maxHeadersCount = 64;
  server.maxRequestsPerSocket = 1000;
  server.timeout = 30_000;
  server.on('connection', (socket) => {
    const key = clientKey(socket.remoteAddress);
    const n = (connections.get(key) ?? 0) + 1;
    if (n > maxConnPerClient) {
      limiter.take(key);
      if (limiter.shouldLog(key)) log(`refused ${key}: more than ${maxConnPerClient} connections`);
      socket.destroy();
      return;
    }
    connections.set(key, n);
    socket.once('close', () => {
      const left = (connections.get(key) ?? 1) - 1;
      if (left > 0) connections.set(key, left);
      else connections.delete(key);
    });
  });
  server.on('clientError', (err, socket) => {
    if (!socket.writable || err.code === 'ECONNRESET') return socket.destroy();
    const status =
      err.code === 'HPE_HEADER_OVERFLOW'
        ? 431
        : err.code === 'ERR_HTTP_REQUEST_TIMEOUT'
          ? 408
          : 400;
    socket.end(
      `HTTP/1.1 ${status} ${status === 431 ? 'Request Header Fields Too Large' : status === 408 ? 'Request Timeout' : 'Bad Request'}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
    );
  });
  const sweeper = setInterval(() => limiter.sweep(), 60_000);
  sweeper.unref();
  server.on('close', () => clearInterval(sweeper));

  /** Re-reads the files (after a new build was copied in). */
  server.reload = () => {
    site = loadSite(root);
    return site.entries.size;
  };
  return server;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const env = process.env;
  const num = (v, d) => (v && Number.isFinite(Number(v)) ? Number(v) : d);
  const root = resolve(env.ROOT ?? 'dist');
  const host = env.HOST ?? '0.0.0.0';
  const port = num(env.PORT, 59500);
  const server = createGateWaveServer({
    root,
    basePath: env.BASE_PATH ?? '/',
    rate: num(env.RATE, 100),
    burst: num(env.BURST, 600),
    maxConnPerClient: num(env.MAX_CONN_PER_CLIENT, 128),
    maxConnections: num(env.MAX_CONN, 4096),
  });
  server.listen({ host, port, ipv6Only: false }, () =>
    console.log(
      `GateWave: serving ${root} at http://${host.includes(':') ? `[${host}]` : host}:${port}${env.BASE_PATH ?? '/'}`,
    ),
  );
  process.on('SIGHUP', () => {
    try {
      console.log(`GateWave: reloaded ${server.reload()} files`);
    } catch (e) {
      console.error(`GateWave: reload failed, still serving the previous files: ${e.message}`);
    }
  });
  const stop = () => {
    server.close(() => process.exit(0));
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

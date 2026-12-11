/** scripts/serve.mjs: the public web server's file handling, headers and limits. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { request as httpRequest } from 'node:http';
import { connect } from 'node:net';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, brotliDecompressSync } from 'node:zlib';
import {
  clientKey,
  contentSecurityPolicy,
  createGateWaveServer,
  RateLimiter,
} from '../../scripts/serve.mjs';

const THEME_SCRIPT = "document.documentElement.classList.add('light');";
const PAGE = `<!doctype html><html><head><meta charset="UTF-8" /><script>${THEME_SCRIPT}</script></head><body><div id="root"></div><script type="module" src="/assets/app-1234.js"></script></body></html>`;
const APP_JS = `export const answer = 42;\n${'console.log("GateWave");\n'.repeat(200)}`;

let root;
const servers = [];

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'gatewave-serve-'));
  mkdirSync(join(root, 'assets'));
  mkdirSync(join(root, '.vite'));
  mkdirSync(join(root, 'samples'));
  writeFileSync(join(root, 'index.html'), PAGE);
  writeFileSync(join(root, 'assets/app-1234.js'), APP_JS);
  writeFileSync(join(root, 'assets/app-1234.js.map'), '{"sources":["secret.js"]}');
  writeFileSync(join(root, '.vite/manifest.json'), '{}');
  writeFileSync(join(root, '.env'), 'TOKEN=secret');
  writeFileSync(join(root, 'samples/t.isc'), '1 1gat inpt 1 0\n');
});

afterAll(async () => {
  await Promise.all(servers.map((s) => new Promise((r) => s.close(r))));
  rmSync(root, { recursive: true, force: true });
});

/** Starts a server on a free port. */
async function start(opts = {}) {
  const server = createGateWaveServer({ root, log: () => {}, ...opts });
  servers.push(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server.address().port;
}

/** A raw request: the path is sent exactly as given, and the body is not decoded. */
function request(port, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      { host: '127.0.0.1', port, path, method, headers, agent: false },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () =>
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }),
        );
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}

describe('serve.mjs', () => {
  let port;
  beforeAll(async () => {
    port = await start();
  });

  it('serves the page with a fresh style nonce and the inline script allowed by hash', async () => {
    const a = await request(port, '/');
    const b = await request(port, '/index.html');
    expect(a.status).toBe(200);
    expect(a.headers['content-type']).toBe('text/html; charset=utf-8');
    const csp = a.headers['content-security-policy'];
    const hash = createHash('sha256').update(THEME_SCRIPT).digest('base64');
    expect(csp).toContain(`script-src 'self' 'sha256-${hash}'`);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
    const nonce = /'nonce-([^']+)'/.exec(csp)[1];
    expect(a.body.toString()).toContain(`<meta property="csp-nonce" nonce="${nonce}" />`);
    expect(b.headers['content-security-policy']).not.toContain(nonce);
    expect(a.headers.etag).toBeUndefined();
  });

  it('sends the security headers on every response, errors included', async () => {
    for (const path of ['/', '/assets/app-1234.js', '/missing']) {
      const { headers } = await request(port, path);
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['x-frame-options']).toBe('DENY');
      expect(headers['referrer-policy']).toBe('no-referrer');
      expect(headers['cross-origin-opener-policy']).toBe('same-origin');
      expect(headers['cross-origin-resource-policy']).toBe('same-origin');
      expect(headers['permissions-policy']).toContain('camera=()');
      expect(headers['content-security-policy']).toContain("object-src 'none'");
      expect(headers.server).toBeUndefined();
      expect(headers['x-powered-by']).toBeUndefined();
    }
  });

  it('compresses assets, caches them for a year and answers revalidation with 304', async () => {
    const br = await request(port, '/assets/app-1234.js', {
      headers: { 'accept-encoding': 'gzip, br' },
    });
    expect(br.headers['content-encoding']).toBe('br');
    expect(brotliDecompressSync(br.body).toString()).toBe(APP_JS);
    expect(br.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(br.headers.vary).toBe('Accept-Encoding');

    const gz = await request(port, '/assets/app-1234.js', {
      headers: { 'accept-encoding': 'gzip, br;q=0' },
    });
    expect(gz.headers['content-encoding']).toBe('gzip');
    expect(gunzipSync(gz.body).toString()).toBe(APP_JS);

    const plain = await request(port, '/assets/app-1234.js');
    expect(plain.headers['content-encoding']).toBeUndefined();
    expect(plain.body.toString()).toBe(APP_JS);
    expect(plain.headers['content-type']).toBe('text/javascript; charset=utf-8');

    const again = await request(port, '/assets/app-1234.js', {
      headers: { 'if-none-match': plain.headers.etag },
    });
    expect(again.status).toBe(304);
    expect(again.body.length).toBe(0);

    const sample = await request(port, '/samples/t.isc');
    expect(sample.headers['cache-control']).toBe('no-cache');
    expect(sample.headers['content-type']).toBe('text/plain; charset=utf-8');
  });

  it('serves nothing outside the build, and no dotfiles or source maps', async () => {
    const paths = [
      '/.env',
      '/.vite/manifest.json',
      '/assets/app-1234.js.map',
      '/../package.json',
      '/assets/../../package.json',
      '/%2e%2e/%2e%2e/etc/passwd',
      '/assets/%2e%2e%2f%2e%2e%2fpackage.json',
      '//etc/passwd',
      '/assets',
      '/assets/',
    ];
    for (const path of paths) {
      const res = await request(port, path);
      expect(res.status, path).toBe(404);
      expect(res.body.toString()).not.toMatch(/secret|TOKEN|root:/);
    }
    for (const path of ['/index.html%00', '/assets/%5c..%5cpackage.json', '/%E0%A4%A']) {
      expect((await request(port, path)).status, path).toBe(400);
    }
  });

  it('allows GET and HEAD only, and no request bodies or long URLs', async () => {
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'TRACE']) {
      const res = await request(port, '/', { method });
      expect(res.status, method).toBe(405);
      expect(res.headers.allow).toBe('GET, HEAD');
    }
    const head = await request(port, '/assets/app-1234.js', { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(Number(head.headers['content-length'])).toBe(Buffer.byteLength(APP_JS));
    expect(head.body.length).toBe(0);

    expect((await request(port, '/', { body: 'x', headers: { 'content-length': 1 } })).status).toBe(
      413,
    );
    expect((await request(port, `/${'a'.repeat(3000)}`)).status).toBe(414);
    const big = await request(port, '/', { headers: { 'x-big': 'a'.repeat(9000) } });
    expect(big.status).toBe(431);
  });

  it('limits the request rate per client', async () => {
    const limited = await start({ burst: 5, rate: 0.01 });
    const statuses = [];
    for (let i = 0; i < 8; i++) statuses.push((await request(limited, '/')).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429, 429, 429]);
    const res = await request(limited, '/');
    expect(res.headers['retry-after']).toBe('2');
  });

  it('limits open connections per client', async () => {
    const capped = await start({ maxConnPerClient: 2 });
    const sockets = await Promise.all(
      [0, 1, 2].map(
        () =>
          new Promise((resolve) => {
            const s = connect(capped, '127.0.0.1', () => resolve(s));
            s.gone = new Promise((r) => s.on('close', () => r(true)));
          }),
      ),
    );
    const closed = await Promise.all(
      sockets.map((s) => Promise.race([s.gone, new Promise((r) => setTimeout(r, 300, false))])),
    );
    expect(closed.filter(Boolean)).toHaveLength(1);
    sockets.forEach((s) => s.destroy());
  });

  it('serves under a base path', async () => {
    const sub = await start({ basePath: '/gate-wave/' });
    const top = await request(sub, '/');
    expect(top.status).toBe(308);
    expect(top.headers.location).toBe('/gate-wave/');
    expect((await request(sub, '/gate-wave/')).status).toBe(200);
    expect((await request(sub, '/gate-wave/assets/app-1234.js')).status).toBe(200);
    expect((await request(sub, '/assets/app-1234.js')).status).toBe(404);
  });
});

describe('serve.mjs helpers', () => {
  it('counts IPv4 clients by address and IPv6 clients by /64', () => {
    expect(clientKey('203.0.113.9')).toBe('203.0.113.9');
    expect(clientKey('::ffff:203.0.113.9')).toBe('203.0.113.9');
    expect(clientKey('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2::/64');
    expect(clientKey('2001:db8:1:2:bbbb:cccc:dddd:eeee')).toBe('2001:db8:1:2::/64');
    expect(clientKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(clientKey('::1')).toBe('0:0:0:0::/64');
  });

  it('refills tokens over time and forgets idle clients', () => {
    const limiter = new RateLimiter({ rate: 1, burst: 2 });
    expect([limiter.take('a', 0), limiter.take('a', 0), limiter.take('a', 0)]).toEqual([
      true,
      true,
      false,
    ]);
    expect(limiter.take('a', 1000)).toBe(true);
    limiter.sweep(10_000);
    expect(limiter.buckets.size).toBe(0);
  });

  it('writes a <meta> policy without frame-ancestors and with inline styles allowed', () => {
    const meta = contentSecurityPolicy(PAGE, { meta: true });
    expect(meta).not.toContain('frame-ancestors');
    expect(meta).toContain("style-src 'self' 'unsafe-inline'");
    expect(meta).toMatch(/script-src 'self' 'sha256-[^']+'$|script-src 'self' 'sha256-[^']+';/);
  });
});

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { contentSecurityPolicy } from './scripts/serve.mjs';

const DEFAULT_PORT = 59500;

/** Extra hostnames allowed to reach the dev/preview server (IP addresses and localhost always are). */
const parseAllowedHosts = (value = '') =>
  value
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

function gitSha() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
  } catch {
    return 'dev';
  }
}

/** The single-file build cannot fetch public/samples from file://, so the snapshot is embedded. */
function readSampleSnapshot() {
  const dir = fileURLToPath(new URL('./public/samples/', import.meta.url));
  const manifestPath = `${dir}manifest.json`;
  if (!existsSync(manifestPath)) return null;
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const files = {};
  for (const name of readdirSync(dir)) {
    if (name.endsWith('.isc')) files[name] = readFileSync(`${dir}${name}`, 'latin1');
  }
  return { manifest, files };
}

/** Swaps the favicon link for a data URI (the single-file build has no public/ folder). */
function inlineFavicon() {
  return {
    name: 'gatewave-inline-favicon',
    transformIndexHtml(html) {
      const svg = readFileSync(new URL('./public/favicon.svg', import.meta.url), 'utf8');
      const uri = `data:image/svg+xml,${encodeURIComponent(svg)}`;
      return html.replace(/href="[^"]*favicon\.svg"/, `href="${uri}"`);
    },
  };
}

/**
 * Puts the Content-Security-Policy into index.html as a <meta> tag, for hosts that cannot send
 * headers (GitHub Pages). scripts/serve.mjs also sends the stricter header version.
 */
function cspMeta() {
  return {
    name: 'gatewave-csp-meta',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) =>
        html.replace(
          /<meta charset="UTF-8" \/>/,
          (charset) =>
            `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(html, { meta: true })}" />`,
        ),
    },
  };
}

export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  const PORT = Number(process.env.PORT ?? DEFAULT_PORT);
  const allowedHosts = parseAllowedHosts(process.env.ALLOWED_HOSTS);
  const platform = single ? './src/platform/single' : './src/platform/web';
  return {
    base: single ? './' : (process.env.BASE_PATH ?? '/'),
    publicDir: single ? false : 'public',
    plugins: [
      react(),
      tailwindcss(),
      !single && cspMeta(),
      single && inlineFavicon(),
      single && viteSingleFile(),
    ].filter(Boolean),
    resolve: {
      alias: { '#platform': fileURLToPath(new URL(platform, import.meta.url)) },
    },
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      __GIT_SHA__: JSON.stringify(gitSha()),
      __SINGLE_FILE__: JSON.stringify(single),
      __SAMPLE_SNAPSHOT__: single ? JSON.stringify(readSampleSnapshot()) : 'null',
    },
    server: { host: '0.0.0.0', port: PORT, strictPort: true, allowedHosts },
    preview: { host: '0.0.0.0', port: PORT, strictPort: true, allowedHosts },
    // Classic worker in the single-file build: module workers from Blob URLs fail on file://.
    worker: { format: single ? 'iife' : 'es' },
    build: {
      target: 'es2022',
      sourcemap: process.env.SOURCEMAP === 'true',
      outDir: single ? 'dist-single' : (process.env.OUT_DIR ?? 'dist'),
      emptyOutDir: true,
      manifest: !single,
      chunkSizeWarningLimit: 1500,
    },
    test: {
      include: ['tests/**/*.test.js'],
      environment: 'node',
      testTimeout: 60000,
    },
  };
});

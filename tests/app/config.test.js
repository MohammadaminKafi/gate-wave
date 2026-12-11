import { describe, expect, test } from 'vitest';
import viteConfig from '../../vite.config.js';

const resolve = (mode, env = {}) => {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  try {
    return viteConfig({ mode, command: 'build' });
  } finally {
    process.env = saved;
  }
};

describe('vite config (spec §14.1)', () => {
  test('dev and preview listen on 0.0.0.0:59500 with a strict port', () => {
    const cfg = resolve('production');
    for (const server of [cfg.server, cfg.preview]) {
      expect(server.host).toBe('0.0.0.0');
      expect(server.port).toBe(59500);
      expect(server.strictPort).toBe(true);
      expect(Array.isArray(server.allowedHosts)).toBe(true);
    }
    expect(cfg.worker.format).toBe('es');
    expect(cfg.build.target).toBe('es2022');
    expect(cfg.base).toBe('/');
  });

  test('BASE_PATH sets the GitHub Pages sub-path; ALLOWED_HOSTS is parsed', () => {
    const cfg = resolve('production', {
      BASE_PATH: '/gate-wave/',
      ALLOWED_HOSTS: 'dev.example.com, other.test',
    });
    expect(cfg.base).toBe('/gate-wave/');
    expect(cfg.server.allowedHosts).toEqual(['dev.example.com', 'other.test']);
  });

  test('single-file mode uses relative URLs and its own output folder', () => {
    const cfg = resolve('single');
    expect(cfg.base).toBe('./');
    expect(cfg.build.outDir).toBe('dist-single');
    expect(cfg.publicDir).toBe(false);
  });
});

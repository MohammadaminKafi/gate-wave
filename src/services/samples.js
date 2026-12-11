/**
 * Built-in samples fetched live from the course repository (spec §9).
 *
 * Listing: cached listing (< 6 h) → GitHub Contents API → bundled snapshot manifest.
 * Content: cache (path + sha) → raw.githubusercontent.com → jsDelivr → bundled snapshot.
 * In-flight requests are shared, so React StrictMode double effects cost no extra API calls.
 */
import { FETCH_TIMEOUT_MS, LISTING_TTL_MS, SAMPLE_SOURCE, urls } from '../config/samples.js';
import { sampleStore } from './storage.js';
import { t } from '../i18n/en.js';

/** @typedef {'live'|'cached'|'snapshot'|'bundled'} SampleOrigin */
/** @typedef {{ name: string, size: number, sha: string|null }} SampleFile */

const inflight = new Map();
const share = (key, fn) => {
  if (!inflight.has(key)) {
    const p = fn().finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return inflight.get(key);
};

async function fetchWithTimeout(url, init = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    if (!res.ok) throw new Error(t.url.http(res.status));
    return res;
  } finally {
    clearTimeout(timer);
  }
}

const base = () => (typeof import.meta.env !== 'undefined' ? import.meta.env.BASE_URL : '/');
const embedded = () => (typeof __SAMPLE_SNAPSHOT__ !== 'undefined' ? __SAMPLE_SNAPSHOT__ : null);

/** The bundled snapshot (public/samples/manifest.json, or embedded in the single-file build). */
async function snapshotManifest() {
  const e = embedded();
  if (e) return e.manifest;
  const res = await fetchWithTimeout(`${base()}samples/manifest.json`);
  return res.json();
}

/**
 * @param {{ refresh?: boolean }} [opts]
 * @returns {Promise<{ files: SampleFile[], origin: SampleOrigin, fetchedAt: string|number|null, errors: string[] }>}
 */
export function listSamples({ refresh = false } = {}) {
  return share(`list:${refresh}`, async () => {
    const errors = [];
    const cacheKey = `listing:${SAMPLE_SOURCE.owner}/${SAMPLE_SOURCE.repo}@${SAMPLE_SOURCE.ref}/${SAMPLE_SOURCE.path}`;
    if (!refresh) {
      const cached = await sampleStore.get(cacheKey).catch(() => null);
      if (cached && Date.now() - cached.fetchedAt < LISTING_TTL_MS) {
        return { files: cached.files, origin: 'cached', fetchedAt: cached.fetchedAt, errors };
      }
    }
    try {
      const res = await fetchWithTimeout(urls.listing(), {
        headers: { Accept: 'application/vnd.github+json' },
      });
      const items = await res.json();
      const files = items
        .filter((x) => x.type === 'file' && x.name.toLowerCase().endsWith(SAMPLE_SOURCE.ext))
        .map((x) => ({ name: x.name, size: x.size, sha: x.sha }))
        .sort((a, b) => a.name.localeCompare(b.name));
      const fetchedAt = Date.now();
      await sampleStore.set(cacheKey, { files, fetchedAt }).catch(() => {});
      return { files, origin: 'live', fetchedAt, errors };
    } catch (e) {
      errors.push(`GitHub API: ${describeError(e)}`);
    }
    const manifest = await snapshotManifest();
    return {
      files: manifest.files.map((f) => ({ name: f.name, size: f.size, sha: f.sha })),
      origin: 'snapshot',
      fetchedAt: manifest.fetchedAt,
      errors,
    };
  });
}

/**
 * @param {SampleFile} file
 * @param {{ refresh?: boolean }} [opts]
 * @returns {Promise<{ name: string, text: string, origin: SampleOrigin, url: string, errors: string[] }>}
 */
export function loadSample(file, { refresh = false } = {}) {
  return share(`file:${file.name}:${file.sha}:${refresh}`, async () => {
    const errors = [];
    const key = `file:${SAMPLE_SOURCE.path}/${file.name}@${file.sha ?? 'unknown'}`;
    if (!refresh && file.sha) {
      const cached = await sampleStore.get(key).catch(() => null);
      if (cached)
        return {
          name: file.name,
          text: cached,
          origin: 'cached',
          url: urls.raw(file.name),
          errors,
        };
    }
    for (const [label, url] of [
      ['raw.githubusercontent.com', urls.raw(file.name)],
      ['jsDelivr', urls.cdn(file.name)],
    ]) {
      try {
        const text = await (await fetchWithTimeout(url)).text();
        if (file.sha) await sampleStore.set(key, text).catch(() => {});
        return { name: file.name, text, origin: 'live', url, errors };
      } catch (e) {
        errors.push(`${label}: ${describeError(e)}`);
      }
    }
    const e = embedded();
    if (e?.files?.[file.name] != null) {
      return {
        name: file.name,
        text: e.files[file.name],
        origin: 'snapshot',
        url: 'embedded',
        errors,
      };
    }
    const url = `${base()}samples/${file.name}`;
    const text = await (await fetchWithTimeout(url)).text();
    return { name: file.name, text, origin: 'snapshot', url, errors };
  });
}

/** Loads a course sample by name ("t" or "t.isc"), using the listing for its sha. */
export async function loadSampleByName(name) {
  const fileName = name.endsWith(SAMPLE_SOURCE.ext) ? name : `${name}${SAMPLE_SOURCE.ext}`;
  const { files } = await listSamples();
  const file = files.find((f) => f.name.toLowerCase() === fileName.toLowerCase());
  if (!file) throw new Error(t.samples.notFound(fileName));
  return loadSample(file);
}

/** @param {unknown} e */
function describeError(e) {
  if (e instanceof DOMException && e.name === 'AbortError') return 'timed out';
  if (e instanceof TypeError) return 'unreachable or blocked';
  return e instanceof Error ? e.message : String(e);
}

/**
 * The course benchmark circuits, shipped with the app (src/assets/samples/, copied from the
 * course repository by `npm run sync-samples`). Nothing is fetched at run time.
 */
import manifest from '../assets/samples/manifest.json';
import { SAMPLE_SOURCE } from '../config/samples.js';
import { t } from '../i18n/en.js';

const texts = import.meta.glob('../assets/samples/*.isc', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** @typedef {{ name: string, size: number, text: string }} Sample */

/** @type {Sample[]} sorted by name */
export const COURSE_SAMPLES = Object.entries(texts)
  .map(([path, text]) => ({ name: path.slice(path.lastIndexOf('/') + 1), size: text.length, text }))
  .sort((a, b) => a.name.localeCompare(b.name));

/** When the copies were taken from the course repository (ISO date), or null. */
export const SAMPLES_COPIED_AT = manifest.fetchedAt ?? null;

/** Provenance label stored with a loaded sample (and in sessions). */
export const sampleSource = (name) => `github:${SAMPLE_SOURCE.path}/${name}`;

/** A course sample by name ("t" or "t.isc", any case). Throws when there is none. */
export function findSample(name) {
  const fileName = name.toLowerCase().endsWith(SAMPLE_SOURCE.ext)
    ? name
    : `${name}${SAMPLE_SOURCE.ext}`;
  const sample = COURSE_SAMPLES.find((f) => f.name.toLowerCase() === fileName.toLowerCase());
  if (!sample) throw new Error(t.samples.notFound(fileName));
  return sample;
}

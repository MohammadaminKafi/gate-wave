/**
 * Where the built-in samples come from (spec §9). Point this at another repository or folder
 * (for example for Phase 2 files) and run `npm run sync-samples`.
 */
export const SAMPLE_SOURCE = Object.freeze({
  owner: 'nassibehgolizadeh',
  repo: 'Test_Project_2025',
  ref: 'main',
  path: 'ProjectFiles',
  ext: '.isc',
});

/** The listing expires after 6 hours; Refresh bypasses the cache. */
export const LISTING_TTL_MS = 6 * 60 * 60 * 1000;
export const FETCH_TIMEOUT_MS = 8000;

export const urls = {
  listing: ({ owner, repo, path, ref } = SAMPLE_SOURCE) =>
    `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`,
  raw: (file, { owner, repo, path, ref } = SAMPLE_SOURCE) =>
    `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path}/${file}`,
  cdn: (file, { owner, repo, path, ref } = SAMPLE_SOURCE) =>
    `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${ref}/${path}/${file}`,
  github: (file, { owner, repo, path, ref } = SAMPLE_SOURCE) =>
    `https://github.com/${owner}/${repo}/blob/${ref}/${path}/${file}`,
};

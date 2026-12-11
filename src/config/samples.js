/**
 * Where `npm run sync-samples` copies the course samples from (into src/assets/samples/). Point
 * this at another repository or folder, for example for Phase 2 files, and run the script again.
 */
export const SAMPLE_SOURCE = Object.freeze({
  owner: 'nassibehgolizadeh',
  repo: 'Test_Project_2025',
  ref: 'main',
  path: 'ProjectFiles',
  ext: '.isc',
});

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

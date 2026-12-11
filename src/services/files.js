/** File import/export helpers (spec §10). */

export const LARGE_FILE_BYTES = 20 * 1024 * 1024;

/** @param {number} n */
export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Reads an uploaded or dropped file as text. @param {File|Blob} file */
export async function readFileText(file) {
  return file.text();
}

/**
 * What a text file is, by content (spec §10): a session, a circuit (has inpt lines) or a
 * stimulus (has an "Input:" header). Falls back to the extension.
 * @param {string} text @param {string} [name]
 * @returns {'session'|'circuit'|'stimulus'|'unknown'}
 */
export function detectKind(text, name = '') {
  const head = text.slice(0, 64 * 1024);
  if (/^\s*\{/.test(head) && /"app"\s*:\s*"gatewave"/.test(head)) return 'session';
  if (/^\s*\d+\s+\S+\s+(inpt|input)\b/im.test(head)) return 'circuit';
  const first = head
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('#') && !l.startsWith('//'));
  if (first && /^inputs?:/i.test(first)) return 'stimulus';
  const ext = name.toLowerCase().split('.').pop();
  if (ext === 'isc') return 'circuit';
  if (['vec', 'stim', 'pat'].includes(ext ?? '')) return 'stimulus';
  if (name.toLowerCase().endsWith('.gatewave.json')) return 'session';
  return 'unknown';
}

/** Turns a github.com "blob" link into its raw.githubusercontent.com address. @param {string} url */
export function toRawUrl(url) {
  const m = /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(url.trim());
  return m ? `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}` : url.trim();
}

/** Downloads text from a URL with a readable error message. @param {string} url */
export async function fetchText(url) {
  const target = toRawUrl(url);
  let res;
  try {
    res = await fetch(target, { signal: AbortSignal.timeout(15000) });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'TimeoutError')
      throw new Error('The server did not answer within 15 seconds.', { cause: e });
    throw new Error(
      'The file could not be fetched. The server may be unreachable, or it does not allow other sites to read the file (CORS). Download it and drop it here instead.',
      { cause: e },
    );
  }
  if (!res.ok) throw new Error(`The server answered HTTP ${res.status}.`);
  const name = decodeURIComponent(new URL(target).pathname.split('/').pop() || 'download.txt');
  return { name, text: await res.text(), url: target };
}

/**
 * Saves bytes or text as a file download.
 * @param {Uint8Array|ArrayBuffer|string|Blob} data @param {string} fileName @param {string} [mime]
 */
export function downloadFile(data, fileName, mime = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Clipboard writes need a secure context (not available on http://<ip>:59500). */
export const canUseClipboard = () =>
  typeof navigator !== 'undefined' && !!navigator.clipboard && window.isSecureContext;

/** Unique ids without crypto.randomUUID (unavailable over plain HTTP). */
let counter = 0;
export const uid = (prefix = 'id') =>
  `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`;

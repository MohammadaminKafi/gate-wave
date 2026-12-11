// @ts-check
/**
 * Parser for the course `.isc` dialect and classic ISCAS-85 `.isc` (spec §6.1).
 *
 * The parser is tolerant: it never throws on malformed input. Problems become diagnostics,
 * and `circuit` is null whenever an error was found.
 */
import { ISC_KEYWORDS } from './logic.js';
import { DiagnosticCollector } from './diagnostics.js';
import { buildCircuit } from './circuit.js';

const UINT = /^\d+$/;
const FAULT = /^>sa([01])$/i;

/** Header statistic lines of the MCNC comment block, with the label used in W03 messages. */
const HEADER_FIELDS = [
  {
    key: 'lines',
    label: 'total number of lines',
    re: /total number of lines in the netlist\D*(\d+)/i,
  },
  { key: 'pi', label: 'primary inputs', re: /lines from primary input\s+gates\D*(\d+)/i },
  { key: 'po', label: 'primary outputs', re: /lines from primary output\s+gates\D*(\d+)/i },
  {
    key: 'interior',
    label: 'interior gate outputs',
    re: /lines from interior gate outputs\D*(\d+)/i,
  },
  { key: 'maxFanin', label: 'max fanin', re: /max_fanin\s*=\s*(\d+)/i },
  { key: 'maxFanout', label: 'max fanout', re: /max_fanout\s*=\s*(\d+)/i },
];
const STEMS_RE = /lines from\s*\*\*\s*(\d+)\s*\*\*\s*fanout stems\D*(\d+)/i;
const NAME_RE = /^\s*circuit\s*:\s*(.*?)\s*$/i;

/**
 * @typedef {object} RawNode
 * @property {number} address
 * @property {string} name
 * @property {string} keyword    type keyword as written
 * @property {string|null} type  'PI' | 'NOT' | … | 'FROM' | null (unknown keyword)
 * @property {number[]} counts   integer count columns as written
 * @property {number} faults     bit 1 = >sa0, bit 2 = >sa1
 * @property {number[]} fanin    fanin addresses
 * @property {number[]} faninLines source line of each fanin address
 * @property {string|null} fromName stem name of a `from` line
 * @property {number} line
 */

/** @param {string} fileName */
const baseName = (fileName) =>
  String(fileName ?? '')
    .replace(/^.*[\\/]/, '')
    .replace(/\.[^.]*$/, '') || 'circuit';

/**
 * Parses `.isc` text.
 * @param {string} text
 * @param {{ fileName?: string }} [options]
 */
export function parseIsc(text, { fileName = 'circuit.isc' } = {}) {
  const dc = new DiagnosticCollector();
  const src = String(text ?? '').replace(/\r\n?/g, '\n');
  const lines = src.split('\n');

  /** @type {RawNode[]} */
  const nodes = [];
  /** @type {Record<string, { value: number, line: number }>} */
  const header = {};
  let headerName = null;
  /** @type {RawNode | { sink: true } | null} */
  let current = null;

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const raw = lines[i];
    const star = raw.indexOf('*');
    const code = (star >= 0 ? raw.slice(0, star) : raw).trim();
    if (star >= 0 && code === '') {
      readHeaderComment(raw.slice(star + 1), lineNo);
      continue;
    }
    if (code === '') continue;
    const tok = code.split(/\s+/);

    if (tok.every((x) => UINT.test(x))) {
      if (current && 'sink' in current) continue;
      if (!current) {
        dc.add('ISC-E07', lineNo, 'Fanin list without a gate line before it.');
        current = { sink: true };
        continue;
      }
      if (current.type === 'PI' || current.type === 'FROM') {
        dc.add(
          'ISC-E07',
          lineNo,
          `Integer-only line after ${current.type === 'PI' ? 'primary input' : 'branch'} ${current.address}: only gates have fanin lists (is a gate type misspelled?).`,
        );
        current = { sink: true };
        continue;
      }
      for (const x of tok) {
        current.fanin.push(Number(x));
        current.faninLines.push(lineNo);
      }
      continue;
    }

    if (tok.length >= 3 && UINT.test(tok[0])) {
      const keyword = tok[2];
      const type = ISC_KEYWORDS[keyword.toLowerCase()] ?? null;
      /** @type {RawNode} */
      const node = {
        address: Number(tok[0]),
        name: tok[1],
        keyword,
        type,
        counts: [],
        faults: 0,
        fanin: [],
        faninLines: [],
        fromName: null,
        line: lineNo,
      };
      if (type === null) {
        dc.add('ISC-E01', lineNo, `Unknown gate type "${keyword}" for node ${tok[0]}.`);
        nodes.push(node);
        current = node;
        continue;
      }
      let rest = tok.slice(3);
      if (type === 'FROM') {
        if (rest.length === 0) {
          dc.add('ISC-E07', lineNo, `Branch ${tok[0]} does not name its stem ("from <stem>").`);
          current = { sink: true };
          continue;
        }
        node.fromName = rest[0];
        rest = rest.slice(1);
      } else {
        while (rest.length && UINT.test(rest[0])) node.counts.push(Number(rest.shift()));
      }
      const bad = rest.find((x) => !FAULT.test(x));
      if (bad !== undefined) {
        dc.add('ISC-E07', lineNo, `Unexpected token "${bad}" on the line of node ${tok[0]}.`);
        current = { sink: true };
        continue;
      }
      for (const x of rest)
        node.faults |= /** @type {RegExpExecArray} */ (FAULT.exec(x))[1] === '0' ? 1 : 2;
      nodes.push(node);
      current = node;
      continue;
    }

    dc.add(
      'ISC-E07',
      lineNo,
      tok.length >= 3
        ? `Line does not start with an integer address: "${code.slice(0, 60)}".`
        : `Cannot read this line: "${code.slice(0, 60)}".`,
    );
    current = { sink: true };
  }

  /** @param {string} comment @param {number} lineNo */
  function readHeaderComment(comment, lineNo) {
    const m = NAME_RE.exec(comment);
    if (m && m[1] && headerName === null) {
      headerName = m[1];
      return;
    }
    const s = STEMS_RE.exec(comment);
    if (s) {
      header.stems = { value: Number(s[1]), line: lineNo };
      header.branches = { value: Number(s[2]), line: lineNo };
    }
    for (const f of HEADER_FIELDS) {
      const r = f.re.exec(comment);
      if (r) header[f.key] = { value: Number(r[1]), line: lineNo };
    }
  }

  const name = headerName || baseName(fileName);
  const info = {
    name,
    fileName,
    nodeLines: nodes.length,
    pis: nodes.filter((n) => n.type === 'PI').length,
    gates: nodes.filter((n) => n.type && n.type !== 'PI' && n.type !== 'FROM').length,
    fromLines: nodes.filter((n) => n.type === 'FROM').length,
  };

  // ---- structural checks -------------------------------------------------------------------
  if (nodes.length === 0) {
    dc.add('ISC-E06', null, 'The file contains no node lines.');
    return { circuit: null, diagnostics: dc.list(), info };
  }

  /** @type {Map<number, RawNode>} */
  const byAddress = new Map();
  for (const n of nodes) {
    const first = byAddress.get(n.address);
    if (first) {
      dc.add('ISC-E03', n.line, `Address ${n.address} is already used on line ${first.line}.`);
    } else {
      byAddress.set(n.address, n);
    }
  }
  if (info.pis === 0) dc.add('ISC-E06', null, 'The circuit has no primary inputs (inpt lines).');

  for (const n of nodes) {
    if (!n.type || n.type === 'PI' || n.type === 'FROM') continue;
    if (n.fanin.length === 0) {
      dc.add('ISC-E04', n.line, `Gate ${n.address} (${n.keyword}) has no fanin list.`);
    } else if ((n.type === 'NOT' || n.type === 'BUF') && n.fanin.length !== 1) {
      dc.add(
        'ISC-E04',
        n.line,
        `${n.type} gate ${n.address} has ${n.fanin.length} fanins; it needs exactly 1.`,
      );
    }
    n.fanin.forEach((a, k) => {
      if (!byAddress.has(a)) {
        dc.add(
          'ISC-E02',
          n.faninLines[k],
          `Gate ${n.address} reads address ${a}, which is not defined.`,
        );
      }
    });
  }

  /** Resolves `from` lines to their root stem (PI or gate). */
  /** @type {Map<RawNode, RawNode>} */
  const fromRoot = new Map();
  /** @type {Map<string, RawNode>} */
  const byName = new Map();
  /** @type {Map<string, RawNode>} */
  const byNameLower = new Map();
  for (const n of nodes) {
    if (!byName.has(n.name)) byName.set(n.name, n);
    const lower = n.name.toLowerCase();
    if (!byNameLower.has(lower)) byNameLower.set(lower, n);
  }
  for (const n of nodes) {
    if (n.type !== 'FROM') continue;
    /** @type {RawNode | undefined} */
    let node = n;
    const seen = new Set();
    while (node && node.type === 'FROM' && !seen.has(node)) {
      seen.add(node);
      const ref = /** @type {string} */ (node.fromName);
      node =
        byName.get(ref) ??
        byNameLower.get(ref.toLowerCase()) ??
        (UINT.test(ref) ? byAddress.get(Number(ref)) : undefined);
    }
    if (!node || node.type === 'FROM') {
      dc.add(
        'ISC-E02',
        n.line,
        `Branch ${n.address} refers to stem "${n.fromName}", which is not defined.`,
      );
    } else if (node.type !== null) {
      fromRoot.set(n, node);
    }
  }

  if (dc.hasErrors()) return { circuit: null, diagnostics: dc.list(), info };

  const circuit = buildCircuit({ nodes, byAddress, fromRoot, name, fileName, header }, dc);
  return { circuit, diagnostics: dc.list(), info };
}

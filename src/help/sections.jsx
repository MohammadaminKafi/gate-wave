/* Help page content (spec §8.5). Truth tables and the worked example are computed with the
   engine, so the documentation cannot drift from the code. */
import { Kbd } from '@heroui/react';
import { Link as RouterLink } from 'react-router';
import { evaluate, DEFAULT_DELAYS } from '../engine/logic.js';
import { parseIsc } from '../engine/iscParser.js';
import { parseStimulus } from '../engine/stimulusParser.js';
import { simulateGateDelay } from '../engine/eventSim.js';
import { DIAGNOSTIC_CODES } from '../engine/diagnostics.js';
import { ValueBadge } from '../components/common/ValueBadge.jsx';
import { modKey } from '../hooks/useShortcuts.js';
import { APP, COURSE, LINKS } from '../config/course.js';

const P = ({ children }) => <p className="leading-relaxed">{children}</p>;
const Code = ({ children }) => (
  <pre className="overflow-x-auto rounded-lg border border-separator bg-surface-secondary p-3 font-mono text-xs leading-5">
    {children}
  </pre>
);
const C = ({ children }) => (
  <code className="rounded bg-surface-secondary px-1 font-mono text-[0.9em]">{children}</code>
);
const H = ({ children }) => <h4 className="mt-2 font-semibold">{children}</h4>;

function Grid({ head, rows, caption }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        {caption && <caption className="pb-1 text-start text-xs text-muted">{caption}</caption>}
        <thead>
          <tr>
            {head.map((h, i) => (
              <th
                key={i}
                scope="col"
                className="border-b border-separator px-2 py-1 text-start font-medium"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-separator last:border-0">
              {r.map((c, j) =>
                j === 0 ? (
                  <th key={j} scope="row" className="px-2 py-1 text-start font-medium">
                    {c}
                  </th>
                ) : (
                  <td key={j} className="px-2 py-1">
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const VALUES = [0, 1, 2, 3];
function TruthTable({ type }) {
  return (
    <Grid
      caption={`${type}: rows are input a, columns input b`}
      head={[type, ...VALUES.map((v) => <ValueBadge key={v} value={v} />)]}
      rows={VALUES.map((a) => [
        <ValueBadge key="a" value={a} />,
        ...VALUES.map((b) => <ValueBadge key={b} value={evaluate(type, [a, b])} />),
      ])}
    />
  );
}

// Circuit t from the course repository (spec Appendix A), used by the worked example.
const T_ISC = `*  Circuit: t
    1     1gat inpt    1   0      >sa1
    2     2gat inpt    1   2 >sa0 >sa1
    3     3gat inpt    1   2 >sa0 >sa1
    4     4gat inpt    1   0      >sa1
    5     5gat inpt    1   0      >sa1
    6     6gat inv     1   1      >sa1
     3
    7     7gat inv     1   1      >sa1
     4
    8     8gat or      2   2 >sa0 >sa1
     6     7
    9     9gat and     2   1      >sa1
     1     3
   10    10gat and     2   1      >sa1
     2     8
   11    11gat or      2   0 >sa0 >sa1
     9    10
   12    12gat or      2   1      >sa1
     2     5
   13    13gat and     2   0 >sa0 >sa1
     8    12`;

function TraceByTime({ times }) {
  const { circuit } = parseIsc(T_ISC, { fileName: 't.isc' });
  const { stimulus } = parseStimulus(
    `Input: 3 1 5 2 4 time\n10110 ${times[0]}\n01001 ${times[1]}`,
    circuit,
  );
  const r = simulateGateDelay(circuit, stimulus);
  const groups = new Map();
  for (let i = 0; i < r.trace.length; i++) {
    const t = r.trace.time[i];
    if (!groups.has(t)) groups.set(t, []);
    groups.get(t).push(i);
  }
  return (
    <Grid
      caption={`Times ${times[0]} and ${times[1]}: ${r.trace.length} changes, settled at t = ${r.settleTime}`}
      head={['Time', 'Changes (net: old → new)']}
      rows={[...groups].map(([t, rows]) => [
        t,
        <span key="c" className="flex flex-wrap gap-x-3 gap-y-1">
          {rows.map((i) => (
            <span key={i} className="inline-flex items-center gap-1">
              <span className="font-mono">{circuit.names[r.trace.net[i]]}:</span>
              <ValueBadge value={r.trace.old[i]} />→<ValueBadge value={r.trace.new[i]} />
            </span>
          ))}
        </span>,
      ])}
    />
  );
}

export const SECTIONS = [
  {
    id: 'quick-start',
    title: 'Quick start',
    Body: () => (
      <>
        <ol className="list-decimal space-y-1 ps-5">
          <li>
            Open the{' '}
            <RouterLink className="underline" to="/simulate">
              Simulator
            </RouterLink>{' '}
            and load a circuit: drop a <C>.isc</C> file, paste it, give a URL, or pick a course
            sample.
          </li>
          <li>
            Load or generate an input waveform (or test patterns). The PDF example for circuit t is
            one click away.
          </li>
          <li>
            Choose <strong>True value</strong>, <strong>Gate delay</strong> or <strong>Both</strong>{' '}
            and press Run (<Kbd>{modKey()}+Enter</Kbd>).
          </li>
          <li>
            Explore the Summary, Net values, Time trace and Waveforms tabs, then export what you
            need.
          </li>
        </ol>
        <P>
          Shortcut:{' '}
          <RouterLink
            className="underline"
            to="/simulate?sample=t&stimulus=pdf&patterns=pdf-spaced&mode=both&run=1"
          >
            run circuit t with both course stimuli
          </RouterLink>
          . Everything runs in your browser; files never leave it.
        </P>
      </>
    ),
  },
  {
    id: 'isc-format',
    title: 'The .isc circuit format',
    Body: () => (
      <>
        <P>
          A node line is <C>{'<address> <name> <type> <counts…> [>sa0 >sa1]'}</C>. A gate&apos;s
          fanin addresses are on the integer-only line(s) that follow it. Lines whose first
          non-blank character is <C>*</C> are comments; a header line <C>Circuit: name</C> names the
          circuit.
        </P>
        <Code>{T_ISC.split('\n').slice(0, 12).join('\n')}</Code>
        <P>
          Type keywords (any case): <C>inpt/input</C>, <C>inv/not</C>, <C>buff/buf</C>, <C>and</C>,{' '}
          <C>nand</C>, <C>or</C>, <C>nor</C>, <C>xor</C>, <C>xnor</C>, and in classic ISCAS-85 files{' '}
          <C>from</C> for an explicit fanout branch (<C>8 8fan from 3gat</C>). Gates may have any
          number of inputs; nodes may appear in any order.
        </P>
        <H>Quirks of the course files</H>
        <ul className="list-disc space-y-1 ps-5">
          <li>CRLF line endings and no final newline: both are accepted.</li>
          <li>
            The fanout count column is unreliable (for example in t, nets 1, 4 and 5 say 0 but each
            feeds a gate). GateWave derives fanout from the fanin lists and reports the difference
            as warning ISC-W01.
          </li>
          <li>
            Header statistics can disagree with the connections (b1 claims 4 POs; the connections
            give 3). They are reported as ISC-W03 and otherwise ignored.
          </li>
          <li>
            The count columns are <C>fanin fanout</C> in the course files and <C>fanout fanin</C> in
            ISCAS-85; GateWave detects the order per file and never uses the counts to read fanins.
          </li>
          <li>
            Fault annotations (<C>&gt;sa0 &gt;sa1</C>) are kept for Phase 2 and ignored by the
            simulators.
          </li>
        </ul>
        <H>Diagnostics</H>
        <Grid
          head={['Code', 'Severity', 'Meaning']}
          rows={Object.entries(DIAGNOSTIC_CODES)
            .filter(([c]) => c.startsWith('ISC'))
            .map(([c, d]) => [<C key="c">{c}</C>, d.severity, d.title])}
        />
      </>
    ),
  },
  {
    id: 'stimulus-format',
    title: 'Stimulus files (waveform and test patterns)',
    Body: () => (
      <>
        <P>
          Both files share one format: a header listing the primary inputs, then one vector per
          line.
        </P>
        <Code>{'Input: 3 1 5 2 4   time\n10110              0\n01001              1'}</Code>
        <ul className="list-disc space-y-1 ps-5">
          <li>
            <C>Input:</C> and <C>time</C> are optional. Identifiers are addresses (<C>3</C>) or
            names (<C>3gat</C>).
          </li>
          <li>
            The k-th value goes to the k-th identifier <strong>of the header</strong>, not to the
            k-th input of the circuit.
          </li>
          <li>
            A vector is a run of values (<C>10110</C>) or values separated by spaces (
            <C>1 0 1 1 0</C>). Values: 0, 1, U or X (unknown), Z (high impedance).
          </li>
          <li>
            Times are strictly increasing integers in gate-delay units; either every row has one or
            none does.
          </li>
          <li>
            Without times, gate-delay simulation applies row k at k · Δ with Δ = critical delay + 1,
            so each vector settles (adjustable in Settings).
          </li>
          <li>
            Inputs missing from the header stay U (warning). Lines starting with # or // are
            comments.
          </li>
        </ul>
        <Grid
          head={['Code', 'Severity', 'Meaning']}
          rows={Object.entries(DIAGNOSTIC_CODES)
            .filter(([c]) => c.startsWith('STM'))
            .map(([c, d]) => [<C key="c">{c}</C>, d.severity, d.title])}
        />
      </>
    ),
  },
  {
    id: 'logic',
    title: 'Logic values and truth tables',
    Body: () => (
      <>
        <P>
          Four values: <ValueBadge value={0} /> <ValueBadge value={1} /> <ValueBadge value={2} />{' '}
          (unknown) <ValueBadge value={3} /> (high impedance). Every net starts at U. At a gate
          input Z reads as U, as in Verilog gate primitives and IEEE 1164; gates never output Z.
        </P>
        <ul className="list-disc space-y-1 ps-5">
          <li>AND: any 0 gives 0; otherwise any U/Z gives U; otherwise 1. NAND is NOT(AND).</li>
          <li>OR: any 1 gives 1; otherwise any U/Z gives U; otherwise 0. NOR is NOT(OR).</li>
          <li>XOR: any U/Z gives U; otherwise the parity of the 1s. XNOR is NOT(XOR).</li>
          <li>NOT and BUF map U and Z to U.</li>
        </ul>
        <div className="flex flex-wrap gap-6">
          <TruthTable type="AND" />
          <TruthTable type="OR" />
          <TruthTable type="XOR" />
        </div>
      </>
    ),
  },
  {
    id: 'delays',
    title: 'Gate delays',
    Body: () => (
      <>
        <P>
          Default delays (course table), editable in Settings; exports record non-default values.
        </P>
        <Grid
          head={['Gate', 'Delay']}
          rows={[
            ['NOT / INV', DEFAULT_DELAYS.NOT],
            ['BUF, AND, NAND, OR, NOR', DEFAULT_DELAYS.AND],
            ['XOR, XNOR', DEFAULT_DELAYS.XOR],
            ['PI, fanout branch (wire)', 0],
          ]}
        />
        <P>
          The critical delay is the longest input-to-output path with these delays (7 for t: 4 → 7 →
          8 → 10 → 11 = 1 + 2 + 2 + 2).
        </P>
      </>
    ),
  },
  {
    id: 'true-value',
    title: 'True-value algorithm',
    Body: () => (
      <>
        <P>
          Each vector is evaluated on its own with zero delay. Gates are put in topological order
          once (Kahn&apos;s algorithm; levels from the inputs), then for every row:
        </P>
        <Code>{`every net ← U
apply the row's values to the PIs (and copy them to their branches)
for each gate g in topological order:
    out(g) ← eval(type(g), its input pins)
    copy out(g) to the branches of out(g)
report every net and the PO vector`}</Code>
        <P>
          Cost: rows × (nets + pins). Very large results are recomputed on demand instead of being
          stored.
        </P>
      </>
    ),
  },
  {
    id: 'event-driven',
    title: 'Event-driven gate-delay algorithm',
    Body: () => (
      <>
        <P>
          A change is an event <C>(time, seq, net, value)</C> in a binary min-heap ordered by time,
          then by the insertion counter <C>seq</C> (deterministic ties). Each stimulus row becomes
          PI events at its time. Then, per time step:
        </P>
        <Code>{`pop every event at time t
phase 1: apply all of them (record each real change, copy to branches),
         collecting the gates that read a changed net
phase 2: evaluate each collected gate once on the new values and
         schedule its output at t + delay(gate)`}</Code>
        <ul className="list-disc space-y-1 ps-5">
          <li>
            <strong>Transport delay</strong>: a scheduled event is never cancelled, so pulses
            shorter than a gate delay still propagate.
          </li>
          <li>
            <strong>Simultaneous changes</strong>: every change at time t is applied before any gate
            is evaluated, so the result does not depend on event order.
          </li>
          <li>Events that cannot change a net are skipped; this never changes the trace.</li>
          <li>
            A vector <strong>did not settle</strong> when changes it caused are still pending when
            the next vector arrives.
          </li>
        </ul>
        <H>Worked example: circuit t</H>
        <P>
          With the PDF times (0 and 1) the first vector never settles; the outputs go from U
          straight to 0.
        </P>
        <TraceByTime times={[0, 1]} />
        <P>
          Spaced at 0 and 10, the first vector settles at t = 7 (the critical delay) and the second
          at t = 14. At t = 11 nets 6 and 7, both inputs of OR gate 8, switch together; two-phase
          handling gives no event on net 8 (an event-by-event simulator could show a zero-width
          glitch there).
        </P>
        <TraceByTime times={[0, 10]} />
      </>
    ),
  },
  {
    id: 'branches',
    title: 'Fanout branch naming',
    Body: () => (
      <>
        <P>
          A net that drives two or more gate pins is a <strong>stem</strong>; each pin gets its own
          branch net named <C>{'<stem>_<k>'}</C>. Gates are scanned in file order and each
          gate&apos;s pins left to right; every pin fed by a stem takes the stem&apos;s next k. In
          t: 2_1 → gate 10, 2_2 → 12, 3_1 → 6, 3_2 → 9, 8_1 → 10, 8_2 → 13.
        </P>
        <P>
          Branches are zero-delay wires that always equal their stem; they follow their stem in
          every report and can be hidden in the trace. ISCAS-85 <C>from</C> branches are renamed the
          same way and keep their address and name as aliases (search finds either).
        </P>
      </>
    ),
  },
  {
    id: 'import-export',
    title: 'Import and export formats',
    Body: () => (
      <>
        <P>
          Import by upload, drag-and-drop (several files at once go to the right slots), paste, URL,
          a course sample or a session file (<C>*.gatewave.json</C>).
        </P>
        <Grid
          head={['Export', 'Format', 'Content']}
          rows={[
            ['True-value report', '.txt', 'every net for every vector'],
            ['True-value matrix', '.csv', 'nets × vectors, PI and PO marked'],
            ['Time trace', '.txt / .csv', 'time, net, old value, new value'],
            ['Waveform', '.vcd', 'Value Change Dump (U as x, Z as z); opens in GTKWave or Surfer'],
            ['Waveform image', '.svg / .png', 'the current waveform view'],
            ['Full results', '.json', 'machine-readable results with the settings used'],
            ['Session', '.gatewave.json', 'inputs and settings'],
            ['Report pack', '.zip', 'all of the above for every loaded stimulus, plus a README'],
          ]}
        />
        <P>
          File names follow <C>{'<circuit>_<stimulus>_<mode>_<YYYYMMDD-HHmm>.<ext>'}</C>. The same
          inputs and settings give byte-identical files. The command-line tool (<C>npm run sim</C>)
          writes the same report pack.
        </P>
      </>
    ),
  },
  {
    id: 'settings',
    title: 'Settings',
    Body: () => (
      <ul className="list-disc space-y-1 ps-5">
        <li>Delay table (whole numbers ≥ 1), with Reset to course defaults.</li>
        <li>Automatic spacing Δ for rows without times (default: critical delay + 1).</li>
        <li>Initial state: every net U (default), or the steady state of the first vector.</li>
        <li>
          Include branches in the trace; event and trace-row limits (a run that hits one stops with
          partial results).
        </li>
        <li>
          Rows per page and theme. Settings are kept in this browser; Clear all local data removes
          everything.
        </li>
      </ul>
    ),
  },
  {
    id: 'shortcuts',
    title: 'Keyboard shortcuts',
    Body: () => (
      <Grid
        head={['Keys', 'Action']}
        rows={[
          [<Kbd key="k">{modKey()}+Enter</Kbd>, 'Run'],
          [<Kbd key="k">Esc</Kbd>, 'Cancel a running simulation'],
          [<Kbd key="k">{modKey()}+O</Kbd>, 'Open a circuit file'],
          [<Kbd key="k">?</Kbd>, 'Show the shortcuts'],
          [<Kbd key="k">+ − 0 ← →</Kbd>, 'Zoom, fit and pan the focused waveform'],
        ]}
      />
    ),
  },
  {
    id: 'faq',
    title: 'Troubleshooting and FAQ',
    Body: () => (
      <dl className="space-y-3">
        <div>
          <dt className="font-medium">Why are there warnings for the course files?</dt>
          <dd>
            Their fanout columns and header statistics disagree with the connections. The warnings
            are informational.
          </dd>
        </div>
        <div>
          <dt className="font-medium">A sample shows “Snapshot”.</dt>
          <dd>
            GitHub was unreachable (or rate-limited); GateWave used the copy bundled with the app.
            Press Refresh later.
          </dd>
        </div>
        <div>
          <dt className="font-medium">The first vector of the PDF example “did not settle”.</dt>
          <dd>
            Its inputs change again at t = 1, before the circuit settles (critical delay 7). Space
            the vectors further apart.
          </dd>
        </div>
        <div>
          <dt className="font-medium">Opening index.html from a folder shows nothing.</dt>
          <dd>
            Browsers block module scripts and workers on file://. Run <C>npm run preview</C>, use
            the CLI, or use the single-file build.
          </dd>
        </div>
        <div>
          <dt className="font-medium">Copy buttons are missing.</dt>
          <dd>
            The clipboard needs HTTPS or localhost; on http://&lt;ip&gt; download the file instead.
          </dd>
        </div>
      </dl>
    ),
  },
  {
    id: 'about',
    title: 'About and credits',
    Body: () => (
      <>
        <P>
          {APP.name} {APP.version} (commit <C>{APP.commit}</C>) — {COURSE.course}, {COURSE.phase},{' '}
          {COURSE.instructor}, {COURSE.semester}. Team: {COURSE.team.map((m) => m.name).join(', ')}.
        </P>
        <P>
          Benchmark circuits: course repository{' '}
          <a
            className="underline"
            href={LINKS.courseRepo}
            target="_blank"
            rel="noopener noreferrer"
          >
            {LINKS.courseRepo.replace('https://', '')}
          </a>{' '}
          (MCNC .isc format). Built with React, HeroUI, Vite and Web Workers. Source:{' '}
          <a className="underline" href={LINKS.repo} target="_blank" rel="noopener noreferrer">
            {LINKS.repo.replace('https://', '')}
          </a>
          .
        </P>
      </>
    ),
  },
];

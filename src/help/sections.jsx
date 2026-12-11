/* Help page renderer (spec §8.5). The text lives in src/i18n/en.js (t.help); truth tables and
   the worked example are computed with the engine, so the documentation cannot drift from the
   code. */
import { DEFAULT_DELAYS, evaluate } from '../engine/logic.js';
import { DIAGNOSTIC_CODES } from '../engine/diagnostics.js';
import { parseIsc } from '../engine/iscParser.js';
import { parseStimulus } from '../engine/stimulusParser.js';
import { simulateGateDelay } from '../engine/eventSim.js';
import { layoutSchematic } from '../engine/schematic/layout.js';
import { ValueBadge } from '../components/common/ValueBadge.jsx';
import { SchematicDrawing } from '../components/schematic/SchematicDiagram.jsx';
import { RichText } from '../components/common/RichText.jsx';
import { modKey } from '../hooks/useShortcuts.js';
import { APP, COURSE, LINKS, authorLine } from '../config/course.js';
import { t } from '../i18n/en.js';

const H = t.help;

// Circuit t from the course repository (spec Appendix A): data for the worked example.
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

const vars = () => ({
  mod: modKey(),
  version: APP.version,
  commit: APP.commit,
  course: COURSE.course,
  phase: COURSE.phase,
  instructor: COURSE.instructor,
  semester: COURSE.semester,
  author: authorLine(),
  courseRepo: LINKS.courseRepo,
  repo: LINKS.repo,
  repoLabel: LINKS.repo.replace('https://', ''),
});

const Code = ({ children }) => (
  <pre className="overflow-x-auto rounded-lg border border-separator bg-surface-secondary p-3 font-mono text-xs leading-5">
    {children}
  </pre>
);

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
      caption={H.tableCaption(type)}
      head={[type, ...VALUES.map((v) => <ValueBadge key={v} value={v} />)]}
      rows={VALUES.map((a) => [
        <ValueBadge key="a" value={a} />,
        ...VALUES.map((b) => <ValueBadge key={b} value={evaluate(type, [a, b])} />),
      ])}
    />
  );
}

function TraceByTime({ times }) {
  const { circuit } = parseIsc(T_ISC, { fileName: 't.isc' });
  const { stimulus } = parseStimulus(
    `Input: 3 1 5 2 4 time\n10110 ${times[0]}\n01001 ${times[1]}`,
    circuit,
  );
  const r = simulateGateDelay(circuit, stimulus);
  const groups = new Map();
  for (let i = 0; i < r.trace.length; i++) {
    const time = r.trace.time[i];
    if (!groups.has(time)) groups.set(time, []);
    groups.get(time).push(i);
  }
  return (
    <Grid
      caption={H.traceCaption(times[0], times[1], r.trace.length, r.settleTime)}
      head={H.traceHead}
      rows={[...groups].map(([time, rows]) => [
        time,
        <span key="c" className="flex flex-wrap gap-x-3 gap-y-1">
          {rows.map((i) => (
            <span key={i} className="inline-flex items-center gap-1">
              <span className="font-mono">{circuit.names[r.trace.net[i]]}:</span>
              <ValueBadge value={r.trace.old[i]} />
              <span aria-hidden="true">→</span>
              <ValueBadge value={r.trace.new[i]} />
            </span>
          ))}
        </span>,
      ])}
    />
  );
}

/** Circuit t drawn by the schematic layout, with the values after the PDF example settles. */
function SchematicExample() {
  const { circuit } = parseIsc(T_ISC, { fileName: 't.isc' });
  const { stimulus } = parseStimulus('Input: 3 1 5 2 4 time\n10110 0\n01001 1', circuit);
  const values = simulateGateDelay(circuit, stimulus).finalValues;
  const layout = layoutSchematic(circuit);
  return (
    <figure className="flex flex-col gap-2">
      <div className="overflow-x-auto rounded-xl border border-separator bg-surface p-2">
        <svg
          className="gw-sch block h-auto max-w-full"
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          role="img"
          aria-label={H.schematicAria}
        >
          <SchematicDrawing
            layout={layout}
            names={circuit.names}
            stemOf={circuit.stemOf}
            values={values}
            changed={null}
            selected={null}
          />
        </svg>
      </div>
      <figcaption className="text-sm text-muted">{H.schematicCaption}</figcaption>
    </figure>
  );
}

function DiagnosticsTable({ prefix }) {
  return (
    <Grid
      head={H.codeHead}
      rows={Object.entries(t.diagnostics)
        .filter(([code]) => code.startsWith(prefix))
        .map(([code, [title]]) => [
          <code key="c" className="font-mono">
            {code}
          </code>,
          t.severity[DIAGNOSTIC_CODES[code].severity],
          title,
        ])}
    />
  );
}

/** "Four values: {v0} {v1} …" with the placeholders rendered as value badges. */
function ValuesIntro() {
  const parts = H.valuesIntro.split(/(\{v[01uz]\})/);
  const index = { '{v0}': 0, '{v1}': 1, '{vu}': 2, '{vz}': 3 };
  return (
    <p className="leading-relaxed">
      {parts.map((p, i) =>
        p in index ? <ValueBadge key={i} value={index[p]} /> : <span key={i}>{p}</span>,
      )}
    </p>
  );
}

function Widget({ name }) {
  if (name === 'isc-example') return <Code>{T_ISC.split('\n').slice(0, 12).join('\n')}</Code>;
  if (name.startsWith('diagnostics:')) return <DiagnosticsTable prefix={name.slice(12)} />;
  if (name === 'values-intro') return <ValuesIntro />;
  if (name === 'truth-tables') {
    return (
      <div className="flex flex-wrap gap-6">
        {['AND', 'OR', 'XOR'].map((type) => (
          <div key={type}>
            <TruthTable type={type} />
          </div>
        ))}
      </div>
    );
  }
  if (name === 'delays') {
    return (
      <Grid
        head={H.delaysTable.head}
        rows={H.delaysTable.rows.map(([label, key]) => [label, key ? DEFAULT_DELAYS[key] : 0])}
      />
    );
  }
  if (name.startsWith('trace:')) {
    const times = name.slice(6).split(',').map(Number);
    return <TraceByTime times={times} />;
  }
  if (name === 'schematic-t') return <SchematicExample />;
  return null;
}

function Block({ block, v }) {
  if (typeof block === 'string') {
    return (
      <p className="leading-relaxed">
        <RichText text={block} vars={v} />
      </p>
    );
  }
  if (block.h) return <h4 className="mt-2 font-semibold">{block.h}</h4>;
  if (block.code) return <Code>{block.code}</Code>;
  if (block.widget) return <Widget name={block.widget} />;
  if (block.list || block.ol) {
    const items = block.list ?? block.ol;
    const List = block.ol ? 'ol' : 'ul';
    return (
      <List className={`${block.ol ? 'list-decimal' : 'list-disc'} space-y-1 ps-5`}>
        {items.map((text, i) => (
          <li key={i}>
            <RichText text={text} vars={v} />
          </li>
        ))}
      </List>
    );
  }
  if (block.table) {
    return (
      <Grid
        head={block.table.head}
        rows={block.table.rows.map((row) =>
          row.map((cell, j) => <RichText key={j} text={cell} vars={v} />),
        )}
      />
    );
  }
  if (block.dl) {
    return (
      <dl className="space-y-3">
        {block.dl.map(([term, text]) => (
          <div key={term}>
            <dt className="font-medium">{term}</dt>
            <dd>
              <RichText text={text} vars={v} />
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return null;
}

export const SECTIONS = H.sections.map(({ id, title, blocks }) => ({
  id,
  title,
  Body: () => {
    const v = vars();
    return blocks.map((b, i) => <Block key={i} block={b} v={v} />);
  },
}));

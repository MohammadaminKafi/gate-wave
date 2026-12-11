import { Link as RouterLink } from 'react-router';
import { Card } from '@heroui/react';
import { COURSE } from '../config/course.js';
import {
  IconChip,
  IconDownload,
  IconLayers,
  IconPlay,
  IconSparkle,
  IconTable,
  IconWave,
} from '../components/common/icons.jsx';

const TRY_T = '/simulate?sample=t&stimulus=pdf&patterns=pdf-spaced&mode=both&run=1';

/** Small animated timing diagram (CSS; still under prefers-reduced-motion). */
function HeroWave() {
  const rows = [
    { label: '3', d: 'M0 12 H120 V36 H300 V12 H420 V36 H560' },
    { label: '4', d: 'M0 36 H120 V12 H300 V36 H560' },
    { label: '7', d: 'M0 24 H40 M40 12 H160 V36 H340 V12 H560', u: [0, 40] },
    { label: '8', d: 'M0 24 H120 M120 12 H560', u: [0, 120] },
    { label: '11', d: 'M0 24 H200 M200 12 H440 V36 H560', u: [0, 200] },
  ];
  return (
    <svg
      viewBox="0 0 620 280"
      className="h-auto w-full"
      role="img"
      aria-label="Animated timing diagram of a few nets"
    >
      <defs>
        <pattern
          id="hero-hatch"
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--gw-vu)" strokeWidth="1.5" />
        </pattern>
      </defs>
      {rows.map((r, i) => (
        <g key={r.label} transform={`translate(50 ${20 + i * 52})`}>
          <text x="-14" y="28" textAnchor="end" className="fill-muted font-mono" fontSize="13">
            {r.label}
          </text>
          {r.u && (
            <rect
              x={r.u[0]}
              y="12"
              width={r.u[1] - r.u[0]}
              height="24"
              fill="url(#hero-hatch)"
              stroke="var(--gw-vu)"
            />
          )}
          <path
            d={r.d}
            fill="none"
            stroke={i % 2 ? 'var(--gw-v1)' : 'var(--gw-v0)'}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </g>
      ))}
      <g className="gw-hero-cursor">
        <line
          x1="50"
          y1="10"
          x2="50"
          y2="275"
          stroke="var(--danger)"
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />
      </g>
    </svg>
  );
}

const FEATURES = [
  {
    Icon: IconTable,
    title: 'True-value simulation',
    text: 'Zero-delay evaluation of every vector, with every net and output reported.',
  },
  {
    Icon: IconWave,
    title: 'Event-driven gate delays',
    text: 'Transport delays, a time-ordered event queue and simultaneous changes handled correctly.',
  },
  {
    Icon: IconChip,
    title: 'Four-valued logic',
    text: '0, 1, U and Z interpreted like an HDL, for every gate type and any number of inputs.',
  },
  {
    Icon: IconSparkle,
    title: 'Runs in your browser',
    text: 'Parsing and simulation run in Web Workers. No server; your files never leave the page.',
  },
  {
    Icon: IconDownload,
    title: 'Import and export',
    text: 'Drop or paste files; export TXT, CSV, JSON, VCD, SVG, sessions and a report pack.',
  },
  {
    Icon: IconLayers,
    title: 'Course samples',
    text: 'The benchmark circuits load straight from the course GitHub repository.',
  },
];

export default function Landing() {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-16 px-4 py-12">
      <section className="grid items-center gap-10 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Gate<span className="text-accent">Wave</span>
          </h1>
          <p className="max-w-xl text-lg text-muted">
            A structural logic simulator for .isc combinational circuits: true-value and
            event-driven gate-delay simulation, entirely in your browser.
          </p>
          <div className="flex flex-wrap gap-3">
            <RouterLink to={TRY_T} className="button button--primary button--lg">
              <IconPlay /> Try circuit t now
            </RouterLink>
            <RouterLink to="/simulate" className="button button--secondary button--lg">
              Open simulator
            </RouterLink>
            <RouterLink to="/samples" className="button button--ghost button--lg">
              Browse samples
            </RouterLink>
          </div>
        </div>
        <div className="rounded-2xl border border-separator bg-surface p-4 shadow-sm">
          <HeroWave />
        </div>
      </section>

      <section aria-labelledby="features-title">
        <h2 id="features-title" className="mb-4 text-xl font-semibold">
          What it does
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ Icon, title, text }) => (
            <Card key={title}>
              <Card.Header>
                <span className="mb-2 grid size-9 place-items-center rounded-lg bg-accent-soft text-accent">
                  <Icon className="size-5" />
                </span>
                <Card.Title>{title}</Card.Title>
                <Card.Description>{text}</Card.Description>
              </Card.Header>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="how-title">
        <h2 id="how-title" className="mb-4 text-xl font-semibold">
          How it works
        </h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {[
            ['Load a circuit', 'Drop a .isc file, paste it, or pick one of the course samples.'],
            [
              'Load or generate a stimulus',
              'Use your waveform or test patterns, or generate the PDF example, random, exhaustive or walking-one vectors.',
            ],
            [
              'Run and export',
              'Read the outputs, the time trace and the waveforms; download any of them or a full report pack.',
            ],
          ].map(([title, text], i) => (
            <li key={title} className="flex gap-3 rounded-2xl border border-separator p-4">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-semibold text-accent-foreground">
                {i + 1}
              </span>
              <span>
                <span className="block font-medium">{title}</span>
                <span className="text-sm text-muted">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-label="Course"
        className="rounded-2xl border border-separator bg-surface-secondary/50 p-6 text-sm"
      >
        <p className="font-medium">
          {COURSE.course} — {COURSE.phase}
        </p>
        <p className="text-muted">
          {COURSE.instructor} · {COURSE.semester} · Team:{' '}
          {COURSE.team.map((m) => m.name).join(', ')}
        </p>
      </section>
    </div>
  );
}

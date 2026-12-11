# GateWave

A browser-based structural simulator for MCNC combinational circuits (`.isc`). It runs
**true-value** and **gate-delay (event-driven, transport delay)** simulation entirely in the
browser, in Web Workers, and shows the results as tables, a time trace and interactive
waveforms. A Node command-line tool runs the same engine.

- Repository: [github.com/MohammadaminKafi/gate-wave](https://github.com/MohammadaminKafi/gate-wave)
- Live site: <https://mohammadaminkafi.github.io/gate-wave/> (published after the submission deadline)
- Course: Testability — Project Phase 1, Dr. Shahin Hessabi, semester 1, 1405–1406
- Team: _student 1 – number_, _student 2 – number_ (also set them in `src/config/course.js`)

## Run it

Requires Node.js 22.22 or newer (developed on Node 26) and npm.

```bash
npm ci
npm run preview        # builds, then serves the production build
```

Open <http://localhost:59500>. On a server, use `http://<server-ip>:59500` (open the port with
`sudo ufw allow 59500/tcp`, ideally for your own IP only).

> A built app **cannot be opened by double-clicking `dist/index.html`**: browsers block module
> scripts and workers on `file://`. Use `npm run preview`, the CLI below, or the single-file build.

| Purpose                     | Command                                         | URL                                           |
| --------------------------- | ----------------------------------------------- | --------------------------------------------- |
| Development, hot reload     | `npm run dev`                                   | `http://<host>:59500/`                        |
| Production build + preview  | `npm run preview`                               | `http://<host>:59500/`                        |
| Single file for offline use | `npm run build:single`                          | open `dist-single/index.html` by double-click |
| Keep it running             | `pm2 start npm --name gate-wave -- run preview` |                                               |

To reach the dev or preview server through a hostname, list it: `ALLOWED_HOSTS=dev.example.com npm run dev`.
IP addresses and `localhost` are always allowed. `PORT=<n>` changes the port.

Over plain `http://<ip>` the browser has no secure context: the clipboard is unavailable, so
GateWave offers downloads instead. Everything else works. For a secure context during
development, tunnel the port: `ssh -N -L 59500:localhost:59500 user@server`, then open
<http://localhost:59500>.

## Command-line tool

```bash
# Report pack for circuit t with both course stimulus sets (true value, then gate delay)
npm run sim -- --circuit tests/fixtures/course/t.isc \
  --stimulus tests/fixtures/t_pdf.vec --patterns tests/fixtures/t_spaced.vec \
  --mode both --out outputs/t

# Text reports on standard output
npm run sim -- --circuit t.isc --generate pdf --mode delay

# Circuit statistics
npm run sim -- --circuit b1.isc --stats
```

Options: `--mode tv|delay|both`, `--format txt|csv|json|vcd|svg` (without `--out`), `--delays NOT=1,AND=3`,
`--spacing N`, `--initial U|steady`, `--no-branches`, `--po 9,12`, `--max-events N`,
`--max-trace-rows N`, `--generate pdf|pdf-spaced|random[:N[:seed]]|exhaustive|walking-one|all-0|all-1`.
`npm run sim -- --help` lists them all. `outputs/t/` holds the pack for circuit t produced by the
first command.

## Using the app

1. **Simulator** — load a circuit (drop, browse, paste, URL, or a course sample), load or generate
   an input waveform or test patterns, choose True value / Gate delay / Both, and press Run
   (`Ctrl/⌘+Enter`; `Esc` cancels). Results: Summary, Net values, Time trace, Waveforms,
   Diagnostics & log; everything can be exported (TXT, CSV, JSON, VCD, SVG/PNG, session, report pack).
2. **Samples** — the 7 course circuits, fetched live from the course GitHub repository (with a
   cache and a bundled snapshot when GitHub is unreachable), plus extra test circuits and a
   "run all samples" check.
3. **Help** — the file formats, logic tables, both algorithms with a worked example on t, and FAQ.

Deep link example: `#/simulate?sample=t&stimulus=pdf&patterns=pdf-spaced&mode=both&run=1`.

## Tests

```bash
npm test               # unit, golden, property-based and worker tests (Vitest)
npm run lint
npm run bench          # spec §12 performance targets
npm run e2e            # Playwright end-to-end tests (builds into dist-e2e and dist-single)
npm run check          # lint + test + build + landing-page size budget
```

The end-to-end tests need Playwright's Chromium and, once per machine, its system libraries:
`npx playwright install chromium` and `sudo npx playwright install-deps chromium`. They build the
app under `/gate-wave/` and serve it on port 59517, so a server already on 59500 is not
affected; GitHub is blocked so the bundled samples are used. To test a running server instead:
`E2E_BASE_URL=http://127.0.0.1:59500/ npm run e2e`.

## Deployment (GitHub Pages)

`.github/workflows/deploy.yml` runs lint, tests, build, size check and the e2e tests on every
push and pull request. The deploy job runs only on `main` **and only while the repository is
public**, so it skips itself before the deadline.

The course rules give a zero to both the copier and the copied: keep the repository private
until the submission deadline (Settings → General → Danger Zone → Change repository visibility).
To publish afterwards:

1. Make the repository public.
2. Settings → Pages → Source → **GitHub Actions**.
3. Push to `main` or run the workflow manually. The site is built with
   `BASE_PATH=/<repository>/` and the sample snapshot is refreshed (`npm run sync-samples`) first.

Source maps stay off in public builds.

## Project structure

```text
src/engine/        pure ES modules (no DOM): parsers, circuit model, logic, simulators,
                   priority queue, trace queries, formatters, waveform scene
src/workers/       sim.worker.js (thin), simHost.js (request handlers), simClient.js (promise API)
src/pages/         Landing, Simulator, Samples, Help, NotFound
src/components/    layout, inputs, simulator, results, samples, common
src/state/         Zustand stores (simulator, settings) and actions
src/services/      samples (GitHub → cache → snapshot), storage (IndexedDB), files
src/help/          Help page content
cli/gatewave.mjs   command-line tool
scripts/           sync-samples, bench, gen-circuit, check-size
public/samples/    bundled snapshot of the course circuits (npm run sync-samples)
tests/             Vitest suites and byte-exact fixtures
e2e/               Playwright suites
docs/              PROJECT_SPEC.md (specification), REPORT.md (course report draft)
outputs/t/         CLI report pack for circuit t with both stimulus sets
```

## Notes on the specification

Implementation choices where the specification left room, or where current tool versions
required a change, are listed in `docs/REPORT.md` (section "Decisions and assumptions").

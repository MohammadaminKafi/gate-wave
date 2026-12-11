# GateWave

A browser-based structural simulator for MCNC combinational circuits (`.isc`). It runs
**true-value** and **gate-delay (event-driven, transport delay)** simulation entirely in the
browser, in Web Workers, and shows the results as tables, a time trace, interactive
waveforms and a schematic of the circuit with the value on every gate input and output. A Node
command-line tool runs the same engine.

- Repository: [github.com/MohammadaminKafi/gate-wave](https://github.com/MohammadaminKafi/gate-wave)
- Live site: <https://mohammadaminkafi.github.io/gate-wave/>
- Course: Testability — Project, Dr. Shaahin Hessabi, semester 1, 1405–1406
- Author: Amin Kafi (student number 405207469)

## Run it

Requires Node.js 22.22 or newer (developed on Node 26) and npm.

```bash
npm ci
npm run preview        # builds, then serves the production build
```

Open <http://localhost:59500>. To make it reachable from other machines, use the public server
below, not `npm run dev` or `npm run preview`: those are development servers.

> A built app **cannot be opened by double-clicking `dist/index.html`**: browsers block module
> scripts and workers on `file://`. Use `npm run preview`, the CLI below, or the single-file build.

| Purpose                     | Command                             | URL                                           |
| --------------------------- | ----------------------------------- | --------------------------------------------- |
| Development, hot reload     | `npm run dev`                       | `http://<host>:59500/`                        |
| Production build + preview  | `npm run preview`                   | `http://<host>:59500/`                        |
| Production server           | `npm run serve`                     | `http://<host>:59500/`                        |
| Single file for offline use | `npm run build:single`              | open `dist-single/index.html` by double-click |
| Public server (systemd)     | see [Public server](#public-server) | `http://<server-ip>:59500/`                   |

To reach the dev or preview server through a hostname, list it: `ALLOWED_HOSTS=dev.example.com npm run dev`.
IP addresses and `localhost` are always allowed. `PORT=<n>` changes the port.

Over plain `http://<ip>` the browser has no secure context: the clipboard is unavailable, so
GateWave offers downloads instead. Everything else works. For a secure context during
development, tunnel the port: `ssh -N -L 59500:localhost:59500 user@server`, then open
<http://localhost:59500>.

## Public server

`scripts/serve.mjs` is the production web server: one file, Node built-ins only. It serves a
build (`ROOT`, default `dist`) on `HOST:PORT` (default `0.0.0.0:59500`).

- **Only the build is reachable.** Every file is read into memory at start-up; a request path is
  looked up in that list and never joined onto the file system, so path traversal has nothing
  to reach. Dotfiles and source maps are not loaded.
- **GET and HEAD only.** Other methods get 405; request bodies, URLs over 2 KB and headers over
  8 KB are refused.
- **Security headers** on every response: a Content-Security-Policy with no `unsafe-inline` or
  `unsafe-eval` (the one inline script is allowed by its hash, and the `<style>` elements React
  Aria adds get a nonce that is new on every page load), `X-Content-Type-Options`,
  `X-Frame-Options` and `frame-ancestors` (no framing), `Referrer-Policy: no-referrer`, a
  `Permissions-Policy` that turns off camera, microphone, location and the like, and
  `Cross-Origin-Opener-Policy` / `Cross-Origin-Resource-Policy`.
- **Limits** against slow or flooding clients: 10 s to send the headers, 15 s per request, 5 s
  keep-alive, at most 128 open connections and 100 requests per second (bursts of 600) per
  client (IPv6 clients are counted per /64), 4096 connections in all. Rejections are logged, at
  most 10 lines a minute per client.
- Hashed assets are cached for a year; brotli and gzip are prepared once at start-up.

The e2e tests run against this server, and fail on any Content-Security-Policy violation.
Builds also carry the policy as a `<meta>` tag, for hosts that cannot send headers (GitHub
Pages).

**As a service.** `deploy/install.sh` installs it as the systemd service `gate-wave`:

```bash
npm ci && npm run build
sudo NODE_BIN="$(command -v node)" sh deploy/install.sh
```

The script copies the build, the server and the Node binary to `/opt/gate-wave` (owned by
root), installs `deploy/gate-wave.service`, restarts it and opens 59500/tcp in ufw. The service
runs as a throwaway user (`DynamicUser`) that can write nowhere, cannot see `/home`, has no
capabilities, may bind only port 59500, and is limited to 512 MB of memory and one CPU core.
`systemd-analyze security gate-wave` rates the sandbox. To update, run the same two commands.

```bash
systemctl status gate-wave            # state and the last log lines
journalctl -u gate-wave -f            # log
sudo systemctl disable --now gate-wave && sudo rm -r /opt/gate-wave \
  /etc/systemd/system/gate-wave.service && sudo ufw delete allow 59500/tcp   # remove it
```

The server speaks plain HTTP. HTTPS needs a certificate, which in practice means a domain
name pointing at the server; the GitHub Pages copy is served over HTTPS.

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
   Schematic, Diagnostics & log; everything can be exported (TXT, CSV, JSON, VCD, SVG/PNG,
   session, report pack).
   The **Schematic** tab draws the gates and the wires between them, colours each wire by its
   value and labels every gate input and output, at any time of a gate-delay run (step between
   changes or play them) or for any vector of a true-value run. A gates table lists the same
   values for circuits of any size; above 400 gates the drawing shows one output's fan-in cone.
   The circuit card's **Schematic** button shows the structure before any run.
2. **Samples** — the 7 course circuits (copies from the course repository that ship with the
   app, so nothing is downloaded), plus extra test circuits and a "run all samples" check.
3. **Help** — the file formats, logic tables, both algorithms with a worked example on t, and FAQ.
   **Take the tour** (top of the Help page) walks through every page with small hands-on tasks:
   load circuit t, generate the PDF stimulus, run it, read each result view, then slow the AND
   gates down and run again. Each task is checked live and has a "Do it for me" button. The tour
   sets your own inputs and settings aside and offers to restore them when it ends.

Deep link examples: `#/simulate?sample=t&stimulus=pdf&patterns=pdf-spaced&mode=both&run=1`, and
`#/simulate?sample=t&stimulus=pdf&mode=both&run=1&tab=schematic&time=3` for the schematic at t = 3.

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
affected; they also check that the app never contacts GitHub for samples. They are served by
`scripts/serve.mjs`, so they also check its security headers. To test a running server instead:
`E2E_BASE_URL=http://127.0.0.1:59500/ npm run e2e`.

## Deployment (GitHub Pages)

`.github/workflows/deploy.yml` runs lint, tests, build, size check and the e2e tests on every
push and pull request. On `main` (with Settings → Pages → Source set to **GitHub Actions**) its
deploy job then publishes the site, built with `BASE_PATH=/<repository>/`. The deploy job skips itself while the repository is
private. You can also run the workflow by hand (Actions → Deploy → Run workflow).

Source maps stay off in public builds.

## Project structure

```text
src/engine/        pure ES modules (no DOM): parsers, circuit model, logic, simulators,
                   priority queue, trace queries, formatters, waveform scene, schematic layout
src/workers/       sim.worker.js (thin), simHost.js (request handlers), simClient.js (promise API)
src/pages/         Landing, Simulator, Samples, Help, NotFound
src/components/    layout, inputs, simulator, results, schematic, samples, tour, common
src/state/         Zustand stores (simulator, settings, UI overlays, tour) and actions
src/tour/          guided tour: steps (tasks and checks), card placement, set-aside session
src/services/      samples (the bundled course circuits), storage (IndexedDB), files
src/help/          Help page widgets (the text itself is in src/i18n/en.js)
src/i18n/en.js     every user-facing string of the interface
cli/gatewave.mjs   command-line tool
scripts/           serve (production server), sync-samples, bench, gen-circuit, check-size
deploy/            systemd unit and install script for the public server
src/assets/        the course circuits (update with npm run sync-samples) and extra circuits
tests/             Vitest suites and byte-exact fixtures
e2e/               Playwright suites
docs/              PROJECT_SPEC.md (specification), REPORT.md (course report draft)
outputs/t/         CLI report pack for circuit t with both stimulus sets
```

## Notes on the specification

Implementation choices where the specification left room, or where current tool versions
required a change, are listed in `docs/REPORT.md` (section "Decisions and assumptions").

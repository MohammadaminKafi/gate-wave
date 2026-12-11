# GateWave — Project Specification & Scope

> A browser-based structural simulator for MCNC combinational circuits (`.isc`). It runs **true-value** and **gate-delay (event-driven)** simulation entirely in the browser.

| | |
|---|---|
| Course | Testability — Project Phase 1 (Dr. Shaahin Hessabi), semester 1, 1405–1406 |
| Document | Specification & scope, v1.1 — 2026-12-11 |
| Status | Draft, ready for implementation |
| Name | **GateWave** |
| Repository | [github.com/MohammadaminKafi/gate-wave](https://github.com/MohammadaminKafi/gate-wave) |
| Live site | `https://mohammadaminkafi.github.io/gate-wave/`, published after the submission deadline (§14.3) |
| Team | _student 1 – number_, _student 2 – number_ |
| Deadline | _fill in from CW_ |

**Contents:** 1 Summary · 2 Goals · 3 Requirements traceability · 4 Scope · 5 Tech stack · 6 Simulation engine · 7 Web Workers · 8 Application pages · 9 Built-in samples · 10 Import/export · 11 Settings · 12 Non-functional requirements · 13 Project structure · 14 Environments & deployment · 15 Testing · 16 Milestones · 17 Submission checklist · 18 Assumptions & open questions · 19 Glossary · Appendix

---

## 1. Summary

GateWave is a static single-page web app (JavaScript, React, HeroUI v3). It:

1. parses combinational circuits in the course's simplified `.isc` format, and in classic ISCAS-85 `.isc`;
2. runs **true-value (zero-delay) simulation** on every vector of a stimulus file;
3. runs **gate-delay, event-driven simulation** using a priority queue and the **transport delay** model, and produces a time trace;
4. shows the results as tables and in an interactive waveform viewer, and exports them;
5. loads the course benchmark circuits **directly from the course GitHub repository**.

All computation runs client-side in Web Workers, so there is no backend. The app is developed on a server (port **59500**) and then released on **GitHub Pages**.

## 2. Goals and non-goals

**Goals**

- **G1:** Meet every Phase-1 requirement in the course PDF (traced in §3).
- **G2:** Produce correct, deterministic results, verified by golden tests (§6.7, §15).
- **G3:** Run fully client-side, as static files that work on any host.
- **G4:** Provide a responsive UI that never freezes, because heavy work runs in workers.
- **G5:** Generate everything the course report and submission need in a few clicks.
- **G6:** Make the engine reusable (worker, CLI, tests) and ready for Phase 2 (fault simulation).

**Non-goals for this phase:** sequential circuits; fault simulation, ATPG and fault coverage (Phase 2 candidates); inertial delay as the main model; accounts, servers and databases; graphical circuit editing.

## 3. Course requirements traceability

| ID | Requirement (course PDF) | Where it is met | Test |
|---|---|---|---|
| R-01 | Read `.isc` and rebuild the circuit graph: nodes, gate types, fanins, fanout lists (§3-1.1) | `engine/iscParser.js`, `engine/circuit.js` (§6.1–6.2) | AT-01, AT-02 |
| R-02 | Initialize primary inputs (§3-1.2) | `engine/stimulusParser.js` (§6.4) | AT-05 |
| R-03 | Evaluate gates in topological order, PI → PO, according to gate type (§3-1.3) | levelization + `engine/trueValueSim.js` (§6.5) | AT-03, AT-06 |
| R-04 | Report the final value of all nets and POs (§3-1.4, §5 outputs) | TV tables + exports (§8.3, §10) | AT-06 |
| R-05 | Event-driven simulation with gate delays from the delay table (§3-2) | `engine/eventSim.js` (§6.6) | AT-07 |
| R-06 | Input and gate-output changes are events in a time-ordered priority queue (req. 1) | `engine/priorityQueue.js` (binary min-heap) | AT-08 |
| R-07 | When a gate input changes, evaluate the gate and schedule its output at t + delay (req. 2) | phase 2 of the time step (§6.6) | AT-07 |
| R-08 | Transport delay: scheduled events are never cancelled (req. 3) | §6.6 | AT-09 |
| R-09 | Simultaneous input changes: apply all of them, then evaluate (req. 4) | two-phase time step (§6.6) | AT-10 |
| R-10 | Propagate until every event is processed and the circuit is stable (req. 5) | main loop (§6.6) | AT-07 |
| R-11 | Time trace showing the time and new value of every change (req. 6) | trace + Trace tab + exports | AT-07 |
| R-12 | Report the final timing state of the nets and POs (req. 7) | Summary tab, final state, settle times | AT-11 |
| R-13 | All common gate types, any fanin, fanout structures (§4) | `engine/logic.js`, branch model (§6.2–6.3) | AT-04 |
| R-14 | Values 0, 1, U, Z, interpreted like an HDL (§4) | `engine/logic.js` (§6.3) | AT-04 |
| R-15 | Generic: any `.isc` file works without code changes or manual edits (§4, §5-1) | tolerant parser (§6.1) | AT-01, AT-02, AT-12 |
| R-16 | Three inputs: circuit, input waveform, test patterns (§5) | three input slots (§8.3) | AT-05, AT-13 |
| R-17 | Fanout branch naming `<net>_<k>`, e.g. `11_1`, `11_2` (§5) | `engine/circuit.js` (§6.2) | AT-03 |
| R-18 | Report covering the method, plus circuit `t` with two input sets, TV first and then delay | Report pack (§10) + CLI | AT-14 |
| R-19 | Submission zip named `Testability-P1(sn1-sn2).zip` / `.rar` | §17 | manual |

## 4. Scope (MoSCoW)

**Must**

- `.isc` parser for the course dialect and ISCAS-85 (including `from` lines), with line-numbered diagnostics.
- Stimulus parser for waveform and test-pattern files.
- Circuit model with derived fanout, branch nets, POs, topological order and statistics.
- 4-valued logic for AND, NAND, OR, NOR, XOR, XNOR, NOT/INV and BUF/BUFF, with any number of inputs.
- True-value simulation.
- Event-driven transport-delay simulation, with time trace, final state and settle times.
- Simulation in a Web Worker, with progress reporting and Cancel.
- Pages: Landing, Simulator, Samples, Help (plus a 404 page).
- Built-in samples fetched live from the course GitHub repo, with caching and fallbacks.
- Import: upload, drag-and-drop, paste, URL, session file.
- Export: TXT, CSV, JSON, VCD, session file, report pack.
- Dev server on port 59500, and a production build deployed to GitHub Pages by a GitHub Actions workflow.
- Unit and golden tests, run in CI.

**Should**

- Interactive waveform viewer with zoom, pan and cursor, and SVG/PNG export.
- Stimulus generator: PDF example for `t`, seeded random, exhaustive, walking-one.
- Node CLI that runs the same engine, for report outputs and grading.
- Settings drawer with a delay-table override, trace options and limits, saved between visits.
- Light, dark and system themes.
- Offer to restore the previous session on load.

**Could**

- Option to start the delay simulation from the steady state of the first vector.
- Batch "run all samples".
- Single-file offline build for the submission.
- Playwright end-to-end smoke tests.

**Won't (this phase):** sequential elements, fault simulation and ATPG (Phase 2), backend, accounts, schematic editing.

## 5. Tech stack

Versions were checked on 2026-12-11. Pin exact versions in `package.json` at setup time.

| Concern | Choice | Notes |
|---|---|---|
| Runtime | Node.js ≥ 22.12 (current LTS recommended) | Vite 8 requires `^20.19 \|\| >=22.12`; add an `.nvmrc` |
| Build & dev | Vite 8.x + `@vitejs/plugin-react` 6.x | dev server and `vite preview` on port 59500 |
| UI | React 19.x + **HeroUI v3** (`@heroui/react`, `@heroui/styles` 3.2.x) | v3 is built on React Aria Components; peer deps: `react-aria`, `react-aria-components`, `@internationalized/date` |
| Styling | Tailwind CSS v4 via `@tailwindcss/vite` | required by HeroUI v3 |
| Routing | React Router (latest major), hash routing (`createHashRouter`) | works on GitHub Pages without a 404 workaround |
| State | Zustand (or React context + reducer) | one small global store |
| Workers | native module workers | `new Worker(new URL('./sim.worker.js', import.meta.url), { type: 'module' })` |
| Storage | `localStorage` (settings) + IndexedDB via `idb-keyval` (sample cache, recent files, last session) | both work over plain HTTP |
| Zip | `fflate` | report pack |
| Virtual lists | HeroUI `Table` virtualization (v3 RC1 and later); fallback `@tanstack/react-virtual` | trace tables can be very long |
| Tests | Vitest, `fast-check` (property tests), optional Playwright | engine is tested in Node |
| Quality | ESLint (flat config) + Prettier | |
| Language | JavaScript (ES2022 modules) with JSDoc types | optionally `// @ts-check` in `engine/` |

**HeroUI v3 notes** (it differs from v2, so don't copy v2 examples):

- Install: `npm i @heroui/react @heroui/styles` and add the peers if npm doesn't install them automatically.
- Global CSS, in this order:
  ```css
  @import "tailwindcss";
  @import "@heroui/styles";
  ```
- No provider is needed.
- Dark mode uses the `dark` class plus `data-theme="dark"` on `<html>`. `useTheme("system")` from `@heroui/react` handles light, dark and system, and saves the choice.
- Components use a compound API (for example `Card.Header`), and animations are pure CSS (there is no framer-motion).
- v3 has **no Navbar component**, so the header is custom (§8.1).
- HeroUI provides an MCP server and agent skills, which help if you code with an AI assistant.

**Bootstrap**

```bash
git clone https://github.com/MohammadaminKafi/gate-wave.git
cd gate-wave
npm create vite@latest . -- --template react   # if asked about existing files, keep them
npm i @heroui/react @heroui/styles react-aria react-aria-components @internationalized/date
npm i react-router zustand idb-keyval fflate
npm i -D tailwindcss @tailwindcss/vite vitest fast-check eslint prettier
```

---

## 6. Simulation engine

The engine is a set of pure ES modules with no DOM or React. The worker, the CLI and the tests all use the same code.

### 6.1 The `.isc` circuit format

**Course dialect** (all 7 files in the course repo):

```text
*  Circuit: t
*  total number of lines in the netlist ..............    13
*        ...  (more statistics comments)
    1     1gat inpt    1   0      >sa1
    6     6gat inv     1   1      >sa1
     3
    8     8gat or      2   2 >sa0 >sa1
     6     7
```

- A node line is `<address> <name> <type> <count> <count> [fault annotations]`.
- A gate's fanin addresses are on the integer-only line(s) that follow it.

**Quirks in the course files (verified, must be handled):**

| Quirk | Evidence | Handling |
|---|---|---|
| CRLF line endings; no newline at the end of the file | all 7 files | normalize `\r\n` / `\r` |
| The fanout count column is unreliable | `t`: nets 1, 4, 5 are written as fanout 0 but each feeds a gate; `newapla2`: net 11 is written as 1 but feeds 2 gates; mismatches occur in 6 of 7 files | **derive fanout from the fanin lists**; raise warning ISC-W01 |
| Header statistics can disagree with the connections | `b1`: header says 4 POs, the connections give 3 (10, 18, 19); `newbyte`: header says 9 stems / 22 branches, the connections give 12 / 30 | ignore for logic; raise warning ISC-W03 |
| Column order differs from classic ISCAS-85 | course files: `fanin fanout` on gate lines; ISCAS-85: `fanout fanin` | never use the count columns to read fanins (rule 3 below) |
| Type keywords | course: `inpt inv and or buff`; ISCAS-85 also uses `not nand nor xor xnor from` | case-insensitive synonym table |
| Fault annotations | `>sa0 >sa1` | parse and store them for Phase 2; ignore for simulation |

**Parsing rules**

1. Lines whose first non-blank character is `*` are comments. A header line `Circuit: <name>` sets the circuit name; otherwise the file name is used.
2. A node line has an integer address, a name, and a known type keyword.
3. A gate's fanin addresses are read from the **integer-only lines that follow it**, up to the next node line or the end of the file. Both count columns are used only for cross-checks (ISC-W01/W02).
4. In ISCAS-85 files, a `from` line (`<addr> <name> from <stemName>`) declares an explicit branch of that stem.
5. Type synonyms:
   - `inpt` / `input` → PI
   - `inv` / `not` → NOT
   - `buff` / `buf` → BUF
   - `and`, `nand`, `or`, `nor`, `xor`, `xnor` as written
6. Addresses must be unique. A fanin may reference a node defined later in the file, since the definition order doesn't matter.
7. Tokens are separated by any whitespace (spaces or tabs). Blank lines are ignored.

**Diagnostics.** Errors block simulation; warnings don't. Each diagnostic has a code, severity, line, message and hint.

| Code | Severity | Meaning |
|---|---|---|
| ISC-E01 | error | unknown gate type |
| ISC-E02 | error | a fanin references an undefined address |
| ISC-E03 | error | duplicate address |
| ISC-E04 | error | a gate with no fanin, or a NOT/BUF with a fanin count other than 1 |
| ISC-E05 | error | combinational loop (lists the nets in the cycle) |
| ISC-E06 | error | empty circuit, or no primary inputs |
| ISC-E07 | error | malformed line |
| ISC-W01 | warning | the fanout column differs from the derived fanout |
| ISC-W02 | warning | the fanin count column differs from the length of the fanin list |
| ISC-W03 | warning | header statistics differ from the derived statistics |
| ISC-W04 | warning | a PI is never used (it counts as a PO under the zero-fanout rule) |

### 6.2 Circuit model

- **Net kinds:** `PI`, `GATE` (a gate's output), `BRANCH`.
- **Display name** is the **address** (for example `11`), because the waveform header and the branch naming both use addresses. The original name (`11gat`) is kept as an alias, and search matches either.
- **Fanout** is derived from the fanin lists. A net with a derived fanout of 2 or more is a **stem**, and each pin it drives gets its own **branch net**.
- **Branch naming:** `<stemAddress>_<k>`, with k = 1…fanout. Gates are scanned in file line order, and each gate's fanin pins left to right; each pin driven by a stem takes the stem's next k. For `t`:

  | Branch | Drives gate |
  |---|---|
  | 2_1 | 10 |
  | 2_2 | 12 |
  | 3_1 | 6 |
  | 3_2 | 9 |
  | 8_1 | 10 |
  | 8_2 | 13 |

  Explicit ISCAS-85 `from` branches are renamed the same way, and keep their original address and name as aliases.
- **Branches are wires:** zero delay, and always the same value as their stem. In every report they appear directly after their stem.
- **POs** are nets with a derived fanout of 0 (the ISCAS convention). The user can mark extra nets as POs in the UI (stored in the session). This covers a net that is both an output and internal, which may be the case in `b1` (see §18).
- **Topological order** uses Kahn's algorithm. Don't rely on file order, even though the course files happen to be ordered. Levels: `level(PI) = 0`, `level(g) = 1 + max(level(fanin))`.
- **Display order:** PIs and gates by ascending address, each followed by its branches.
- **Statistics:**
  - number of PIs, POs and gates per type
  - stems and branches
  - maximum and average fanin and fanout
  - depth (number of levels)
  - critical-path delay (the longest path, using the delay table)
- **Internal representation:**
  - integer net indices
  - `Uint8Array` values
  - CSR (compressed sparse row) fanin and fanout arrays (`Int32Array`)
  - gate type codes
  - a precomputed delay for each gate

**Statistics derived from the course files** (the expected values for test AT-01):

| Circuit | PI | PO | Gates | Gate types | Stems / branches | Depth | Critical delay |
|---|---|---|---|---|---|---|---|
| b1 | 3 | 3 (10, 18, 19)\* | 16 | INV 5, AND 6, OR 4, BUF 1 | 5 / 15 | 5 | 8 |
| majority | 5 | 1 (17) | 12 | INV 6, OR 3, AND 3 | 2 / 4 | 7 | 12 |
| newapla2 | 6 | 7 | 19 | INV 4, AND 15 | 11 / 27 | 6 | 11 |
| newbyte | 5 | 8 | 19 | INV 4, AND 15 | 12 / 30 | 5 | 9 |
| newtag | 8 | 1 (26) | 18 | INV 5, AND 6, OR 7 | 4 / 10 | 8 | 15 |
| newtpla1 | 10 | 2 (23, 28) | 18 | INV 5, AND 11, OR 2 | 4 / 9 | 9 | 17 |
| t | 5 | 2 (11, 13) | 8 | INV 2, OR 3, AND 3 | 3 / 6 | 4 | 7 |

\* The `b1` header claims 4 POs.

None of the course files uses NAND, NOR, XOR or XNOR, or a gate with more than 2 inputs, so the tests must add their own fixtures for those (§15).

### 6.3 Logic system (0, 1, U, Z)

Values are encoded as `0 → 0`, `1 → 1`, `U → 2`, `Z → 3`.

- At a gate input, **Z is read as U**, which matches Verilog gate primitives and IEEE 1164. Gates never output Z. Z can only come from the stimulus (on PIs) and travels only along wires (branches).
- **AND:** any 0 gives 0; otherwise any U or Z gives U; otherwise 1. **NAND** = NOT(AND).
- **OR:** any 1 gives 1; otherwise any U or Z gives U; otherwise 0. **NOR** = NOT(OR).
- **XOR:** any U or Z gives U; otherwise the parity of the 1s (odd gives 1). **XNOR** = NOT(XOR).
- **NOT:** 0 → 1, 1 → 0, U or Z → U. **BUF:** 0 → 0, 1 → 1, U or Z → U.
- Every net is **U** until its first event.

Two-input tables (rows are input a, columns are input b):

| AND | 0 | 1 | U | Z |
|---|---|---|---|---|
| **0** | 0 | 0 | 0 | 0 |
| **1** | 0 | 1 | U | U |
| **U** | 0 | U | U | U |
| **Z** | 0 | U | U | U |

| OR | 0 | 1 | U | Z |
|---|---|---|---|---|
| **0** | 0 | 1 | U | U |
| **1** | 1 | 1 | 1 | 1 |
| **U** | U | 1 | U | U |
| **Z** | U | 1 | U | U |

| XOR | 0 | 1 | U | Z |
|---|---|---|---|---|
| **0** | 0 | 1 | U | U |
| **1** | 1 | 0 | U | U |
| **U** | U | U | U | U |
| **Z** | U | U | U | U |

### 6.4 Stimulus files (input waveform and test patterns)

The PDF uses one format for both files:

```text
Input: 3 1 5 2 4   time
10110              0
01001              1
```

**Grammar**

- **Header:** an optional `Input:` (case-insensitive), then the PI identifiers, then an optional `time`. An identifier is an address (`3`) or a name (`3gat`).
- **Row:** a vector and an optional time.
  - The vector is either a run of value characters (`10110`) or values separated by spaces (`1 0 1 1 0`).
  - Its length must equal the number of identifiers.
  - Values: `0`, `1`, `U`/`u`/`X`/`x` (unknown), `Z`/`z`.
- **Time:** a non-negative integer, in gate-delay units.
- Blank lines are ignored. Lines starting with `#` or `//` are comments (an extension to the PDF format).

**Rules**

- The k-th value of a row goes to the k-th identifier **in the header**, not to the k-th PI of the circuit.
- Times must be **strictly increasing**, and either every row has a time or none does.
- **Rows without times:** true-value simulation works as usual. Gate-delay simulation uses `t_k = k · Δ` with `Δ = critical delay + 1` (configurable), so each vector settles before the next.
- A PI missing from the header stays **U** (warning). Unknown or duplicate identifiers are errors.

**Diagnostics**

| Code | Severity | Meaning |
|---|---|---|
| STM-E01 | error | unknown identifier |
| STM-E02 | error | duplicate identifier |
| STM-E03 | error | vector length mismatch |
| STM-E04 | error | invalid value character |
| STM-E05 | error | time not strictly increasing |
| STM-E06 | error | mix of timed and untimed rows |
| STM-E07 | error | missing or empty header |
| STM-W01 | warning | PI missing from the header (held at U) |
| STM-W02 | warning | no time column (auto-spacing used) |

**What each file is used for**

- **Input waveform:** true-value simulation of each row (the time column is only a label), and gate-delay simulation (row times are the PI change times).
- **Test patterns:** the same parser. The default is true-value simulation of each pattern, producing a PO response table. Gate-delay simulation is available on request.

### 6.5 True-value simulation

```text
for each stimulus row r:
    values[n] ← U for every net n
    assign PI values from r and copy each PI value to its branches
    for each gate g in topological order:
        values[out(g)] ← eval(type(g), values[fanin pins of g])
        copy values[out(g)] to the branches of out(g)
    record all net values and the PO vector for row r
```

- **Output per row:** every net in display order, plus the PO vector.
- **Across rows:** a compact table with one row per vector, showing its PI and PO values.
- **Complexity:** O(rows × (nets + pins)).

### 6.6 Gate-delay (event-driven) simulation

**Delay table.** These are the defaults, editable in Settings. Exports note any non-default values.

| Gate | Delay |
|---|---|
| INV / NOT | 1 |
| BUF, AND, NAND, OR, NOR | 2 |
| XOR, XNOR | 3 |
| PI, branch (wire) | 0 |

**Event:** `(time, seq, net, value)`.

**Priority queue:** a binary min-heap ordered by `(time, seq)`. `seq` is an insertion counter, which makes ties deterministic. The report should describe this structure.

**Algorithm**, with a two-phase time step:

```text
values[n] ← U ; projected[n] ← U                  for every net n
push one event per PI per stimulus row (time = row time)       // or stream lazily
while queue not empty:
    t ← queue.peek().time
    batch ← pop every event with time = t
    affected ← ∅                                   // insertion-ordered set of gates

    // Phase 1: apply every change scheduled for time t
    for e in batch:
        if values[e.net] = e.value: continue        // not a change
        for n in [e.net] + branches(e.net):         // zero-delay wires
            record trace row (t, n, values[n] → e.value)
            values[n] ← e.value
            affected ← affected ∪ gates that read n

    // Phase 2: evaluate each affected gate once, on the post-change values
    for g in affected:
        v ← eval(type(g), values[fanin pins of g])
        if v ≠ projected[out(g)]:                   // optional; doesn't change results
            projected[out(g)] ← v
            queue.push(t + delay(g), out(g), v)

settle time ← time of the last recorded change
```

**Guarantees**

- **Transport delay:** once scheduled, an event is never removed or cancelled. Pulses shorter than a gate delay therefore still propagate (PDF req. 3).
- **Simultaneous changes:** every event at time t is applied before any gate is evaluated, so results don't depend on event order (PDF req. 4).
- **At most one event per net per time:** PIs have strictly increasing times, and each gate is evaluated once per time step with a fixed delay. The engine asserts this.
- **The `projected` check** skips events that can't change anything. Each gate has a fixed delay, so its output events are processed in the order they were scheduled. The trace is therefore identical with or without the check, and AT-09 verifies this.
- **Termination** is guaranteed for an acyclic circuit with a finite stimulus. Safety caps in Settings (default 10 M events, 2 M trace rows) stop a run with a warning and partial results.

**Outputs**

- **Time trace:** one row per real change (time, net, old → new). Within a time step, rows are sorted by net display order. Filters: hide branches, POs only, net search, time range.
- **Final state:** every net's value once the queue is empty. This always equals the true-value result for the last stimulus row (invariant AT-11).
- **PO timeline and settle report:** for each stimulus row k, the last change before row k+1. A row is flagged "did not settle before the next input" when changes continue past `t_(k+1)`.
- **Run statistics:** events processed, maximum queue size, trace rows, wall-clock time.

### 6.7 Golden results for circuit `t`

The inputs are the course file `t.isc` and two stimuli:

- `t_pdf.vec`: the PDF example.
- `t_spaced.vec`: the same two vectors at times 0 and 10, which gives the circuit time to settle.

All results below were checked by hand and with an independent reference script.

**True-value simulation** (PI order in the file: 3 1 5 2 4)

| Vector | 1 | 2 | 2_1 | 2_2 | 3 | 3_1 | 3_2 | 4 | 5 | 6 | 7 | 8 | 8_1 | 8_2 | 9 | 10 | **11** | 12 | **13** |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `10110` @0 | 0 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 0 | 1 | 1 | 1 | 1 | 0 | 1 | **1** | 1 | **1** |
| `01001` @1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 0 | 1 | 1 | 1 | 0 | 0 | **0** | 0 | **0** |

**Gate-delay simulation, `t_pdf.vec`** (times 0 and 1): 31 changes, settled at **t = 5**.

| Time | Changes (net: old→new) |
|---|---|
| 0 | 1: U→0, 2: U→1, 2_1: U→1, 2_2: U→1, 3: U→1, 3_1: U→1, 3_2: U→1, 4: U→0, 5: U→1 |
| 1 | 1: 0→1, 2: 1→0, 2_1: 1→0, 2_2: 1→0, 3: 1→0, 3_1: 1→0, 3_2: 1→0, 4: 0→1, 5: 1→0, 6: U→0, 7: U→1 |
| 2 | 6: 0→1, 7: 1→0, 9: U→0, 12: U→1 |
| 3 | 8: U→1, 8_1: U→1, 8_2: U→1, 10: U→0, 12: 1→0 |
| 5 | 11: U→0, 13: U→0 |

The first vector never settles, because the inputs change again at t = 1. The POs go from U straight to 0 and never show the first vector's response (1, 1).

**Gate-delay simulation, `t_spaced.vec`** (times 0 and 10): 34 changes. The first vector settles at **t = 7**, which equals the critical delay (path 4→7→8→10→11 = 1+2+2+2). The second settles at **t = 14**.

| Time | Changes (net: old→new) |
|---|---|
| 0 | 1: U→0, 2: U→1, 2_1: U→1, 2_2: U→1, 3: U→1, 3_1: U→1, 3_2: U→1, 4: U→0, 5: U→1 |
| 1 | 6: U→0, 7: U→1 |
| 2 | 9: U→0, 12: U→1 |
| 3 | 8: U→1, 8_1: U→1, 8_2: U→1 |
| 5 | 10: U→1, 13: U→1 |
| 7 | 11: U→1 |
| 10 | 1: 0→1, 2: 1→0, 2_1: 1→0, 2_2: 1→0, 3: 1→0, 3_1: 1→0, 3_2: 1→0, 4: 0→1, 5: 1→0 |
| 11 | 6: 0→1, 7: 1→0 |
| 12 | 10: 1→0, 12: 1→0 |
| 14 | 11: 1→0, 13: 1→0 |

**This case tests the simultaneous-change rule (PDF req. 4).** At t = 11, nets 6 and 7, both inputs of OR gate 8, switch at the same time.

- Correct two-phase handling produces **no event on net 8**.
- A simulator that evaluates after each event separately can, depending on event order, produce a zero-width 1→0→1 glitch on net 8 at t = 13.

### 6.8 Engine API

```js
parseIsc(text, { fileName })                          // → { circuit, diagnostics }
parseStimulus(text, circuit, { kind })                // kind: 'waveform' | 'patterns' → { stimulus, diagnostics }
generateStimulus(circuit, { preset, count, seed, spacing })   // → { text, stimulus }
simulateTrueValue(circuit, stimulus, options)         // → TrueValueResult
simulateGateDelay(circuit, stimulus, options, onProgress)     // → GateDelayResult
formatTrueValue(result, format)                       // 'txt' | 'csv' | 'json'
formatGateDelay(result, format)                       // 'txt' | 'csv' | 'json' | 'vcd'
```

`options`:

```js
{ delays, poOverrides, initialState: 'U' | 'steady', includeBranchesInTrace, maxEvents, maxTraceRows, autoSpacing }
```

**Phase 2 hooks**

- The model keeps the fault annotations of each line.
- Evaluation accepts an optional `forced` map (net → value), so stuck-at faults can be injected later without changing the core.

---

## 7. Web Workers

**Structure**

- `sim.worker.js` (a module worker) hosts the engine. `simClient.js` wraps it in a promise-based API for the UI.
- Anything that could take more than about 16 ms runs in the worker: parsing, statistics, both simulations, export formatting, and sample statistics.

**Results and data transfer**

- Results stay in the worker, keyed by `runId`. The UI asks for row windows (for virtualized tables) and for downsampled waveform segments. Results under about 5 MB may be transferred whole.
- Bulk data uses typed arrays and transferables. The trace is stored by column: `Int32Array time`, `Int32Array net`, `Uint8Array old`, `Uint8Array new`.

**Progress, cancel and errors**

- Progress messages are sent at most every 100 ms: `{ phase, simTime, eventsProcessed, queueSize, traceRows }`.
- **Cancel** calls `worker.terminate()` and then starts a new worker. The cancelled run's results are discarded.
  - SharedArrayBuffer isn't used, because GitHub Pages can't send the COOP/COEP headers it requires.
- Worker crashes appear as a Toast and a Diagnostics entry, and the worker is restarted automatically.
- **Optional:** a second worker for "run all samples", so a batch doesn't block interactive runs.

**Message protocol.** Every request is `{ id, type, payload }`. Every reply is `{ id, type: 'progress' | 'result' | 'error', payload }`.

| Request (UI → worker) | Payload | Result |
|---|---|---|
| `parseCircuit` | `{ text, fileName }` | `{ circuitId, summary, diagnostics }` |
| `parseStimulus` | `{ circuitId, text, kind }` | `{ stimulusId, summary, diagnostics }` |
| `generateStimulus` | `{ circuitId, preset, options }` | `{ stimulusId, text }` |
| `run` | `{ circuitId, stimulusId, mode: 'tv' \| 'delay' \| 'both', options }` | progress messages, then `{ runId, summary }` |
| `getRows` | `{ runId, view: 'tv' \| 'trace', start, count, filter }` | `{ rows, total }` |
| `getWaveform` | `{ runId, nets, t0, t1, pixels }` | `{ segments }` |
| `export` | `{ runId, format }` | `{ blob, fileName }` |

---

## 8. Application pages and UX

### 8.1 Global shell

**Header and footer**

- The header is custom, because HeroUI v3 has no Navbar. It contains:
  - the logo and name
  - links to Home, Simulator, Samples and Help
  - a theme switch (light / dark / system)
  - a link to the repo (`github.com/MohammadaminKafi/gate-wave`)
- On mobile, the links move into a `Drawer`.
- The footer shows the course information, team, app version and commit hash, and links.

**Routes** (hash-based)

| Route | Page |
|---|---|
| `#/` | Landing |
| `#/simulate` | Simulator |
| `#/samples` | Samples |
| `#/help/:section?` | Help |
| anything else | Not found |

**Deep links:** `#/simulate?sample=t&stimulus=pdf&mode=both&run=1` loads a sample and stimulus and can start the run.

**Feedback and keyboard shortcuts**

- Toasts report success and errors.
- Shortcuts:
  - `Ctrl/⌘+Enter`: run
  - `Esc`: cancel
  - `Ctrl/⌘+O`: open a circuit
  - `?`: show all shortcuts
- Values are always shown with both a color and their symbol (0, 1, U, Z), so they're readable without color.

### 8.2 Landing (`#/`)

- **Hero:**
  - app name and a one-line description
  - buttons:
    - **Try circuit t now**: opens the Simulator with `t` and the PDF waveform, then runs it
    - **Open simulator**
    - **Browse samples**
  - a small animated waveform or circuit (CSS/SVG) that respects `prefers-reduced-motion`
- **Feature cards:**
  - true-value simulation
  - event-driven gate-delay simulation (transport)
  - 4-valued logic
  - runs in your browser (Web Workers, no server)
  - import and export (TXT, CSV, JSON, VCD)
  - samples from the course repo
- **How it works**, in three steps: load a circuit → load or generate a stimulus → run and export.
- Course credit block.

### 8.3 Simulator (`#/simulate`)

Inputs are on the left and results on the right on desktop. On narrow screens they stack.

**Input slots:** circuit (`.isc`), input waveform and test patterns. Each slot offers:

- **Ways to load:**
  - a drop zone and a **Browse** button (React Aria `DropZone` / `FileTrigger`, styled with HeroUI tokens)
  - **Load sample**: a select listing the course repo's files
  - **Paste / edit**: a modal with a text area, line numbers and highlighted errors
  - **Load from URL**
- **A status chip** showing the file name, its size, and whether it's valid or has warnings or errors.
- **A diagnostics list** with line numbers. Clicking an entry opens the editor at that line.
- **For the two stimulus slots only:**
  - **Generate…**, with presets:
    - the PDF example (`t` only)
    - seeded random, N vectors
    - exhaustive (up to 12 PIs)
    - walking-one
    - all 0 / all 1
  - a spacing Δ for generated stimuli
  - **Download**

**Circuit overview card**

- name and source
- PI, PO and gate counts, with gate-type chips
- stems and branches
- depth and critical-path delay
- the list of POs, with a "mark as PO" override

**Run toolbar**

- Stimulus source: waveform or test patterns.
- Mode: true value, gate delay, or both. "Both" runs true value first and then gate delay on the same stimulus, as the PDF's output section asks.
- Run and Cancel buttons.
- A progress bar with live statistics.
- A Settings button that opens a drawer.

**Results tabs**

1. **Summary:**
   - PO values for each vector (true value)
   - final PO values and settle times (gate delay)
   - a consistency badge: "final state = true value of last vector ✓"
2. **Net values (true value):** a matrix of nets × vectors (can be transposed).
   - Filters: PI, PO, internal, branches.
   - Search by address or name.
   - Sticky header; virtualized.
3. **Time trace:** a virtualized table of time, net and old → new.
   - Filters: hide branches, POs only, net search, time range.
   - "Group by time" toggle.
4. **Waveforms:** a canvas timing diagram (custom component).
   - Shows PIs and POs by default; any net can be added.
   - 0 and 1 are low and high lines; U is a hatched band; Z is a dashed mid-line.
   - Zoom with the wheel or a pinch, pan by dragging, and fit to view.
   - A cursor shows every displayed value at its time, with markers at each stimulus time.
   - Export as SVG or PNG.
5. **Diagnostics & log:** parser warnings (such as the fanout-column mismatches), run warnings, and timings.

Every view has an empty state and a loading skeleton. **Run** stays disabled, with a tooltip giving the reason, until a valid circuit and a compatible stimulus are loaded.

### 8.4 Samples (`#/samples`)

**Sample cards:** one card per `.isc` file in the course repo. Each card shows:

- name and file size
- PI, PO and gate counts, with gate-type chips
- depth and critical delay, computed in the worker
- a source badge: Live, Cached or Snapshot

**Card actions:**

- Open in simulator
- Preview source (read-only modal)
- Download
- View on GitHub

**Page controls:** search and sort (by name, size, gates or PIs), a Refresh button, and a "last synced" time.

**Extra test circuits:** a separate section of bundled circuits, clearly labeled as not from the course repo:

- `c17` in ISCAS-85 format (NAND gates, `from` lines)
- an XOR/XNOR full adder
- gates with 3 or more inputs
- a deliberately broken file, to demonstrate the diagnostics

### 8.5 Help (`#/help`)

Accordion sections, each with an anchor link:

- Quick start
- `.isc` format, including the course-file quirks
- Stimulus format
- Logic values and truth tables
- Gate delays
- True-value algorithm
- Event-driven algorithm: transport delay, simultaneous events, and a worked example on `t` using the golden trace
- Fanout branch naming
- Import and export formats
- Settings
- Keyboard shortcuts
- Troubleshooting and FAQ
- About and credits

### 8.6 HeroUI v3 component map

| UI element | Component(s) |
|---|---|
| Header, navigation, mobile menu | custom header + `Link`, `Button`, `Drawer`, `Tooltip` |
| Theme switch | `Dropdown` or `ToggleButtonGroup` + `useTheme` |
| Feature and sample cards | `Card`, `Chip`, `Badge` |
| File slots | React Aria `DropZone` + `FileTrigger`, `Chip`, `Alert` |
| Source editor and preview | `Modal`, `TextArea`, `ScrollShadow` |
| Sample picker | `Select` or `ComboBox` |
| Mode and stimulus switches | `ToggleButtonGroup` or `Tabs` |
| Run and progress | `Button`, `ProgressBar`, `Spinner` |
| Results | `Tabs`, `Table` (virtualized), `SearchField`, `TagGroup`, `Pagination` |
| Export menu | `Dropdown` |
| Settings | `Drawer` + `NumberField`, `Switch`, `Select`, `Slider` |
| Notifications and confirmations | `Toast`, `AlertDialog` |
| Help | `Accordion` / `Disclosure`, `Kbd`, `Table`, `Breadcrumbs` |
| Loading | `Skeleton` |
| Waveform viewer | custom `<canvas>` component |

---

## 9. Built-in samples from GitHub

> **Changed after v1.1:** the app no longer fetches samples at run time. `npm run sync-samples`
> copies the course circuits and their manifest into `src/assets/samples/`, and every build ships
> those copies. The listing, content sources and caching below describe the original design.

**Source.** `src/config/samples.js` holds:

```js
{ owner: 'nassibehgolizadeh', repo: 'Test_Project_2025', ref: 'main', path: 'ProjectFiles', ext: '.isc' }
```

Changing it points the app at another repo or folder, for example for Phase 2 files.

**Listing.** The first source that works is used:

1. The GitHub Contents API: `https://api.github.com/repos/{owner}/{repo}/contents/{path}?ref={ref}`.
   - It supports CORS and returns `name`, `size`, `sha` and `download_url`.
   - Without authentication it allows 60 requests per hour per IP, so cache the listing.
2. The bundled snapshot manifest, `public/samples/manifest.json`.

**File content.** The first source that works is used:

1. `https://raw.githubusercontent.com/{owner}/{repo}/{ref}/{path}/{file}`
2. `https://cdn.jsdelivr.net/gh/{owner}/{repo}@{ref}/{path}/{file}` (a CDN mirror)
3. `public/samples/{file}` (the snapshot)

**Caching**

- Files are cached in IndexedDB (`idb-keyval`), keyed by path and `sha`.
- The listing expires after 6 hours, and **Refresh** bypasses the cache.
- If IndexedDB is unavailable, an in-memory cache is used.
- The Cache Storage API isn't used, because it requires a secure context and the development server uses plain HTTP (§14.1).

**Snapshot**

- `npm run sync-samples` downloads the files and a manifest (`name`, `size`, `sha`, `fetchedAt`) into `public/samples/`.
- CI runs it before every build, so the deployed site works even if GitHub's API is rate-limited.

**Stimulus presets.** The repo contains circuits only, so the app provides stimuli for each sample:

- the PDF example for `t`
- seeded random vectors (the seed is the circuit name, so results are reproducible)
- exhaustive vectors when the circuit has 12 or fewer PIs
- walking-one

**Feedback.** The UI shows where each loaded sample came from. If a source fails, a Toast offers a retry and the app moves to the next source automatically.

---

## 10. Import and export

### Import

| What | How | Notes |
|---|---|---|
| Circuit | upload, drag-and-drop, paste, URL, sample | `.isc` or `.txt`, detected by content |
| Waveform or test patterns | upload, drag-and-drop, paste, URL, generator | `.vec`, `.txt` or `.stim` |
| Session | upload `*.gatewave.json` | restores every input and setting |
| Several files at once | drop them together | each goes to its slot by content: `inpt` lines mean a circuit; an `Input:` header means a stimulus |

Files larger than 20 MB trigger a warning.

### Export

Every results tab has an Export menu. Exports are generated in the worker.

| Export | Format | Content |
|---|---|---|
| True-value report | `.txt` | readable report (format below) |
| True-value matrix | `.csv` | nets × vectors, with PI and PO marked |
| Time trace | `.txt` / `.csv` | time, net, old value, new value |
| Waveform | `.vcd` | Value Change Dump (IEEE 1364; U is written as `x`, Z as `z`). Opens in GTKWave or Surfer |
| Waveform image | `.svg` / `.png` | the current waveform view |
| Full results | `.json` | machine-readable results, including the settings used |
| Stimulus | `.vec` | the current stimulus, including any edited or generated one |
| Session | `.gatewave.json` | inputs and settings, plus results if selected |
| **Report pack** | `.zip` | everything above for one run, plus a README; ready for the course submission |

**File names** follow `<circuit>_<stimulus>_<mode>_<YYYYMMDD-HHmm>.<ext>`, using only letters, digits, `_`, `-` and `.`.

### Text formats

These are exact, and covered by snapshot tests.

**True value**

```text
GateWave true-value report
circuit  : t  (5 PI, 2 PO, 8 gates, 3 stems / 6 branches)
stimulus : t_pdf.vec  (2 vectors)
pi order : 3 1 5 2 4

vector 1  (time 0)  input 10110
  1=0  2=1  2_1=1  2_2=1  3=1  3_1=1  3_2=1  4=0  5=1  6=0
  7=1  8=1  8_1=1  8_2=1  9=0  10=1  11=1  12=1  13=1
  PO: 11=1  13=1
```

**Gate delay**

```text
GateWave gate-delay report (transport delay)
delays : NOT/INV=1  BUF/AND/NAND/OR/NOR=2  XOR/XNOR=3
time  net   old -> new
0     1     U -> 0
0     2     U -> 1
...
5     13    U -> 0
settled at t=5   changes=31
final    : 1=1  2=0  2_1=0 ...
PO final : 11=0  13=0
```

### Session file (schema v1)

```json
{
  "app": "gatewave",
  "schema": 1,
  "createdAt": "2026-12-11T12:00:00Z",
  "circuit":  { "name": "t", "source": "github:ProjectFiles/t.isc", "text": "..." },
  "waveform": { "name": "t_pdf.vec", "text": "..." },
  "patterns": null,
  "settings": {
    "delays": { "NOT": 1, "BUF": 2, "AND": 2, "NAND": 2, "OR": 2, "NOR": 2, "XOR": 3, "XNOR": 3 },
    "poOverrides": [], "includeBranchesInTrace": true, "maxEvents": 10000000
  },
  "results": null
}
```

A session with an unknown app or a newer schema is rejected with a clear message. Older schemas are migrated.

---

## 11. Settings and persistence

**Settings drawer**

- delay table, with **Reset to course defaults**
- auto-spacing Δ
- initial state: all U (default) or the steady state of the first vector
- trace options
- event and trace-row caps
- theme
- rows per page

**Storage**

| What | Where |
|---|---|
| Settings, theme, last route | `localStorage` |
| Last session (a Toast offers to restore it on load) | IndexedDB |
| Up to 10 recent files, each at most 1 MB | IndexedDB |
| Sample cache | IndexedDB |

**Other behavior**

- **Clear all local data** asks for confirmation in an `AlertDialog`.
- If the delay table differs from the course defaults, results show a banner and exports record the values used.

## 12. Non-functional requirements

**Performance** (inside the worker, on a mid-range laptop)

| Task | Target |
|---|---|
| Parse a 10,000-line `.isc` | under 200 ms |
| True-value simulation, 1,000 vectors × 5,000 gates | under 1 s |
| Gate-delay simulation | at least 1 M events per second |
| Main thread during runs | never blocked for more than 50 ms |

Tables are virtualized, and the waveform view is downsampled per pixel.

**Loading:** pages are code-split with `React.lazy`. The landing page loads less than 400 KB of gzipped JS.

**Determinism:** the same inputs and settings produce byte-identical exports.

**Accessibility**

- Everything is reachable by keyboard (React Aria) with visible focus.
- WCAG AA contrast in both themes.
- Values are never encoded by color alone.
- The trace table is the text alternative to the waveform view.
- Animations respect `prefers-reduced-motion`.

**Responsive:** works from 360 px wide. The simulator is fully usable from 1024 px; on phones it's comfortable for reading results.

**Browsers:** the last two versions of Chrome, Edge, Firefox and Safari. Module workers are required.

**Privacy:** files never leave the browser. The only network requests go to GitHub or jsDelivr for samples. There are no analytics and no cookies.

**i18n-ready:** UI strings live in `src/i18n/en.js`. Layout uses logical CSS properties, so it's ready for right-to-left languages.

**Robustness:** malformed input never crashes the app. Problems become diagnostics, and each page has an error boundary.

---

## 13. Project structure

```text
gate-wave/                 # github.com/MohammadaminKafi/gate-wave
├─ index.html
├─ vite.config.js
├─ package.json            # "name": "gate-wave", "engines": { "node": ">=22.12" }
├─ .nvmrc                  # lts/*
├─ .github/workflows/deploy.yml
├─ public/
│  ├─ favicon.svg
│  └─ samples/             # offline snapshot (generated by sync-samples)
│     ├─ manifest.json
│     └─ *.isc
├─ scripts/sync-samples.mjs
├─ cli/gatewave.mjs        # Node CLI that uses src/engine
├─ src/
│  ├─ main.jsx
│  ├─ App.jsx              # router + shell
│  ├─ styles/globals.css   # @import "tailwindcss"; @import "@heroui/styles";
│  ├─ config/              # samples.js, defaults.js (delays, limits)
│  ├─ i18n/en.js
│  ├─ engine/              # pure JS: no DOM, no React
│  │  ├─ logic.js
│  │  ├─ iscParser.js
│  │  ├─ circuit.js
│  │  ├─ stimulusParser.js
│  │  ├─ generators.js
│  │  ├─ priorityQueue.js
│  │  ├─ trueValueSim.js
│  │  ├─ eventSim.js
│  │  ├─ diagnostics.js
│  │  └─ formatters/       # text.js, csv.js, json.js, vcd.js, session.js
│  ├─ workers/
│  │  ├─ sim.worker.js
│  │  └─ simClient.js      # promise API, progress, cancel/respawn
│  ├─ services/            # samples.js, storage.js, files.js
│  ├─ state/store.js
│  ├─ pages/               # Landing.jsx, Simulator.jsx, Samples.jsx, Help.jsx, NotFound.jsx
│  └─ components/
│     ├─ layout/           # AppHeader, AppFooter, ThemeSwitch
│     ├─ inputs/           # FileSlot, SourceEditorModal, StimulusGenerator
│     ├─ results/          # SummaryTab, NetValuesTable, TraceTable, WaveformViewer, DiagnosticsPanel
│     └─ common/           # ValueBadge, ExportMenu, ShortcutSheet
└─ tests/
   ├─ fixtures/            # the 7 course files, c17.isc, full_adder.isc, wide_gates.isc,
   │                       # loop.isc, broken.isc, t_pdf.vec, t_spaced.vec
   ├─ engine/*.test.js
   └─ e2e/                 # optional Playwright tests
```

**CLI.** Running

```bash
npm run sim -- --circuit t.isc --stimulus t_pdf.vec --mode both --out outputs/t_pdf
```

writes the same files as the report pack.

---

## 14. Environments and deployment

### 14.1 Development on the server (port 59500)

**`vite.config.js`**

```js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const PORT = 59500;
const allowedHosts = (process.env.ALLOWED_HOSTS ?? '').split(',').map((h) => h.trim()).filter(Boolean);

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',          // '/<repo>/' on GitHub Pages
  plugins: [react(), tailwindcss()],
  server:  { host: '0.0.0.0', port: PORT, strictPort: true, allowedHosts },
  preview: { host: '0.0.0.0', port: PORT, strictPort: true, allowedHosts },
  worker:  { format: 'es' },
  build:   { target: 'es2022', sourcemap: process.env.SOURCEMAP === 'true' },
});
```

**`package.json` scripts**

```json
{
  "dev": "vite",
  "build": "vite build",
  "preview": "vite preview",
  "test": "vitest run",
  "test:watch": "vitest",
  "lint": "eslint .",
  "format": "prettier --write .",
  "sim": "node cli/gatewave.mjs",
  "sync-samples": "node scripts/sync-samples.mjs"
}
```

**Running it**

| Purpose | Command | URL |
|---|---|---|
| Development, with hot reload | `npm run dev` | `http://<server-ip>:59500/` |
| Staging (production build) | `npm run build && npm run preview` | `http://<server-ip>:59500/` |
| Keep it running | `pm2 start npm --name gate-wave -- run dev` (or `-- run preview`) | |

**Server notes**

- **Firewall:** open the port with `sudo ufw allow 59500/tcp`. Ideally allow only your own IP, since a dev server shouldn't be publicly exposed.
- **Hostnames:** IP addresses and `localhost` are allowed by default. To reach the server through a hostname, list it, for example `ALLOWED_HOSTS=dev.example.com npm run dev`. Don't use `allowedHosts: true`.
- **Reverse proxy:** behind one, also set `server.hmr.clientPort` so hot reload connects.
- **Secure-context limits:** `http://<ip>:59500` isn't a secure context. Over plain HTTP, the Clipboard API, Cache Storage, service workers (PWA) and `crypto.randomUUID()` are unavailable. Workers, IndexedDB, `localStorage`, file reading and downloads all work.
  - So feature-detect those four, and don't use `crypto.randomUUID()`.
  - To get a secure context during development, use an SSH tunnel: run `ssh -N -L 59500:localhost:59500 user@server` and open `http://localhost:59500`.

### 14.2 GitHub Pages release

- **Site URL and base path:** the site will be `https://mohammadaminkafi.github.io/gate-wave/`, so the build uses `BASE_PATH=/gate-wave/`. The workflow below computes it from the repo name, so renaming the repo needs no code change. A user site or custom domain would use `/` instead.
- **Routing:** hash routes keep deep links working without a `404.html` workaround. Workers load correctly because their URLs are built with `new URL(..., import.meta.url)`.
- **Setup (at release, §14.3):** in the repo, go to **Settings → Pages → Source** and choose **GitHub Actions**.
- **Workflow:** `.github/workflows/deploy.yml`. The action versions are the latest majors as of 2026-12-11.

```yaml
name: Deploy to GitHub Pages
on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: lts/*, cache: npm }
      - run: npm ci
      - run: npm test

  deploy:
    needs: test
    if: ${{ !github.event.repository.private }}   # skipped while the repo is private (before the deadline)
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: lts/*, cache: npm }
      - run: npm ci
      - run: npm run sync-samples
      - run: npm run build
        env:
          BASE_PATH: /${{ github.event.repository.name }}/
      - uses: actions/configure-pages@v6
      - uses: actions/upload-pages-artifact@v5
        with: { path: ./dist }
      - id: deployment
        uses: actions/deploy-pages@v5
```

**After each deployment,** open `https://mohammadaminkafi.github.io/gate-wave/` and check:

- the landing page loads
- **Try circuit t now** gives the §6.7 results
- the Samples page lists 7 circuits
- deep links work after a refresh

### 14.3 Academic integrity and release timing

The course rules give **a zero to both the person who copies and the person copied from**.

- **Current status:** on 2026-12-11, `MohammadaminKafi/gate-wave` was **public** (and still empty). Make it private before pushing any code: **Settings → General → Danger Zone → Change repository visibility**.
- GitHub Pages on a free plan requires a **public** repository. Even with GitHub Pro or the Student Pack, which allow Pages from a private repo, the **published site and its JavaScript are public**.
- **Plan:**
  1. Develop in the private repo; the server on port 59500 is enough for development and demos. The workflow's tests still run on every push, and its deploy job skips itself while the repo is private.
  2. After the submission deadline, or once the TA agrees: make the repo public, set **Settings → Pages → Source** to **GitHub Actions**, then push to `main` or run the workflow manually.
  3. Keep source maps off in public builds.

---

## 15. Testing and QA

**Unit tests (Vitest)**

- Logic: exhaustive tables for all 8 gate types, fanin 1–4, all four values.
- Parser:
  - every course-file quirk
  - every diagnostic code
  - CRLF and missing final newline
  - tabs
  - ISCAS-85 `from` lines
  - nodes defined out of order
- Branch naming.
- Stimulus parser: every STM code.
- Priority queue.

**Golden tests**

- Everything in §6.7: true value, both traces, and the exact text output.
- Snapshots of true-value results for all 7 course files, with seeded random stimuli.

**Property-based tests (`fast-check`).** On random acyclic circuits and random stimuli:

- (a) the final gate-delay state equals the true value of the last row;
- (b) the trace is identical with and without the `projected` optimization;
- (c) results don't change when events at the same time are shuffled;
- (d) every gate-output change at time t has a change on one of that gate's input pins (direct fanin or branch) at t − delay(gate).

**Targeted tests**

- **Simultaneous swap:** for AND(a, b), switch a 0→1 and b 1→0 at the same time. There must be no output event.
- **Transport pulse:** a 1-unit pulse on a PI must survive a chain of BUF gates.

**Worker tests:** message round-trips, cancel and restart, progress frequency.

**End-to-end (optional, Playwright):** landing → **Try circuit t now** → POs 11 = 0 and 13 = 0, and a 31-row trace → export CSV produces a download.

**CI:** tests run on every push and pull request, and deployment depends on them.

**Acceptance tests**

| ID | Criterion |
|---|---|
| AT-01 | All 7 course files parse with no errors. Derived statistics match §6.2. Warnings match the documented quirks. |
| AT-02 | ISCAS-85 `c17`, with `from` lines, parses and matches its known truth table. |
| AT-03 | `t` branch names and connections match §6.2. |
| AT-04 | Logic matches §6.3 for every gate type, fanin 1–4, including Z read as U. |
| AT-05 | The PDF waveform parses, and PI order 3 1 5 2 4 is applied correctly. |
| AT-06 | True-value results for `t` match §6.7 for both vectors, and every net is reported. |
| AT-07 | Gate-delay traces for `t` match §6.7 row for row. Settle times: 5 (`t_pdf`); 7 and 14 (`t_spaced`). |
| AT-08 | The priority queue orders by (time, seq) and matches a sorted reference over 1 M random operations. |
| AT-09 | A pulse shorter than a gate delay propagates. Traces are identical with and without the `projected` check. |
| AT-10 | The simultaneous-swap test passes, and `t_spaced` has no event on net 8 after t = 3. |
| AT-11 | The final gate-delay state equals the true value of the last vector, for every sample with random stimuli. |
| AT-12 | Each malformed-input fixture gives the expected diagnostic, with no crash. |
| AT-13 | A test-pattern file runs in both true-value and gate-delay modes. |
| AT-14 | The report pack for `t` with two stimulus sets contains true-value and gate-delay outputs for both. |
| AT-15 | The app works at `http://<server>:59500` (dev and preview) and at `https://mohammadaminkafi.github.io/gate-wave/`, with working deep links, workers and samples. |
| AT-16 | During a 1 M-event run there is no main-thread task over 50 ms, and Cancel stops the run within 200 ms. |

---

## 16. Milestones

| Milestone | Content | Done when |
|---|---|---|
| **M0** Setup | Repo, Vite + React + HeroUI + Tailwind, ESLint/Prettier, Vitest, CI, dev server on 59500 | Empty shell with routes and theme switch reachable at `:59500` |
| **M1** Engine I | Logic, `.isc` parser, circuit model, stimulus parser, true-value simulation, CLI | AT-01 to AT-06, AT-12 |
| **M2** Engine II | Priority queue, event simulation, formatters (txt, csv, json, vcd) | AT-07 to AT-11, AT-13 |
| **M3** Simulator page | Worker layer, input slots, Run, Summary / Net values / Trace tabs, diagnostics | Full `t` flow works in the browser |
| **M4** Viewer & export | Waveform viewer, every export, session import/export, report pack | AT-14 |
| **M5** Other pages | Samples (live GitHub + fallbacks), Help, Landing | Every sample opens and runs |
| **M6** Polish & release | Accessibility, performance, responsive layout, Pages workflow, course report | AT-15, AT-16; publish after the deadline (§14.3) |

## 17. Course submission checklist

- [ ] The report PDF explains:
  - [ ] how the `.isc` file is read
  - [ ] how inputs are applied
  - [ ] how every net and output is computed
  - [ ] the delay simulation: priority queue, transport delay, simultaneous events
- [ ] The report shows circuit `t` with **two different stimulus sets**: true value first, then gate delay, reported separately.
- [ ] Program files: the source without `node_modules` or `dist`.
- [ ] Output files: the report pack or the CLI outputs.
- [ ] A README with:
  - [ ] how to run: `npm ci && npm run preview`, then open `http://localhost:59500`, or use `npm run sim -- …`
  - [ ] the repo link (`github.com/MohammadaminKafi/gate-wave`) and the live URL, if already published
- [ ] The README notes that a built Vite app **can't be opened by double-clicking `index.html`**, because browsers block module scripts and workers on `file://`. The run command or the CLI (or the optional single-file build) must be used instead.
- [ ] The archive is named `Testability-P1(<sn1>-<sn2>).zip` (or `.rar`) and uploaded to CW before the deadline.

## 18. Assumptions and open questions

Confirm these with the TA at nassibeh.golizadeh@ce.sharif.edu.

| # | Assumption in this spec | Question for the TA |
|---|---|---|
| A1 | POs are the nets with zero fanout. | `b1`'s header says 4 POs, but the connections give 3 (10, 18, 19). Which net is the 4th? |
| A2 | Fanout branches are zero-delay wires and appear in every report. | Should branches be listed in the true-value report and the trace? |
| A3 | Branches are numbered by the order of the gates they feed in the file, then by pin order. | Is a particular numbering order expected? |
| A4 | Z at a gate input acts as U; gates never output Z. | Is that the intended Z behavior? |
| A5 | Every net starts at U in gate-delay simulation. | Should the simulation start from U, or from a steady state? |
| A6 | `Input:` and `time` may appear literally in the header; times are strictly increasing integers. | What exactly does the waveform file look like (tabs, header line)? |
| A7 | Test-pattern files share the layout and may include times; true value is their default mode. | How should the test-pattern file be used in Phase 1? |
| A8 | `.isc` files contain no delays; delays always come from the table (the PDF's note). | — |
| A9 | The trace lists only real value changes, sorted by net order within each time step. | Is there a required output layout? |

## 19. Glossary

| Term | Meaning |
|---|---|
| **PI / PO** | primary input / primary output |
| **Net** | a signal: a PI, a gate output, or a branch |
| **Stem / branch** | a net that feeds two or more gate pins / one of its per-pin copies (`net_k`) |
| **Fanin / fanout** | the nets feeding a gate / the pins a net feeds |
| **Levelization** | assigning each gate its depth from the PIs |
| **True-value simulation** | zero-delay evaluation of each vector |
| **Event** | a scheduled value change of a net at a given time |
| **Transport delay** | the output reproduces every input change after the delay, including short pulses |
| **Inertial delay** | pulses shorter than the delay are filtered out (not used here) |
| **Settle time** | the time of the last change after an input change |
| **U / Z** | unknown / high impedance |
| **VCD** | Value Change Dump, a standard waveform file format |

---

## Appendix A — Reference files

**`t.isc`** (course repo; the comment header is abridged)

```text
*  Circuit: t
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
     8    12
```

The same circuit as Boolean equations:

```text
6 = NOT 3     7 = NOT 4     8 = 6 OR 7     9 = 1 AND 3
10 = 2 AND 8  11 = 9 OR 10 (PO)  12 = 2 OR 5  13 = 8 AND 12 (PO)
```

**`t_pdf.vec`**

```text
Input: 3 1 5 2 4 time
10110 0
01001 1
```

**`t_spaced.vec`**

```text
Input: 3 1 5 2 4 time
10110 0
01001 10
```

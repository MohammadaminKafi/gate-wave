import { expect, openHash, test } from './fixtures.js';
import { randomCircuitText, randomStimulusText } from '../scripts/lib/randomCircuit.mjs';

// AT-16: during a 1 M-event run there is no main-thread task over 50 ms, and Cancel stops a
// run within 200 ms. Times are measured inside the page (performance.now()).

const big = randomCircuitText({
  seed: 21,
  pis: 64,
  gates: 2000,
  maxFanin: 3,
  window: 3,
  name: 'perf2000',
});
const stim = randomStimulusText(9, big.pis, { rows: 1000, timed: false, uz: 0, permute: false });

// Timing thresholds are meaningless on shared CI runners: run these locally (npm run e2e).
test.skip(!!process.env.CI, 'timing-sensitive; run locally');

async function instrument(page) {
  await page.addInitScript(() => {
    // Branches hidden and high limits, so the run is a complete ~1.4 M-event simulation.
    localStorage.setItem(
      'gatewave:settings',
      JSON.stringify({
        state: { includeBranchesInTrace: false, maxTraceRows: 50_000_000, maxEvents: 100_000_000 },
        version: 1,
      }),
    );
    window.__longTasks = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__longTasks.push([e.startTime, e.duration]);
    }).observe({ type: 'longtask', buffered: true });
    window.__run = { start: null, end: null, esc: null };
    addEventListener(
      'keydown',
      (e) => e.key === 'Escape' && (window.__run.esc = performance.now()),
      true,
    );
    new MutationObserver(() => {
      const running = [...document.querySelectorAll('button')].some((b) =>
        b.textContent.trim().startsWith('Cancel'),
      );
      if (running && window.__run.start == null) window.__run.start = performance.now();
      if (!running && window.__run.start != null && window.__run.end == null)
        window.__run.end = performance.now();
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
}

async function loadBig(page) {
  await openHash(page, '#/simulate');
  await page
    .getByTestId('slot-circuit')
    .locator('input[type=file]')
    .setInputFiles({ name: 'perf2000.isc', mimeType: 'text/plain', buffer: Buffer.from(big.text) });
  await expect(page.getByTestId('slot-circuit')).toContainText('perf2000.isc');
  await page
    .getByTestId('slot-waveform')
    .locator('input[type=file]')
    .setInputFiles({ name: 'perf.vec', mimeType: 'text/plain', buffer: Buffer.from(stim) });
  await expect(page.getByTestId('slot-waveform')).toContainText(/Valid/);
  await page.getByRole('radio', { name: 'Gate delay' }).click();
}

test('AT-16: the main thread stays free during a 1 M-event run', async ({ page }) => {
  await instrument(page);
  await loadBig(page);
  await page.evaluate(() => (window.__run = { start: null, end: null, esc: null }));
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.getByText(/Settled at t=\d+ after [\d,]+ changes/)).toBeVisible({
    timeout: 60_000,
  });
  const { run, tasks, events } = await page.evaluate(() => ({
    run: window.__run,
    tasks: window.__longTasks,
    events: document.body.innerText.match(/Events processed\s+([\d,]+)/)?.[1],
  }));
  expect(Number(events.replaceAll(',', ''))).toBeGreaterThan(1_000_000);
  expect(run.start).not.toBeNull();
  expect(run.end).not.toBeNull();
  const during = tasks.filter(([s, d]) => s >= run.start && s + d < run.end);
  const finalRender = tasks.filter(([s, d]) => s + d >= run.end && s <= run.end + 50);
  console.log(
    `run ${(run.end - run.start).toFixed(0)} ms; long tasks during the run: ${JSON.stringify(during)}; result render: ${JSON.stringify(finalRender)}`,
  );
  expect(during.filter(([, d]) => d > 50)).toEqual([]);
  expect(finalRender.every(([, d]) => d < 400)).toBe(true);
});

test('AT-16: Cancel stops a running simulation within 200 ms', async ({ page }) => {
  await instrument(page);
  await loadBig(page);
  // A longer run: both modes over the same 1000 vectors.
  await page.getByRole('radio', { name: 'Both' }).click();
  await page.evaluate(() => (window.__run = { start: null, end: null, esc: null }));
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.getByRole('button', { name: /^Cancel/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Simulation cancelled')).toBeVisible();
  const run = await page.evaluate(() => window.__run);
  console.log(`cancel latency ${(run.end - run.esc).toFixed(1)} ms`);
  expect(run.esc).not.toBeNull();
  expect(run.end).not.toBeNull();
  expect(run.end - run.esc).toBeLessThan(200);
});

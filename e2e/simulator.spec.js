import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, openHash, test } from './fixtures.js';

const fixture = (p) => fileURLToPath(new URL(`../tests/fixtures/${p}`, import.meta.url));

test('deep link: t with the PDF waveform gives the golden results (spec §6.7)', async ({
  page,
}) => {
  await openHash(page, '#/simulate?sample=t&stimulus=pdf&mode=both&run=1');
  await expect(page.getByText('Settled at t=5 after 31 changes.')).toBeVisible();
  await expect(page.getByText('Final state = true value of the last vector ✓')).toBeVisible();
  // The sample ships with the app (the fixture fails the test on any request to GitHub).
  await expect(page.getByTestId('slot-circuit')).toContainText('Course sample');

  await page.getByRole('tab', { name: 'Time trace' }).click();
  await expect(page.getByText('1–31 of 31 changes')).toBeVisible();

  await page.getByText('POs only', { exact: true }).click();
  await expect(page.getByText('1–2 of 2 changes (filtered from 31)')).toBeVisible();
});

test('export: the time trace downloads as CSV with 31 rows', async ({ page }) => {
  await openHash(page, '#/simulate?sample=t&stimulus=pdf&mode=both&run=1');
  await expect(page.getByText('Settled at t=5 after 31 changes.')).toBeVisible();
  await page.getByRole('button', { name: /^Export/ }).click();
  const downloadPromise = page.waitForEvent('download');
  await page
    .getByRole('dialog', { name: 'Export' })
    .getByRole('group', { name: 'Gate delay' })
    .getByRole('button', { name: 'Trace CSV' })
    .click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^t_pdf_delay_trace_\d{8}-\d{4}\.csv$/);
  const text = readFileSync(await download.path(), 'utf8');
  expect(text.trim().split('\n')).toHaveLength(32);
  expect(text.startsWith('time,net,old,new\n0,1,U,0\n')).toBe(true);
});

test('uploads: a test-pattern file runs in both modes (AT-13)', async ({ page }) => {
  await openHash(page, '#/simulate');
  await page
    .getByTestId('slot-circuit')
    .locator('input[type=file]')
    .setInputFiles(fixture('course/t.isc'));
  await expect(page.getByTestId('slot-circuit')).toContainText('Valid · 3 warnings');
  await page
    .getByTestId('slot-patterns')
    .locator('input[type=file]')
    .setInputFiles(fixture('t_spaced.vec'));
  await expect(page.getByTestId('slot-patterns')).toContainText('Valid');

  await page.getByRole('radio', { name: 'Test patterns' }).click();
  await expect(page.getByRole('radio', { name: 'True value' })).toBeChecked();
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(
    page.getByText('Primary outputs of each vector, evaluated with zero delay.'),
  ).toBeVisible();

  await page.getByRole('radio', { name: 'Gate delay' }).click();
  await page.keyboard.press('Control+Enter');
  await expect(page.getByText('Settled at t=14 after 34 changes.')).toBeVisible();
});

test('a wrong drop is rerouted, and parse errors show line numbers', async ({ page }) => {
  await openHash(page, '#/simulate');
  // A circuit given to the waveform slot goes to the circuit slot.
  await page
    .getByTestId('slot-waveform')
    .locator('input[type=file]')
    .setInputFiles(fixture('course/t.isc'));
  await expect(page.getByTestId('slot-circuit')).toContainText('t.isc');
  await page
    .getByTestId('slot-circuit')
    .locator('input[type=file]')
    .setInputFiles(fixture('loop.isc'));
  await expect(page.getByTestId('slot-circuit')).toContainText('1 error');
  await expect(page.getByTestId('slot-circuit')).toContainText('ISC-E05');
});

test('cancel stops a long run quickly and keeps the previous results', async ({ page }) => {
  const { randomCircuitText, randomStimulusText } =
    await import('../scripts/lib/randomCircuit.mjs');
  // A 5000-gate chain with one output: 100,000 vectors keep the worker busy for seconds.
  const big = randomCircuitText({
    seed: 11,
    pis: 64,
    gates: 5000,
    maxFanin: 3,
    window: 1,
    name: 'chain5000',
  });
  const stim = randomStimulusText(5, big.pis, {
    rows: 100_000,
    timed: false,
    uz: 0,
    permute: false,
  });

  await openHash(page, '#/simulate?sample=t&stimulus=pdf&mode=both&run=1');
  await expect(page.getByText('Settled at t=5 after 31 changes.')).toBeVisible();

  await page
    .getByTestId('slot-circuit')
    .locator('input[type=file]')
    .setInputFiles({
      name: 'chain5000.isc',
      mimeType: 'text/plain',
      buffer: Buffer.from(big.text),
    });
  await expect(page.getByTestId('slot-circuit')).toContainText('chain5000.isc');
  await page
    .getByTestId('slot-waveform')
    .locator('input[type=file]')
    .setInputFiles({
      name: 'many.vec',
      mimeType: 'text/plain',
      buffer: Buffer.from(stim),
    });
  await expect(page.getByTestId('slot-waveform')).toContainText(/Valid/);
  await page.getByRole('button', { name: /^Run/ }).click();
  await expect(page.getByText(/True value: [\d,]+ \/ 100,000 vectors/)).toBeVisible();

  const t0 = Date.now();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Run/ })).toBeVisible();
  expect(Date.now() - t0).toBeLessThan(1000);
  await expect(page.getByText('Simulation cancelled')).toBeVisible();
  // The previous run's results are still there (stale, because the inputs changed).
  await expect(page.getByText('Results: t · t_pdf.vec')).toBeVisible();
  await expect(page.getByText('Inputs or settings changed since this run')).toBeVisible();
  await page.getByRole('tab', { name: 'Time trace' }).click();
  await expect(page.getByText('1–31 of 31 changes')).toBeVisible();
});

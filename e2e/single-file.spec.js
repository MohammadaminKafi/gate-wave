import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from './fixtures.js';

// The offline single-file build (npm run build:single) must work when opened from file://.
const file = fileURLToPath(new URL('../dist-single/index.html', import.meta.url));

test('single-file build runs from file:// with the embedded samples', async ({ page }) => {
  test.skip(!existsSync(file), 'run "npm run build:single" first');
  await page.goto(
    `file://${file}#/simulate?sample=t&stimulus=pdf&patterns=pdf-spaced&mode=both&run=1`,
  );
  await expect(page.getByText('Settled at t=5 after 31 changes.')).toBeVisible();
  await expect(page.getByTestId('slot-circuit')).toContainText('Snapshot');
  expect(page.workers().length).toBeGreaterThan(0);
  await page.getByRole('tab', { name: 'Waveforms' }).click();
  await expect(page.getByRole('img', { name: /Timing diagram/ })).toBeVisible();
  await page.goto(`file://${file}#/samples`);
  await expect(page.getByTestId('sample-newtag.isc')).toContainText('Snapshot');
});

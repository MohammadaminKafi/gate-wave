import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, openHash, test } from './fixtures.js';

const samplesDir = fileURLToPath(new URL('../public/samples/', import.meta.url));
const manifest = JSON.parse(readFileSync(`${samplesDir}manifest.json`, 'utf8'));

test('landing: "Try circuit t now" runs t with both course stimuli', async ({ page }) => {
  await openHash(page, '#/');
  await expect(page.getByRole('heading', { name: 'GateWave' })).toBeVisible();
  await page.getByRole('link', { name: 'Try circuit t now' }).click();
  await expect(page.getByText('Settled at t=5 after 31 changes.')).toBeVisible();
  await expect(page.getByTestId('slot-patterns')).toContainText('t_spaced.vec');
  await expect(page.getByText('Results: t · t_pdf.vec')).toBeVisible();
});

test('samples offline: the bundled snapshot serves all 7 course files', async ({ page }) => {
  await openHash(page, '#/samples');
  await expect(page.getByText('GitHub is unreachable')).toBeVisible();
  for (const f of manifest.files) {
    await expect(page.getByTestId(`sample-${f.name}`)).toContainText('Snapshot');
  }
  await expect(page.getByTestId('sample-b1.isc')).toContainText('16');
  await page.getByRole('link', { name: 'Open b1.isc in the simulator' }).click();
  await expect(page.getByTestId('slot-circuit')).toContainText('b1.isc');
  await expect(page.getByTestId('slot-circuit')).toContainText('Valid · 6 warnings');
});

test('samples live (GitHub mocked): Live first, then Cached', async ({ page }) => {
  await page.route(/api\.github\.com\/repos\/.*\/contents\//, (route) =>
    route.fulfill({
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(
        manifest.files.map((f) => ({ type: 'file', name: f.name, size: f.size, sha: f.sha })),
      ),
    }),
  );
  await page.route(/raw\.githubusercontent\.com\/.*\.isc$/, (route) => {
    const name = route.request().url().split('/').pop();
    return route.fulfill({
      contentType: 'text/plain',
      headers: { 'access-control-allow-origin': '*' },
      body: readFileSync(`${samplesDir}${name}`),
    });
  });
  await openHash(page, '#/samples');
  await expect(page.getByTestId('sample-t.isc')).toContainText('Live');
  await expect(page.getByText(/Listing: live/)).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('sample-t.isc')).toContainText('Cached');
  await expect(page.getByText(/Listing: cached/)).toBeVisible();
  expect(readdirSync(samplesDir).filter((f) => f.endsWith('.isc'))).toHaveLength(7);
});

test('samples: run all passes the consistency check for every circuit', async ({ page }) => {
  await openHash(page, '#/samples');
  await expect(page.getByTestId('sample-t.isc')).toContainText('PI');
  await page.getByRole('button', { name: /Run all \(7\)/ }).click();
  const table = page
    .getByRole('grid', { name: 'Batch results' })
    .or(page.getByRole('table', { name: 'Batch results' }));
  await expect(table).toBeVisible();
  await expect(table.getByText('✓ yes')).toHaveCount(7);
});

test('help: a section link opens and scrolls to that section', async ({ page }) => {
  await openHash(page, '#/help/event-driven');
  await expect(page.getByText('Worked example: circuit t')).toBeVisible();
  await expect(page.getByText('Times 0 and 1: 31 changes, settled at t = 5')).toBeVisible();
  await expect(page.getByText('Times 0 and 10: 34 changes, settled at t = 14')).toBeVisible();
  await page.getByRole('button', { name: 'Logic values and truth tables' }).click();
  await expect(page).toHaveURL(/#\/help\/logic$/);
});

test('unknown routes show the 404 page', async ({ page }) => {
  await openHash(page, '#/no/such/page');
  await expect(page.getByText('Page not found')).toBeVisible();
});

test('mobile (360 px): the menu drawer navigates', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openHash(page, '#/');
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Samples' }).click();
  await expect(page.getByRole('heading', { name: 'Samples' })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

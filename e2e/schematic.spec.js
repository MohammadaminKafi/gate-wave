import { readFileSync } from 'node:fs';
import { expect, openHash, test } from './fixtures.js';

const T_PDF = '#/simulate?sample=t&stimulus=pdf&mode=both&run=1&tab=schematic';

/** A gate of the diagram, found by its tooltip ("Gate 8 (OR) …"). */
const gate = (page, name) =>
  page
    .locator('.gw-sch-gate')
    .filter({ has: page.locator('title', { hasText: new RegExp(`^Gate ${name} \\(`) }) })
    .locator('.gw-sch-body')
    .first();

test('schematic: the value of every gate input and output at a chosen time', async ({ page }) => {
  await openHash(page, T_PDF);
  await expect(page.getByRole('img', { name: /^Schematic of t: 8 gates/ })).toBeVisible();
  await expect(page.getByText('t = 7: no change at this time.')).toBeVisible();
  await expect(page.getByText('Vector 2 of 2, applied at t = 1:')).toBeVisible();

  // Step back to t = 3, where 8, 10 and 12 change.
  await page.getByRole('button', { name: 'Previous change' }).click();
  await expect(page.getByText('t = 5: 2 nets change (highlighted).')).toBeVisible();
  await page.getByRole('button', { name: 'Previous change' }).click();
  await expect(page.getByText('t = 3: 3 nets change (highlighted).')).toBeVisible();
  const diagram = page.getByRole('img', { name: /^Schematic of t/ });
  await expect(diagram.locator('.gw-sch-halo')).toHaveCount(3);

  await gate(page, '8').click();
  const details = page.getByRole('region', { name: 'Selected gate or net' });
  await expect(details.getByRole('heading', { name: 'Gate 8 · OR · level 2' })).toBeVisible();
  await expect(details.getByRole('row', { name: /Input 1 6 1/ })).toBeVisible();
  await expect(details.getByRole('row', { name: /Input 2 7 0/ })).toBeVisible();
  await expect(details.getByRole('row', { name: 'Output 8 U to 1' })).toBeVisible();
  // Follow a connection: net 6 is driven by NOT gate 6.
  await details.getByRole('button', { name: '6', exact: true }).click();
  await expect(details.getByRole('heading', { name: 'Net 6' })).toBeVisible();
  await expect(details.getByText('Driven by:')).toBeVisible();

  // The same values as a table, for every gate.
  await page.getByRole('radio', { name: 'Gates table' }).click();
  const table = page.getByRole('table', { name: 'Gates with their input and output values' });
  await expect(table.getByRole('row')).toHaveCount(9);
  await page.getByText('Only outputs that change at this time').click();
  await expect(table.getByRole('row')).toHaveCount(4);
  await expect(page.getByText('3 of 8 gates')).toBeVisible();

  // True value: one vector at a time.
  await page.getByRole('radio', { name: 'Diagram' }).click();
  await page.getByRole('radio', { name: 'True value (vector)' }).click();
  await expect(page.getByText('01001', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Previous vector' }).click();
  await expect(page.getByText('10110', { exact: true })).toBeVisible();

  // SVG export with the values shown.
  await page.getByRole('radio', { name: 'Gate delay (time)' }).click();
  await expect(page.getByText('t = 3: 3 nets change (highlighted).')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'SVG' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^t_pdf_schematic_\d{8}-\d{4}\.svg$/);
  const svg = readFileSync(await file.path(), 'utf8');
  expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
  expect(svg).toContain('t: schematic · values at t = 3 (gate delay)');
});

test('schematic: pan, zoom, fan-in cone and the time deep link', async ({ page }) => {
  await openHash(page, `${T_PDF}&time=2`);
  await expect(page.getByText('t = 2: 4 nets change (highlighted).')).toBeVisible();
  // The chosen time survives a visit to another tab.
  await page.getByRole('tab', { name: 'Summary' }).click();
  await page.getByRole('tab', { name: 'Schematic' }).click();
  await expect(page.getByText('t = 2: 4 nets change (highlighted).')).toBeVisible();
  const diagram = page.getByRole('img', { name: /^Schematic of t/ });
  const zoom = page.getByRole('group', { name: 'Zoom' }).getByText(/%$/);
  const before = await zoom.textContent();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(zoom).not.toHaveText(before);
  await diagram.focus();
  await page.keyboard.press('0');
  await expect(zoom).toHaveText(before);

  await page.getByRole('textbox', { name: 'Net whose fan-in cone to show' }).fill('13');
  await page.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(page.getByRole('img', { name: /fan-in cone of 13: 5 gates/ })).toBeVisible();
  await page.getByRole('textbox', { name: 'Net whose fan-in cone to show' }).fill('nope');
  await page.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(page.getByText('No net "nope".')).toBeVisible();
});

test('the waveform cursor opens the schematic at that time', async ({ page }) => {
  await openHash(page, '#/simulate?sample=t&stimulus=pdf-spaced&mode=both&run=1&tab=waves');
  const canvas = page.getByRole('img', { name: /Timing diagram/ });
  await expect(canvas).toBeVisible();
  await canvas.click({ position: { x: 600, y: 60 } });
  const cursor = await page.getByText(/^Cursor t = /).textContent();
  const time = Math.round(Number(cursor.replace('Cursor t = ', '')));
  await page.getByRole('button', { name: 'Show the circuit at this time' }).click();
  await expect(page.getByRole('tab', { name: 'Schematic' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('textbox', { name: 'Time' })).toHaveValue(String(time));
  await expect(page.getByText(new RegExp(`^t = ${time}: `))).toBeVisible();
});

test('the circuit card shows the structure before any run', async ({ page }) => {
  await openHash(page, '#/simulate?sample=t');
  await page.getByRole('button', { name: 'Schematic', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Schematic of t' })).toBeVisible();
  await expect(dialog.getByRole('img', { name: /^Schematic of t: 8 gates/ })).toBeVisible();
  await gate(page, '13').click();
  await expect(dialog.getByRole('heading', { name: 'Gate 13 · AND · level 3' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Show its fan-in cone' }).click();
  await expect(dialog.getByRole('img', { name: /fan-in cone of 13: 5 gates/ })).toBeVisible();
  await dialog.getByRole('button', { name: /close/i }).first().click();
  await expect(dialog).toBeHidden();
});

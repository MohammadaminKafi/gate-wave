import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { expect, openHash, test } from './fixtures.js';

const T_BOTH = '#/simulate?sample=t&stimulus=pdf&patterns=pdf-spaced&mode=both&run=1';

/** Downloads one file from the Export panel; `group` is its heading (True value, Gate delay…). */
async function exportItem(page, name, group) {
  await page.getByRole('button', { name: /^Export/ }).click();
  const panel = page.getByRole('dialog', { name: 'Export' });
  const download = page.waitForEvent('download');
  await (group ? panel.getByRole('group', { name: group }) : panel)
    .getByRole('button', { name })
    .click();
  await expect(panel).toBeHidden();
  return download;
}

test('report pack for t with two stimulus sets (AT-14)', async ({ page }) => {
  await openHash(page, T_BOTH);
  await expect(page.getByText('Settled at t=5 after 31 changes.')).toBeVisible();
  const download = await exportItem(page, 'Report pack ZIP');
  expect(download.suggestedFilename()).toMatch(/^t_report_\d{8}-\d{4}\.zip$/);
  const files = unzipSync(readFileSync(await download.path()));
  const names = Object.keys(files);
  for (const base of ['t_pdf', 't_spaced']) {
    for (const suffix of [
      'tv.txt',
      'tv.csv',
      'tv.json',
      'delay.txt',
      'delay_trace.csv',
      'delay.json',
      'delay.vcd',
      'waveform.svg',
    ]) {
      expect(names).toContain(`${base}/${base}_${suffix}`);
    }
  }
  expect(names).toEqual(
    expect.arrayContaining(['README.txt', 'inputs/t.isc', 'session.gatewave.json']),
  );
  expect(strFromU8(files['t_pdf/t_pdf_delay.txt'])).toContain('settled at t=5   changes=31');
  expect(strFromU8(files['t_spaced/t_spaced_delay.txt'])).toContain('settled at t=14   changes=34');
  expect(strFromU8(files['t_spaced/t_spaced_tv.txt'])).toContain(
    'vector 2  (time 10)  input 01001',
  );
});

test('exports are byte-identical when repeated (spec §12)', async ({ page }) => {
  await openHash(page, T_BOTH);
  await expect(page.getByText('Settled at t=5 after 31 changes.')).toBeVisible();
  const a = readFileSync(await (await exportItem(page, 'Waves VCD', 'Gate delay')).path());
  const b = readFileSync(await (await exportItem(page, 'Waves VCD', 'Gate delay')).path());
  expect(a.equals(b)).toBe(true);
  expect(a.toString().startsWith('$comment')).toBe(true);
});

test('session: save, then open it in a fresh page', async ({ page, context }) => {
  await openHash(page, T_BOTH);
  await expect(page.getByText('Settled at t=5 after 31 changes.')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save session' }).click();
  const file = await (await download).path();
  const session = JSON.parse(readFileSync(file, 'utf8'));
  expect(session).toMatchObject({
    app: 'gatewave',
    schema: 1,
    circuit: { name: 't.isc' },
    waveform: { name: 't_pdf.vec' },
  });

  const fresh = await context.newPage();
  await openHash(fresh, '#/simulate');
  await fresh.evaluate(() => new Promise((r) => setTimeout(r, 50)));
  const chooser = fresh.waitForEvent('filechooser');
  await fresh.getByRole('button', { name: 'Open…' }).click();
  await (await chooser).setFiles(file);
  await expect(fresh.getByTestId('slot-circuit')).toContainText('t.isc');
  await expect(fresh.getByTestId('slot-waveform')).toContainText('t_pdf.vec');
  await expect(fresh.getByTestId('slot-patterns')).toContainText('t_spaced.vec');
});

test('the last session is offered for restore after a reload', async ({ page }) => {
  await openHash(page, T_BOTH);
  await expect(page.getByText('Settled at t=5 after 31 changes.')).toBeVisible();
  await page.waitForTimeout(1200); // debounced save
  await openHash(page, '#/');
  await page.reload();
  await openHash(page, '#/simulate');
  await expect(page.getByText('Restore your last session?')).toBeVisible();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByTestId('slot-circuit')).toContainText('t.isc');
  await expect(page.getByTestId('slot-patterns')).toContainText('t_spaced.vec');
});

test('waveform viewer draws and exports an SVG', async ({ page }) => {
  await openHash(page, '#/simulate?sample=t&stimulus=pdf-spaced&mode=both&run=1&tab=waves');
  const canvas = page.getByRole('img', { name: /Timing diagram of 7 nets/ });
  await expect(canvas).toBeVisible();
  await canvas.click({ position: { x: 600, y: 60 } });
  await expect(page.getByText(/Cursor t = /)).toBeVisible();
  await page.getByRole('button', { name: /^Image/ }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: /SVG/ }).click();
  const svg = readFileSync(await (await download).path(), 'utf8');
  expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
  expect(svg).toContain('t / t_spaced.vec');
});

test('waveform viewer: two-finger pinch zooms around the fingers', async ({ page }) => {
  await openHash(page, '#/simulate?sample=t&stimulus=pdf-spaced&mode=both&run=1&tab=waves');
  const canvas = page.getByRole('img', { name: /Timing diagram/ });
  await expect(canvas).toBeVisible();
  await expect(page.getByText('t = 0.0 … 16.0')).toBeVisible();
  await canvas.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const fire = (type, id, x) =>
      el.dispatchEvent(
        new PointerEvent(type, {
          pointerId: id,
          clientX: r.left + x,
          clientY: r.top + 60,
          bubbles: true,
          pointerType: 'touch',
          isPrimary: id === 1,
        }),
      );
    fire('pointerdown', 1, 400);
    fire('pointerdown', 2, 600);
    fire('pointermove', 2, 800); // fingers spread: zoom in
    fire('pointerup', 2, 800);
    fire('pointerup', 1, 400);
  });
  const label = await page.getByText(/^t = [\d.]+ … [\d.]+$/).textContent();
  const [, a, b] = label.match(/t = ([\d.]+) … ([\d.]+)/).map(Number);
  expect(b - a).toBeLessThan(16 * 0.6);
});

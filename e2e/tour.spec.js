import AxeBuilder from '@axe-core/playwright';
import { expect, openHash, test } from './fixtures.js';
import { t } from '../src/i18n/en.js';

const T = t.tour;
const S = T.steps;

/** The tour card of a step: a non-modal dialog named by the step title. */
const card = (page, id) => page.getByRole('dialog', { name: S[id].title });

async function noSeriousViolations(page) {
  const results = await new AxeBuilder({ page })
    .include('.gw-tour-card')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const serious = results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
  expect(serious).toEqual([]);
}

test('tour: walks every page, each task done by hand or with "Do it for me"', async ({ page }) => {
  await openHash(page, '#/help');
  await page.getByRole('button', { name: T.start }).click();
  const welcome = card(page, 'welcome');
  await expect(welcome).toBeVisible();
  await expect(page.locator('#tour-title')).toBeFocused();
  await noSeriousViolations(page);
  await welcome.getByRole('button', { name: T.begin }).click();

  // By hand: the sample menu of the circuit slot. The card ticks the task off by itself.
  const circuit = card(page, 'circuit');
  await expect(circuit).toBeVisible();
  await expect(page).toHaveURL(/#\/simulate/);
  await expect(circuit.getByRole('button', { name: T.skip })).toBeVisible();
  await page.getByRole('button', { name: t.slot.loadSample }).click();
  await page.getByRole('menuitem', { name: 't.isc' }).click();
  await expect(circuit.locator('.gw-tour-task[data-done]')).toBeVisible();
  await noSeriousViolations(page);
  await circuit.getByRole('button', { name: T.next }).click();

  const rest = [
    'overview',
    'stimulus',
    'run',
    'summary',
    'nets',
    'trace',
    'waves',
    'schematic',
    'gate',
    'export',
    'settings',
    'rerun',
    'reset',
    'samples',
    'batch',
    'help',
  ];
  for (const id of rest) {
    const step = card(page, id);
    await expect(step, id).toBeVisible();
    if (id === 'samples') await expect(page).toHaveURL(/#\/samples/);
    if (id === 'help') await expect(page).toHaveURL(/#\/help/);
    if (S[id].task) {
      await step.getByRole('button', { name: T.doIt }).click();
      await expect(step.locator('.gw-tour-task[data-done]'), id).toBeVisible();
      if (id === 'export') {
        const panel = page.getByRole('dialog', { name: t.exports.aria, exact: true });
        await panel.press('Escape');
        await expect(panel).toBeHidden();
      }
    }
    await step.getByRole('button', { name: T.next }).click();
  }

  await expect(card(page, 'end')).toBeVisible();
  await card(page, 'end').getByRole('button', { name: T.finish }).click();
  await expect(page.locator('.gw-tour-card')).toHaveCount(0);
  // The Help page was left and opened again, so focus goes to the main content.
  await expect(page.locator('#main')).toBeFocused();
});

test('tour: ending early offers to restore the inputs set aside', async ({ page }) => {
  await openHash(page, '#/simulate?sample=extra:c17');
  await expect(page.getByText('Circuit c17')).toBeVisible();
  await page.getByRole('link', { name: 'Help' }).first().click();
  await page.getByRole('button', { name: T.start }).click();
  await expect(card(page, 'welcome').getByText(T.setAside)).toBeVisible();
  await card(page, 'welcome').getByRole('button', { name: T.begin }).click();

  const circuit = card(page, 'circuit');
  await circuit.getByRole('button', { name: T.doIt }).click();
  await expect(page.getByText('Circuit t', { exact: true })).toBeVisible();
  // Esc inside the card ends the tour.
  await circuit.getByRole('button', { name: T.next }).focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('.gw-tour-card')).toHaveCount(0);

  await page.getByRole('button', { name: T.restore }).click();
  await expect(page.getByText('Circuit c17')).toBeVisible();
});

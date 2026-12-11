import AxeBuilder from '@axe-core/playwright';
import { expect, openHash, test } from './fixtures.js';

// Accessibility (spec §12): WCAG 2.x A/AA checks with axe on every page, light and dark.
const PAGES = [
  ['landing', '#/', 'Try circuit t now'],
  ['simulator with results', '#/simulate?sample=t&stimulus=pdf&mode=both&run=1', 'Settled at t=5'],
  [
    'schematic',
    '#/simulate?sample=t&stimulus=pdf&mode=both&run=1&tab=schematic&time=3',
    't = 3: 3 nets change',
  ],
  ['samples', '#/samples', 'Extra test circuits'],
  ['help', '#/help/logic', 'Logic values and truth tables'],
];

for (const scheme of ['light', 'dark']) {
  for (const [name, hash, ready] of PAGES) {
    test(`${name} (${scheme}) has no serious accessibility violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await openHash(page, hash);
      await expect(page.getByText(ready).first()).toBeVisible();
      await page.waitForTimeout(300);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .exclude('[data-sonner-toaster], [role="region"][aria-label*="otification"]')
        .analyze();
      const serious = results.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => ({
          id: v.id,
          help: v.help,
          nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
        }));
      expect(serious).toEqual([]);
    });
  }
}

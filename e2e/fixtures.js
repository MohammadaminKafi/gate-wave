import { test as base, expect } from '@playwright/test';

/** Hosts the app may contact for samples (spec §9). */
export const SAMPLE_HOSTS = /(api\.github\.com|raw\.githubusercontent\.com|cdn\.jsdelivr\.net)/;

/**
 * Hermetic tests: GitHub and jsDelivr are blocked unless a test opts in with `network: 'live'`,
 * so the bundled snapshot fallback is what normally serves the samples.
 */
export const test = base.extend({
  network: ['blocked', { option: true }],
  page: async ({ page, network }, use) => {
    if (network === 'blocked') await page.route(SAMPLE_HOSTS, (route) => route.abort());
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await use(page);
    expect(errors, 'uncaught page errors').toEqual([]);
  },
});

export { expect };

/** Opens a deep link (the hash part, e.g. "#/simulate?sample=t"). */
export async function openHash(page, hash) {
  await page.goto(`./${hash}`);
}

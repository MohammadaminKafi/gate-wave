import { test as base, expect } from '@playwright/test';

/** Hosts the app may contact for samples (spec §9). */
export const SAMPLE_HOSTS = /(api\.github\.com|raw\.githubusercontent\.com|cdn\.jsdelivr\.net)/;

/**
 * Hermetic tests: GitHub and jsDelivr are blocked unless a test opts in with `network: 'live'`,
 * so the bundled snapshot fallback is what normally serves the samples. Every test also fails on
 * an uncaught page error or on anything the Content-Security-Policy blocked.
 */
export const test = base.extend({
  network: ['blocked', { option: true }],
  page: async ({ page, network }, use) => {
    if (network === 'blocked') await page.route(SAMPLE_HOSTS, (route) => route.abort());
    const errors = [];
    const blocked = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (/Content Security Policy/i.test(m.text())) blocked.push(m.text());
    });
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) =>
        console.error(
          `Content Security Policy violation: ${e.effectiveDirective} blocked ${e.blockedURI || 'inline'}`,
        ),
      );
    });
    await use(page);
    expect(errors, 'uncaught page errors').toEqual([]);
    expect(blocked, 'Content Security Policy violations').toEqual([]);
  },
});

export { expect };

/** Opens a deep link (the hash part, e.g. "#/simulate?sample=t"). */
export async function openHash(page, hash) {
  await page.goto(`./${hash}`);
}

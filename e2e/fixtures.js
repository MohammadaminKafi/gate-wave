import { test as base, expect } from '@playwright/test';

/** Hosts the app must never contact by itself: the course samples ship with the app. */
export const SAMPLE_HOSTS = /(api\.github\.com|raw\.githubusercontent\.com|cdn\.jsdelivr\.net)/;

/**
 * Hermetic tests: a request to GitHub or jsDelivr is blocked and fails the test. Every test also
 * fails on an uncaught page error or on anything the Content-Security-Policy blocked.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    const remote = [];
    await page.route(SAMPLE_HOSTS, (route) => {
      remote.push(route.request().url());
      return route.abort();
    });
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
    expect(remote, 'requests to GitHub or jsDelivr').toEqual([]);
    expect(blocked, 'Content Security Policy violations').toEqual([]);
  },
});

export { expect };

/** Opens a deep link (the hash part, e.g. "#/simulate?sample=t"). */
export async function openHash(page, hash) {
  await page.goto(`./${hash}`);
}

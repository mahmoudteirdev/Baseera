import { expect, test } from '@playwright/test';

import { backend } from './backend';

/**
 * A weak phone (CPU 4× slower) on slow 4G: pages must answer taps within a budget, without hydration errors.
 * The test server sends files uncompressed, so this takes ~25 s here against ~11 s in production.
 */
const READY_BUDGET_MS = 45_000;

for (const path of ['/', '/reader/2', '/names']) {
  test(`slow phone and network: ${path} becomes interactive in time`, async ({ page }, info) => {
    test.skip(info.project.name !== 'phone');
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('baseerah.app.v1', JSON.stringify({ state: { onboarded: true, introSeen: true }, version: 2 })));
    await backend(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6e6 / 8), uploadThroughput: (750e3 / 8) });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    await page.goto(path, { waitUntil: 'commit' });
    await page.waitForFunction(
      () => [...document.querySelectorAll('[role=button], button, a')].some((e) => Object.keys(e).some((k) => k.startsWith('__reactProps'))),
      null,
      { timeout: READY_BUDGET_MS },
    );
    expect(errors).toEqual([]);
  });
}

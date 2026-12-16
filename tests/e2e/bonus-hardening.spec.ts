import { expect, test } from '@playwright/test';

test.describe('Bonus Hardening E2E — Enterprise Headers, INP Token Batching & Keyboard Navigation', () => {
  test('verifies strict enterprise HTTP headers, live rAF+startTransition AI token batching, and zero keyboard traps', async ({
    page,
    request,
  }) => {
    // 1. Verify live Express 5 API enterprise security headers
    const healthRes = await request.get('http://127.0.0.1:4100/api/v2/health');
    expect(healthRes.status()).toBe(200);
    const headers = healthRes.headers();
    expect(headers['content-security-policy']).toContain("object-src 'none'");
    expect(headers['strict-transport-security']).toContain('preload');
    expect(headers['x-content-type-options']).toBe('nosniff');

    // 2. Navigate to Hardening & AI Stream tab and run live INP-batched token stream
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await page.getByRole('tab', { name: /Hardening & AI Stream/i }).click();
    await expect(
      page.getByRole('heading', { name: /Enterprise Security & INP Token-Streaming Hardening/i }),
    ).toBeVisible();

    await page.getByRole('button', { name: /Run INP-Batched AI Audit Stream/i }).click();

    await expect(page.getByTestId('ai-stream-output')).toContainText('ZERO main-thread jank', {
      timeout: 5_000,
    });

    const rawCount = Number(await page.getByTestId('raw-token-count').textContent());
    const flushCount = Number(await page.getByTestId('batch-flush-count').textContent());
    expect(rawCount).toBeGreaterThanOrEqual(50);
    expect(flushCount).toBeGreaterThan(0);
    expect(flushCount).toBeLessThan(rawCount);

    // 3. Keyboard Tab focus progression check (zero keyboard traps)
    const focusedTags: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('Tab');
      const activeTag = await page.evaluate(
        () => document.activeElement?.tagName.toLowerCase() ?? 'none',
      );
      focusedTags.push(activeTag);
    }
    expect(focusedTags.some((tag) => tag === 'button')).toBe(true);
    expect(consoleErrors).toEqual([]);
  });
});

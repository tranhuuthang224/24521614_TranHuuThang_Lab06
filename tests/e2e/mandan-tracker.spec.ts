import { expect, test } from '@playwright/test';

test.describe('Homework 3 E2E — Man Dan FC Streak Tracker, Standings Delta & WCAG Audit', () => {
  test('verifies Man Dan FC 5-match losing streak, 2nd-from-bottom standings, streak-edge transitions, and WCAG AA compliance', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');

    // Navigate to Man Dan FC Streak Tracker tab
    await page.getByRole('tab', { name: /Man Dan FC Streak Tracker/i }).click();
    await expect(
      page.getByRole('heading', { name: /Man Dan FC Crisis & Losing-Streak Dashboard/i }),
    ).toBeVisible();

    // Verify seeded 5-match losing streak and 19th/20 (2nd from bottom) standings row
    await expect(page.getByTestId('losing-streak-count')).toHaveText('5');
    await expect(page.getByTestId('mandan-rank')).toHaveText('#19 / 20');
    await expect(page.getByRole('table')).toContainText('Man Dan FC');
    await expect(page.getByRole('table')).toContainText('2nd from Bottom');

    // Sign in so matchday updates persist via Express 5 API
    await page.getByRole('button', { name: /Open sign in dialog/i }).click();
    await page.getByLabel(/Email Address/i).fill('mandanfan@uit.edu.vn');
    await page.getByLabel(/Password/i).fill('ManDan_2026_Pass');
    await page.locator('dialog[open] button[type="submit"]').click();
    await expect(page.getByText(/Posting reaction as mandanfan/i)).toBeVisible();

    // Edge 1: Log a 0-2 defeat -> losing streak increases 5 -> 6
    await page.getByLabel(/Man Dan FC Goals/i).fill('0');
    await page.getByLabel(/Opponent Goals/i).fill('2');
    await page.getByRole('button', { name: /Record Match Result/i }).click();
    await expect(page.getByTestId('losing-streak-count')).toHaveText('6');

    // Edge 2: Log a 3-0 win -> losing streak snaps cleanly 6 -> 0
    await page.getByLabel(/Man Dan FC Goals/i).fill('3');
    await page.getByLabel(/Opponent Goals/i).fill('0');
    await page.getByRole('button', { name: /Record Match Result/i }).click();
    await expect(page.getByTestId('losing-streak-count')).toHaveText('0');

    // Post a fan reaction story
    const fanMsg = `Finally snapped the Man Dan FC losing streak! ${Date.now()}`;
    await page.getByRole('textbox', { name: 'Post-Match Fan Reaction' }).fill(fanMsg);
    await page.getByRole('button', { name: /Post Fan Reaction/i }).click();
    await expect(page.getByText(fanMsg)).toBeVisible();

    // Live WCAG 2.2 AA touch-target check on Man Dan FC tracker
    const smallButtons = await page.evaluate(() =>
      Array.from(document.querySelectorAll('button'))
        .filter((btn) => {
          const rect = btn.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && rect.height < 43.5;
        })
        .map((btn) => btn.textContent?.trim() || btn.getAttribute('aria-label')),
    );
    expect(smallButtons).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});

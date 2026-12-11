import { expect, test } from '@playwright/test';

// Minimal valid 1x1 PNG binary with true PNG magic bytes (89 50 4E 47 0D 0A 1A 0A)
const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
  0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
  0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

test.describe('Lab 6 E2E — Social Evidence Feed, Signed Media Upload & Live WCAG 2.2 AA Audit', () => {
  test('passes live DOM accessibility tree & WCAG 2.2 AA touch-target audit with zero console errors', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('/');
    await expect(
      page.getByRole('heading', { level: 1, name: /#JusticeForHimassTanVuu/i }),
    ).toBeVisible();

    // Verify ARIA accessibility tree snapshot contains semantic landmarks & interactive controls
    const ariaTree = await page.locator('body').ariaSnapshot();
    expect(ariaTree).toContain('banner');
    expect(ariaTree).toContain('main');
    expect(ariaTree).toContain('button');

    // Live DOM audit: zero <center>, zero unnamed buttons, zero images missing alt, >=44px touch targets
    const domAudit = await page.evaluate(() => {
      const obsoleteCenters = document.querySelectorAll('center').length;
      const unlabeledButtons: string[] = [];
      const smallTouchTargets: string[] = [];
      for (const btn of Array.from(document.querySelectorAll('button'))) {
        const accessibleName = (
          btn.getAttribute('aria-label') ||
          btn.textContent ||
          ''
        ).trim();
        if (!accessibleName) {
          unlabeledButtons.push(btn.outerHTML.slice(0, 80));
        }
        const rect = btn.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.height < 43.5) {
          smallTouchTargets.push(`${accessibleName} (${rect.height.toFixed(1)}px)`);
        }
      }
      const imagesMissingAlt = Array.from(document.querySelectorAll('img')).filter(
        (img) => !img.hasAttribute('alt') || img.getAttribute('alt')?.trim() === '',
      ).length;

      return {
        obsoleteCenters,
        unlabeledButtons,
        smallTouchTargets,
        imagesMissingAlt,
      };
    });

    expect(domAudit.obsoleteCenters).toBe(0);
    expect(domAudit.unlabeledButtons).toEqual([]);
    expect(domAudit.smallTouchTargets).toEqual([]);
    expect(domAudit.imagesMissingAlt).toBe(0);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('executes full authenticated 3-step direct signed media upload and interactive post verification', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Open native <dialog> and authenticate
    await page.getByRole('button', { name: /Open sign in dialog/i }).click();
    await page.getByLabel(/Email Address/i).fill('thang24521614@uit.edu.vn');
    await page.getByLabel(/Password/i).fill('S3T_Verified_2026');
    await page.locator('dialog[open] button[type="submit"]').click();

    await expect(page.getByText(/Signed in as thang24521614/i)).toBeVisible();

    // 2. Upload real binary PNG through 3-step presigned PUT pipeline (/api/v2/media/sign -> PUT -> /api/v2/posts)
    const uniqueCaption = `Playwright E2E signed upload proof ${Date.now()}`;
    await page.getByLabel(/Forensic Evidence Caption/i).fill(uniqueCaption);
    await page.getByLabel(/Upload Verified Evidence/i).setInputFiles({
      name: 'e2e-handcam-frame.png',
      mimeType: 'image/png',
      buffer: VALID_PNG_BYTES,
    });

    await page.getByRole('button', { name: 'Upload Verified Evidence', exact: true }).click();

    // 3. Assert progress reaches 100% and new evidence card renders in PostStream
    await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
    await expect(page.getByText(uniqueCaption)).toBeVisible();

    // 4. Verify interactive WCAG <button aria-pressed> state toggles cleanly
    const firstVerifyBtn = page
      .getByRole('button', { name: /Verify evidence post by/i })
      .first();
    await expect(firstVerifyBtn).toHaveAttribute('aria-pressed', 'false');
    await firstVerifyBtn.click();
    await expect(firstVerifyBtn).toHaveAttribute('aria-pressed', 'true');
  });
});

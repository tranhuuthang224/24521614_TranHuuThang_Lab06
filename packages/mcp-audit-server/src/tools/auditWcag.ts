import type { McpServer } from '@modelcontextprotocol/server';
import { chromium } from 'playwright-core';
import { z } from 'zod';

export const RouteWcagViolationSchema = z.object({
  rule: z.string(),
  severity: z.enum(['error', 'warning']),
  selector: z.string(),
  message: z.string(),
});

export type RouteWcagViolation = z.infer<typeof RouteWcagViolationSchema>;

export const AuditWcagRouteOutputSchema = z.object({
  url: z.string(),
  violationCount: z.number().int(),
  clean: z.boolean(),
  ariaSnapshotPreview: z.string(),
  violations: z.array(RouteWcagViolationSchema),
});

export type AuditWcagRouteReport = z.infer<typeof AuditWcagRouteOutputSchema>;

interface RawDomInspection {
  unlabeledButtons: string[];
  unlabeledInputs: string[];
  brokenHeadings: string[];
  missingImgAlt: string[];
  obsoleteCenterCount: number;
  smallButtons: string[];
}

/**
 * Pure parser transforming Playwright ARIA snapshot + live DOM telemetry
 * into structured WCAG 2.2 AA violations.
 */
export function parseA11ySnapshot(
  ariaSnapshot: string,
  dom: RawDomInspection,
): RouteWcagViolation[] {
  const violations: RouteWcagViolation[] = [];

  for (const selector of dom.unlabeledButtons) {
    violations.push({
      rule: 'button-accessible-name',
      severity: 'error',
      selector,
      message: 'Interactive <button> is missing visible text and aria-label/aria-labelledby.',
    });
  }

  for (const selector of dom.unlabeledInputs) {
    violations.push({
      rule: 'form-input-label-required',
      severity: 'error',
      selector,
      message: 'Form control is missing an associated <label htmlFor> or aria-label.',
    });
  }

  for (const headingIssue of dom.brokenHeadings) {
    violations.push({
      rule: 'heading-order',
      severity: 'error',
      selector: headingIssue,
      message: `Broken heading hierarchy detected: ${headingIssue}`,
    });
  }

  for (const imgSelector of dom.missingImgAlt) {
    violations.push({
      rule: 'img-alt-required',
      severity: 'error',
      selector: imgSelector,
      message: 'Image element is missing a non-empty alt attribute.',
    });
  }

  if (dom.obsoleteCenterCount > 0) {
    violations.push({
      rule: 'no-obsolete-center-tag',
      severity: 'error',
      selector: 'center',
      message: `Found ${dom.obsoleteCenterCount} obsolete HTML4 <center> tag(s).`,
    });
  }

  for (const smallBtn of dom.smallButtons) {
    violations.push({
      rule: 'wcag-target-size-44px',
      severity: 'warning',
      selector: smallBtn,
      message: `Interactive button target is below 44px minimum height (${smallBtn}).`,
    });
  }

  // Also check Playwright ARIA snapshot for unnamed button nodes (`- button` with no quoted label)
  if (violations.length === 0 && /^\s*-\s+button\s*$/m.test(ariaSnapshot)) {
    violations.push({
      rule: 'aria-unnamed-button',
      severity: 'error',
      selector: 'button',
      message: 'ARIA accessibility tree reported an unnamed button node.',
    });
  }

  return violations;
}

/**
 * Connects headless Playwright Chromium to capture live ARIA accessibility tree
 * (`page.locator('body').ariaSnapshot()`) + DOM WCAG 2.2 AA telemetry.
 */
export async function auditWcagRoute(url: string): Promise<AuditWcagRouteReport> {
  const parsedUrl = new URL(url);
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error(`Unsupported protocol "${parsedUrl.protocol}". Use http:// or https://.`);
  }

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-proxy-server'],
  });

  try {
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15_000 });

    const ariaSnapshot = await page.locator('body').ariaSnapshot();

    const domInspection: RawDomInspection = await page.evaluate(() => {
      const unlabeledButtons: string[] = [];
      const smallButtons: string[] = [];

      for (const btn of Array.from(document.querySelectorAll('button'))) {
        const ariaLabel = btn.getAttribute('aria-label')?.trim() ?? '';
        const ariaLabelledBy = btn.getAttribute('aria-labelledby')?.trim() ?? '';
        const text = btn.textContent?.trim() ?? '';
        const label = ariaLabel || text;

        if (!label && !ariaLabelledBy) {
          unlabeledButtons.push(btn.outerHTML.slice(0, 70));
        }

        const rect = btn.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.height < 43.5) {
          smallButtons.push(`${label || 'button'} (${rect.height.toFixed(0)}px)`);
        }
      }

      const unlabeledInputs: string[] = [];
      for (const input of Array.from(
        document.querySelectorAll('input:not([type="hidden"]), textarea, select'),
      )) {
        const id = input.getAttribute('id');
        const hasLinkedLabel = Boolean(
          id && document.querySelector(`label[for="${CSS.escape(id)}"]`),
        );
        const hasWrappingLabel = Boolean(input.closest('label'));
        const hasAria = Boolean(
          input.getAttribute('aria-label')?.trim() ||
            input.getAttribute('aria-labelledby')?.trim(),
        );
        if (!hasLinkedLabel && !hasWrappingLabel && !hasAria) {
          unlabeledInputs.push(input.outerHTML.slice(0, 70));
        }
      }

      const brokenHeadings: string[] = [];
      const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6'));
      let prevLevel = 0;
      for (const heading of headings) {
        const level = Number(heading.tagName.slice(1));
        if (prevLevel > 0 && level > prevLevel + 1) {
          brokenHeadings.push(`h${prevLevel} -> h${level} ("${(heading.textContent ?? '').trim()}")`);
        }
        prevLevel = level;
      }

      const missingImgAlt: string[] = [];
      for (const img of Array.from(document.querySelectorAll('img'))) {
        const alt = img.getAttribute('alt');
        if (alt === null || alt.trim() === '') {
          missingImgAlt.push(img.outerHTML.slice(0, 70));
        }
      }

      const obsoleteCenterCount = document.querySelectorAll('center').length;

      return {
        unlabeledButtons,
        unlabeledInputs,
        brokenHeadings,
        missingImgAlt,
        obsoleteCenterCount,
        smallButtons,
      };
    });

    const violations = parseA11ySnapshot(ariaSnapshot, domInspection);
    return {
      url,
      violationCount: violations.length,
      clean: violations.length === 0,
      ariaSnapshotPreview: ariaSnapshot.slice(0, 600),
      violations,
    };
  } finally {
    await browser.close();
  }
}

/**
 * Homework 2 Code Contract (Slide 31 — `mcp-dev-agent/tools/auditWcag.ts`):
 * Registers read-only `audit_wcag_route` tool on an MCP Server v2 instance.
 */
export function registerWcagTool(server: McpServer): void {
  server.registerTool(
    'audit_wcag_route',
    {
      title: 'Audit Live Route WCAG 2.2 AA Accessibility Tree',
      description:
        'Connects headless Playwright to inspect live DOM accessibility tree snapshots for unlabeled buttons, missing input labels, broken heading hierarchy, missing img alt, and touch targets.',
      inputSchema: z.object({
        url: z.string().url('A valid http(s) URL is required.'),
      }),
      outputSchema: AuditWcagRouteOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async ({ url }) => {
      console.error(`[INFO] audit_wcag_route inspecting live DOM at ${url}`);
      try {
        const report = await auditWcagRoute(url);
        if (!report.clean) {
          return {
            isError: true,
            content: [
              {
                type: 'text' as const,
                text: JSON.stringify(report.violations, null, 2),
              },
            ],
            structuredContent: report,
          };
        }

        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify(report.violations),
            },
          ],
          structuredContent: report,
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [
            {
              type: 'text' as const,
              text: `Live WCAG route audit failed: ${message}`,
            },
          ],
        };
      }
    },
  );
}

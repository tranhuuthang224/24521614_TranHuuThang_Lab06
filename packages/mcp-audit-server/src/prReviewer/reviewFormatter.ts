import type { EnvLeakReport } from '../scanners/envLeaks';
import type { WcagAuditReport } from '../scanners/wcagButtons';

export interface PrReviewSynthesisInput {
  prTitle: string;
  targetDir: string;
  envReport: EnvLeakReport;
  wcagReport: WcagAuditReport;
  previewLcpMs?: number;
  previewInpMs?: number;
}

export interface PrReviewSynthesisOutput {
  approvedForHumanReview: boolean;
  requiresHumanSignOff: true;
  autonomousMergeAllowed: false;
  totalIssues: number;
  markdownTable: string;
}

/**
 * Bonus Homework 3 (Advanced A3 — Slide 38 Step 4):
 * Formats automated MCP audit findings into a structured GitHub Pull Request Markdown review table
 * enforcing mandatory human maintainer sign-off prior to merging.
 */
export function formatPrReviewMarkdown(
  input: PrReviewSynthesisInput,
): PrReviewSynthesisOutput {
  const perfIssues: string[] = [];
  if (typeof input.previewLcpMs === 'number' && input.previewLcpMs > 2500) {
    perfIssues.push(`LCP ${input.previewLcpMs}ms exceeds 2500ms budget`);
  }
  if (typeof input.previewInpMs === 'number' && input.previewInpMs > 200) {
    perfIssues.push(`INP ${input.previewInpMs}ms exceeds 200ms budget`);
  }

  const totalIssues =
    input.envReport.leakCount + input.wcagReport.violationCount + perfIssues.length;

  const secretStatus = input.envReport.clean ? 'PASS' : 'FAIL';
  const wcagStatus = input.wcagReport.clean ? 'PASS' : 'FAIL';
  const perfStatus = perfIssues.length === 0 ? 'PASS' : 'WARN';

  const lines = [
    `## Automated Read-Only MCP PR Audit — ${input.prTitle}`,
    '',
    `> Target directory: \`${input.targetDir}\``,
    '',
    '| Verification Gate | Status | Findings | Details |',
    '| :--- | :---: | :---: | :--- |',
    `| Secret & Legacy Pattern Scan (\`scan_env_secrets\`) | **${secretStatus}** | ${input.envReport.leakCount} | Scanned ${input.envReport.scannedFiles} file(s) |`,
    `| WCAG 2.2 AA Control Audit (\`audit_wcag_buttons\`) | **${wcagStatus}** | ${input.wcagReport.violationCount} | Scanned ${input.wcagReport.scannedFiles} component file(s) |`,
    `| Core Web Vitals Budget (LCP < 2.5s, INP < 200ms) | **${perfStatus}** | ${perfIssues.length} | ${perfIssues.length > 0 ? perfIssues.join('; ') : 'Within 2026 CWV production budgets'} |`,
    '',
    '### Zero-Trust Governance Notice',
    '- **Read-Only Agent Bounds:** This reviewer runs with strictly read-only permissions (`contents: read`, `pull-requests: read`).',
    '- **Mandatory Human Maintainer Sign-Off Required:** Autonomous merge is permanently disabled; a human maintainer must review and approve this PR.',
  ];

  return {
    approvedForHumanReview: totalIssues === 0,
    requiresHumanSignOff: true,
    autonomousMergeAllowed: false,
    totalIssues,
    markdownTable: lines.join('\n'),
  };
}

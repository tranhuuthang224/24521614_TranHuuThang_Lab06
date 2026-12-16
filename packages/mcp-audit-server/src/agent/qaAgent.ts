import { ToolLoopAgent, isStepCount, type LanguageModel } from 'ai';
import {
  applyPatchTool,
  auditWcagRouteTool,
  auditWcagTool,
  proposeA11yPatchTool,
  scanSecretsTool,
} from './mcpTools';

export const QA_AGENT_MAX_STEPS = 15;

export const QA_AGENT_INSTRUCTIONS =
  'Autonomously audit project files and live frontend routes for WCAG 2.2 AA violations and secret leaks using read-only MCP scanners. ' +
  'Never apply file patches without explicit human-in-the-loop developer approval.';

/**
 * Exercise 2.2 & Sprint 3 Part B Code Contract (Slides 14 & 27):
 * Bounded Agentic QA Loop using Vercel AI SDK `ToolLoopAgent`:
 * - Mandatory loop containment: `stopWhen: isStepCount(15)`
 * - Mandatory Human-in-the-Loop (HITL) gate: `toolApproval: { applyPatch: 'user-approval' }`
 */
export function createQaAgent(
  model: LanguageModel = 'anthropic/claude-3-5-sonnet-20241022',
) {
  return new ToolLoopAgent({
    id: 'lab6-wcag-security-qa-agent',
    model,
    instructions: QA_AGENT_INSTRUCTIONS,
    tools: {
      scanSecrets: scanSecretsTool,
      auditWcag: auditWcagTool,
      applyPatch: applyPatchTool,
    },
    stopWhen: isStepCount(QA_AGENT_MAX_STEPS),
    toolApproval: {
      applyPatch: 'user-approval',
    },
  });
}

/**
 * Homework 2 Code Contract (Slides 20 & 31):
 * 3-Tool Dev-Agent Controller (`scan_env_secrets`, `audit_wcag_route`, `propose_a11y_patch`)
 * strictly bounded by `stopWhen: isStepCount(15)` and `toolApproval: { propose_a11y_patch: 'user-approval' }`.
 */
export function createDevQaAgent(
  model: LanguageModel = 'anthropic/claude-3-5-sonnet-20241022',
) {
  return new ToolLoopAgent({
    id: 'lab6-hw2-dev-qa-agent',
    model,
    instructions: QA_AGENT_INSTRUCTIONS,
    tools: {
      scan_env_secrets: scanSecretsTool,
      audit_wcag_route: auditWcagRouteTool,
      propose_a11y_patch: proposeA11yPatchTool,
    },
    stopWhen: isStepCount(QA_AGENT_MAX_STEPS),
    toolApproval: {
      propose_a11y_patch: 'user-approval',
    },
  });
}

export const qaAgent = createQaAgent();
export const devQaAgent = createDevQaAgent();

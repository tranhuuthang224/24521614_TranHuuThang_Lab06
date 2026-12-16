/**
 * Bonus Homework 3 (Advanced A3 — Slide 38 Step 3):
 * Gemini `@google/genai` Interactions API tool declarations using strictly `snake_case` names
 * bound to our stateless Streamable HTTP MCP PR Reviewer.
 */
export interface GeminiFunctionDeclaration {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, { type: string; description: string }>;
    required: string[];
  };
}

export const GEMINI_PR_REVIEWER_TOOLS: readonly GeminiFunctionDeclaration[] = [
  {
    name: 'scan_env_secrets',
    description:
      'Read-only scan of repository source files for hardcoded API keys, .env leaks, dead Heroku URLs, or GridFS imports.',
    parameters: {
      type: 'object',
      properties: {
        dir: {
          type: 'string',
          description: 'Relative or absolute path of the repository directory to inspect.',
        },
      },
      required: ['dir'],
    },
  },
  {
    name: 'audit_wcag_route',
    description:
      'Inspects a deployed preview URL via headless Playwright to verify live WCAG 2.2 AA DOM accessibility.',
    parameters: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'Preview environment http(s) URL to audit.',
        },
      },
      required: ['url'],
    },
  },
  {
    name: 'review_pr_diff',
    description:
      'Runs read-only security, WCAG, and Core Web Vitals checks on a pull request workspace and produces a Markdown review table requiring human sign-off.',
    parameters: {
      type: 'object',
      properties: {
        pr_title: {
          type: 'string',
          description: 'Title of the GitHub Pull Request being reviewed.',
        },
        target_dir: {
          type: 'string',
          description: 'Path to the checked-out PR workspace directory.',
        },
      },
      required: ['pr_title', 'target_dir'],
    },
  },
] as const;

const SNAKE_CASE_REGEX = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

export function assertAllSnakeCaseToolNames(
  declarations: readonly GeminiFunctionDeclaration[],
): boolean {
  return declarations.every((decl) => SNAKE_CASE_REGEX.test(decl.name));
}

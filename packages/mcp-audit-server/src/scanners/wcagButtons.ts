import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export interface WcagViolation {
  file: string;
  line: number;
  rule: string;
  severity: 'error' | 'warning';
  element: string;
  suggestion: string;
}

export interface WcagAuditReport {
  scannedFiles: number;
  violationCount: number;
  clean: boolean;
  violations: WcagViolation[];
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  '__tests__',
]);

const COMPONENT_EXTENSIONS = new Set(['.tsx', '.jsx', '.html']);

interface ParsedJsxTag {
  tagName: string;
  attrs: string;
  startIndex: number;
  endIndex: number;
  selfClosing: boolean;
}

/**
 * Balanced JSX/HTML opening-tag parser that respects `{...}` expression braces and quotes,
 * preventing arrow functions (`=>`) inside `onClick={() => ...}` from prematurely closing a tag.
 */
function findOpeningTags(content: string, targetNames: Set<string>): ParsedJsxTag[] {
  const tags: ParsedJsxTag[] = [];
  const regex = /<([a-zA-Z][a-zA-Z0-9]*)(?=[\s/>])/g;

  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const rawName = match[1];
    if (!rawName || !targetNames.has(rawName.toLowerCase())) continue;

    const startIndex = match.index;
    let i = startIndex + 1 + rawName.length;
    let braceDepth = 0;
    let inQuote: '"' | "'" | '`' | null = null;
    let selfClosing = false;

    while (i < content.length) {
      const ch = content[i];
      if (inQuote) {
        if (ch === '\\') {
          i += 2;
          continue;
        }
        if (ch === inQuote) {
          inQuote = null;
        }
        i += 1;
        continue;
      }

      if (ch === '"' || ch === "'" || ch === '`') {
        inQuote = ch;
        i += 1;
        continue;
      }

      if (ch === '{') {
        braceDepth += 1;
        i += 1;
        continue;
      }

      if (ch === '}' && braceDepth > 0) {
        braceDepth -= 1;
        i += 1;
        continue;
      }

      if (braceDepth === 0 && ch === '/' && content[i + 1] === '>') {
        selfClosing = true;
        i += 2;
        break;
      }

      if (braceDepth === 0 && ch === '>') {
        i += 1;
        break;
      }

      i += 1;
    }

    const attrsEnd = selfClosing ? i - 2 : i - 1;
    const attrs = content.slice(startIndex + 1 + rawName.length, Math.max(startIndex + 1 + rawName.length, attrsEnd));
    tags.push({
      tagName: rawName.toLowerCase(),
      attrs,
      startIndex,
      endIndex: i,
      selfClosing,
    });
  }

  return tags;
}

async function collectComponentFiles(currentDir: string, out: string[]): Promise<void> {
  const entries = await fs.readdir(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        await collectComponentFiles(fullPath, out);
      }
      continue;
    }

    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (COMPONENT_EXTENSIONS.has(ext) && !entry.name.includes('.test.')) {
      out.push(fullPath);
    }
  }
}

function lineNumberAt(content: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < content.length; i += 1) {
    if (content[i] === '\n') line += 1;
  }
  return line;
}

function stripIconMarkup(inner: string): string {
  const withoutSvg = inner
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, '')
    .replace(/<[A-Z][A-Za-z0-9]*\b[^>]*\/>/g, '');
  const withoutTags = withoutSvg.replace(/<[^>]+>/g, '');
  return withoutTags.trim();
}

function stripCommentsPreservingLines(source: string): string {
  // Replace /* ... */ block comments and // line comments (outside strings) with spaces while keeping \n intact
  let result = '';
  let i = 0;
  let inQuote: '"' | "'" | '`' | null = null;

  while (i < source.length) {
    const ch = source[i] ?? '';
    const next = source[i + 1] ?? '';

    if (inQuote) {
      result += ch;
      if (ch === '\\' && i + 1 < source.length) {
        result += next;
        i += 2;
        continue;
      }
      if (ch === inQuote) {
        inQuote = null;
      }
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      inQuote = ch;
      result += ch;
      i += 1;
      continue;
    }

    if (ch === '/' && next === '*') {
      result += '  ';
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        result += source[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i < source.length) {
        result += '  ';
        i += 2;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') {
        result += ' ';
        i += 1;
      }
      continue;
    }

    result += ch;
    i += 1;
  }

  return result;
}

/**
 * Sprint 3 Tool Core: `scanDirectoryForWcagButtons`
 * Inspects React/HTML UI components for WCAG 2.2 AA violations:
 * - Clickable `<div onClick>` / `<span onClick>` non-semantic controls
 * - Unlabelled `<button>` elements (missing both visible text and `aria-label`/`aria-labelledby`)
 * - Obsolete `<center>` HTML4 layout tags
 * - `<img>` elements missing `alt` attributes
 */
export async function scanDirectoryForWcagButtons(targetDir: string): Promise<WcagAuditReport> {
  const resolved = path.resolve(targetDir);
  const stat = await fs.stat(resolved);
  if (!stat.isDirectory()) {
    throw new Error(`Target path is not a directory: ${resolved}`);
  }

  const files: string[] = [];
  await collectComponentFiles(resolved, files);

  const violations: WcagViolation[] = [];
  const inspectedTags = new Set(['div', 'span', 'center', 'button', 'img']);

  for (const filePath of files) {
    const relFile = path.relative(resolved, filePath).replace(/\\/g, '/');
    const rawContent = await fs.readFile(filePath, 'utf8');
    const content = filePath.endsWith('.html')
      ? rawContent
      : stripCommentsPreservingLines(rawContent);
    const tags = findOpeningTags(content, inspectedTags);

    for (const tag of tags) {
      if ((tag.tagName === 'div' || tag.tagName === 'span') && /\bonClick\s*=/.test(tag.attrs)) {
        violations.push({
          file: relFile,
          line: lineNumberAt(content, tag.startIndex),
          rule: 'no-clickable-non-semantic-tag',
          severity: 'error',
          element: `<${tag.tagName}${tag.attrs.slice(0, 60)}>`,
          suggestion:
            'Replace clickable <div>/<span> with a semantic <button type="button"> with accessible text or aria-label.',
        });
      }

      if (tag.tagName === 'center') {
        violations.push({
          file: relFile,
          line: lineNumberAt(content, tag.startIndex),
          rule: 'no-obsolete-center-tag',
          severity: 'error',
          element: '<center>',
          suggestion: 'Remove obsolete HTML4 <center> tag and align via CSS Flexbox/Grid.',
        });
      }

      if (tag.tagName === 'img' && !/\balt\s*=/.test(tag.attrs)) {
        violations.push({
          file: relFile,
          line: lineNumberAt(content, tag.startIndex),
          rule: 'img-alt-required',
          severity: 'error',
          element: `<img${tag.attrs.slice(0, 60)}>`,
          suggestion: 'Provide a descriptive alt attribute (or alt="" for purely decorative images).',
        });
      }

      if (tag.tagName === 'button') {
        const hasAriaLabel = /\baria-label(?:ledby)?\s*=/.test(tag.attrs);
        const closeIndex = tag.selfClosing ? tag.endIndex : content.indexOf('</button>', tag.endIndex);
        const inner =
          !tag.selfClosing && closeIndex !== -1
            ? content.slice(tag.endIndex, closeIndex)
            : '';
        const visibleText = stripIconMarkup(inner);

        if (!hasAriaLabel && visibleText.length === 0) {
          violations.push({
            file: relFile,
            line: lineNumberAt(content, tag.startIndex),
            rule: 'button-accessible-name-required',
            severity: 'error',
            element: `<button${tag.attrs.slice(0, 60)}>`,
            suggestion:
              'Add a descriptive aria-label attribute or visible text content to every <button>.',
          });
        }
      }
    }
  }

  return {
    scannedFiles: files.length,
    violationCount: violations.length,
    clean: violations.length === 0,
    violations,
  };
}

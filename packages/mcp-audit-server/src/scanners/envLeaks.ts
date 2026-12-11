import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export interface EnvLeakFinding {
  file: string;
  line: number;
  rule: string;
  severity: 'critical' | 'high';
  snippet: string;
}

export interface EnvLeakReport {
  scannedFiles: number;
  leakCount: number;
  clean: boolean;
  findings: EnvLeakFinding[];
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  'playwright-report',
  'test-results',
]);

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.env',
  '.yml',
  '.yaml',
  '.html',
]);

interface LeakRule {
  name: string;
  severity: 'critical' | 'high';
  regex: RegExp;
}

const LEAK_RULES: LeakRule[] = [
  {
    name: 'google-firebase-api-key',
    severity: 'critical',
    regex: /AIza[0-9A-Za-z_-]{35}/,
  },
  {
    name: 'aws-access-key-id',
    severity: 'critical',
    regex: /\bAKIA[0-9A-Z]{16}\b/,
  },
  {
    name: 'openai-or-anthropic-secret-key',
    severity: 'critical',
    regex: /\bsk-(?:ant-|proj-|live-|test-)?[A-Za-z0-9_-]{20,}\b/,
  },
  {
    name: 'github-personal-access-token',
    severity: 'critical',
    regex: /\bgh[pousr]_[A-Za-z0-9]{36}\b/,
  },
  {
    name: 'private-key-pem-block',
    severity: 'critical',
    regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  },
  {
    name: 'hardcoded-storage-secret',
    severity: 'critical',
    regex:
      /\b(?:R2_SECRET_ACCESS_KEY|CLOUDINARY_API_SECRET|PUSHER_SECRET|FIREBASE_PRIVATE_KEY)\s*[:=]\s*['"`][^'"`\s]{8,}['"`]/,
  },
  {
    name: 'dead-heroku-endpoint',
    severity: 'high',
    regex: /https?:\/\/[a-z0-9-]+\.herokuapp\.com/i,
  },
  {
    name: 'forbidden-legacy-gridfs',
    severity: 'high',
    regex: /\b(?:from\s+['"](?:gridfs-stream|multer-gridfs-storage)['"]|require\(['"](?:gridfs-stream|multer-gridfs-storage)['"]\))/,
  },
];

function isSensitiveEnvFilename(fileName: string): boolean {
  if (fileName === '.env.example' || fileName === '.env.sample' || fileName === '.env.template') {
    return false;
  }
  return fileName === '.env' || fileName.startsWith('.env.');
}

async function collectFiles(rootDir: string, currentDir: string, out: string[]): Promise<void> {
  const entries = await fs.readdir(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        await collectFiles(rootDir, fullPath, out);
      }
      continue;
    }

    if (!entry.isFile()) continue;

    if (isSensitiveEnvFilename(entry.name)) {
      out.push(fullPath);
      continue;
    }

    const ext = path.extname(entry.name).toLowerCase();
    if (TEXT_EXTENSIONS.has(ext) && entry.name !== 'package-lock.json') {
      out.push(fullPath);
    }
  }
}

function redactSnippet(line: string): string {
  const trimmed = line.trim();
  if (trimmed.length <= 100) return trimmed;
  return `${trimmed.slice(0, 97)}...`;
}

/**
 * Sprint 3 Tool Core: `scanDirectoryForEnvLeaks`
 * Inspects source files & env configs for exposed secrets, un-gitignored .env files,
 * dead Heroku URLs, and forbidden legacy GridFS imports.
 */
export async function scanDirectoryForEnvLeaks(targetDir: string): Promise<EnvLeakReport> {
  const resolved = path.resolve(targetDir);
  const stat = await fs.stat(resolved);
  if (!stat.isDirectory()) {
    throw new Error(`Target path is not a directory: ${resolved}`);
  }

  const files: string[] = [];
  await collectFiles(resolved, resolved, files);

  const findings: EnvLeakFinding[] = [];

  for (const filePath of files) {
    const relFile = path.relative(resolved, filePath).replace(/\\/g, '/');
    const baseName = path.basename(filePath);

    if (isSensitiveEnvFilename(baseName)) {
      findings.push({
        file: relFile,
        line: 1,
        rule: 'uncommitted-or-exposed-dotenv-file',
        severity: 'critical',
        snippet: `Sensitive environment file present on disk: ${baseName}`,
      });
    }

    const content = await fs.readFile(filePath, 'utf8');
    const lines = content.split(/\r?\n/);

    for (let i = 0; i < lines.length; i += 1) {
      const lineText = lines[i] ?? '';
      for (const rule of LEAK_RULES) {
        if (rule.regex.test(lineText)) {
          findings.push({
            file: relFile,
            line: i + 1,
            rule: rule.name,
            severity: rule.severity,
            snippet: redactSnippet(lineText),
          });
        }
      }
    }
  }

  return {
    scannedFiles: files.length,
    leakCount: findings.length,
    clean: findings.length === 0,
    findings,
  };
}

import js from '@eslint/js';
import globals from 'globals';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/build/**',
      '**/node_modules/**',
      'playwright-report/**',
      'test-results/**',
      'coverage/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2023,
      globals: {
        ...globals.browser,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'jsx-a11y': jsxA11y,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'form-data',
              message:
                'Do not import Node-only form-data in browser code. Use native browser FormData.',
            },
            {
              name: 'gridfs-stream',
              message: 'gridfs-stream is deprecated and strictly forbidden in Lab 6.',
            },
            {
              name: 'multer-gridfs-storage',
              message: 'multer-gridfs-storage is strictly forbidden in Lab 6.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/api/**/*.ts', 'packages/**/*.ts', 'tests/**/*.ts'],
    languageOptions: {
      ecmaVersion: 2023,
      globals: {
        ...globals.node,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'gridfs-stream',
              message: 'gridfs-stream is deprecated and strictly forbidden in Lab 6.',
            },
            {
              name: 'multer-gridfs-storage',
              message: 'multer-gridfs-storage is strictly forbidden in Lab 6.',
            },
            {
              name: '@modelcontextprotocol/sdk',
              message:
                'Use @modelcontextprotocol/server v2 SDK instead of deprecated v1 @modelcontextprotocol/sdk.',
            },
          ],
        },
      ],
    },
  },
);

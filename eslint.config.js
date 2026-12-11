import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import { reactRefresh } from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  globalIgnores([
    'dist',
    'dist-*',
    'coverage',
    'playwright-report',
    'test-results',
    '.vitest',
    'outputs',
    'node_modules',
  ]),
  {
    files: ['**/*.{js,jsx,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        __APP_VERSION__: 'readonly',
        __GIT_SHA__: 'readonly',
        __SINGLE_FILE__: 'readonly',
        __SAMPLE_SNAPSHOT__: 'readonly',
      },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/**/*.{js,jsx}'],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite()],
  },
  {
    // Help content is a data module (an array of section components), not a component file.
    files: ['src/help/**/*.jsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  {
    files: ['src/engine/**/*.js'],
    languageOptions: { globals: { ...globals['shared-node-browser'] } },
  },
  {
    files: ['**/*.worker.js'],
    languageOptions: { globals: { ...globals.worker } },
  },
  {
    files: ['cli/**', 'scripts/**', '*.config.js', 'tests/**', 'e2e/**'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['tests/**/*.test.js'],
    languageOptions: { globals: { ...globals.node, ...globals.vitest } },
  },
]);

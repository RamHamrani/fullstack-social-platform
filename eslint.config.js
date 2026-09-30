import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'coverage', 'backend/venv', 'backend/htmlcov', 'backend/__pycache__', 'backend/routes/__pycache__']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: ['src/test/**/*.{js,jsx}', 'src/**/*.test.{js,jsx}'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node, ...globals.vitest },
    },
    rules: {
      // Test files export helpers alongside components; fast refresh does not apply to them
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    files: ['cypress/**/*.js', 'cypress.config.cjs'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.mocha, ...globals.node, cy: 'readonly', Cypress: 'readonly', expect: 'readonly' },
    },
  },
])

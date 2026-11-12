import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['**/dist/']),
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommended],
  },
  {
    // index.html이 모듈이 아닌 일반 스크립트로 불러온다
    files: ['apps/web/public/**/*.js'],
    languageOptions: { sourceType: 'script', globals: globals.browser },
  },
  {
    // Cloudflare Pages Functions는 Workers 런타임에서 돈다
    files: ['apps/web/functions/**/*.js'],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    files: ['apps/web/scripts/**/*.mjs', 'apps/web/test/**/*.js'],
    languageOptions: { globals: globals.node },
  },
]);

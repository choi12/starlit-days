import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import expo from 'eslint-plugin-expo';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    '**/dist/',
    'apps/admin/build/',
    'apps/admin/.react-router/',
    'apps/mobile/.expo/',
    'apps/mobile/expo-env.d.ts',
    'apps/mobile/ios/',
    'apps/mobile/android/',
  ]),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommended],
  },
  {
    files: ['apps/admin/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    // eslint-config-expo 58이 켜는 Expo 규칙만 가져온다. 그 설정의 react·import 플러그인은 ESLint 10을 지원하지 않는다
    files: ['apps/mobile/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    plugins: { expo },
    rules: {
      'expo/use-dom-exports': 'error',
      'expo/no-env-var-destructuring': 'error',
      'expo/no-dynamic-env-var': 'error',
      // Metro는 글꼴·그림 파일을 require로 불러온다(Expo 글꼴·그림 문서의 방식)
      '@typescript-eslint/no-require-imports': [
        'error',
        { allow: ['\\.(otf|ttf|png)$'] },
      ],
    },
  },
  {
    // 앱 화면은 한글 줄바꿈과 글자 크기를 정한 공용 Text·TextInput을 쓴다(그 컴포넌트 자체는 빼고)
    files: ['apps/mobile/src/**/*.{ts,tsx}'],
    ignores: ['apps/mobile/src/ui/text.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-native',
              importNames: ['Text', 'TextInput'],
              message: 'src/ui/text.tsx의 Text·TextInput을 쓴다.',
            },
          ],
        },
      ],
    },
  },
  {
    // index.html이 모듈이 아닌 일반 스크립트로 불러온다
    files: ['apps/web/public/**/*.js'],
    languageOptions: { sourceType: 'script', globals: globals.browser },
  },
  {
    files: [
      'apps/web/scripts/**/*.mjs',
      'apps/mobile/scripts/**/*.mjs',
      'apps/api/scripts/**/*.mjs',
    ],
    languageOptions: { globals: globals.node },
  },
]);

import tseslint from 'typescript-eslint';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '../..');
const files = ['apps/**/*.ts', 'apps/**/*.tsx', 'packages/**/*.ts'];
export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/.test-build/**',
      '**/src/generated.ts',
      '**/src/schema.generated.ts',
      '**/next-env.d.ts',
    ],
  },
  ...tseslint.configs.recommendedTypeChecked.map((config) => ({ ...config, files })),
  {
    files,
    languageOptions: {
      parserOptions: {
        project: ['apps/*/tsconfig.json', 'apps/*/tsconfig.test.json', 'packages/*/tsconfig.json'],
        tsconfigRootDir: root,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
);

const js = require('@eslint/js');
const tseslint = require('typescript-eslint');
const prettierRecommended = require('eslint-plugin-prettier/recommended');

module.exports = tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'eslint.config.js'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { parserOptions: { project: 'tsconfig.json', tsconfigRootDir: __dirname } },
    // A forgotten await inside a transaction is a data-loss bug, so it fails the build.
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  { ...prettierRecommended, rules: { ...prettierRecommended.rules, 'prettier/prettier': ['error', { endOfLine: 'auto' }] } },
);

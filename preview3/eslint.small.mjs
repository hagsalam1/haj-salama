import tseslint from '@typescript-eslint/eslint-plugin';
import tsparser from '@typescript-eslint/parser';
export default [{
  files: ['bak-engine.js','hsx-filter.js','hsx-name-match.js','hsx-tokenizer.js'],
  languageOptions: { parser: tsparser, parserOptions: { project: './tsconfig.eslint.small.json', tsconfigRootDir: process.cwd() } },
  plugins: { '@typescript-eslint': tseslint },
  rules: {
    '@typescript-eslint/no-this-alias': 'off',
     '@typescript-eslint/no-floating-promises': 'error', '@typescript-eslint/no-misused-promises': 'error' }
}];

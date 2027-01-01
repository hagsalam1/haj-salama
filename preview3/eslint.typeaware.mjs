import tseslint from '@typescript-eslint/eslint-plugin';
import tsparser from '@typescript-eslint/parser';
export default [{
  files: ['**/*.js'],
  languageOptions: { parser: tsparser, parserOptions: { project: './tsconfig.eslint.json', tsconfigRootDir: process.cwd() } },
  plugins: { '@typescript-eslint': tseslint },
  rules: {
    '@typescript-eslint/no-floating-promises': 'error',
    '@typescript-eslint/no-misused-promises': 'error'
  }
}];

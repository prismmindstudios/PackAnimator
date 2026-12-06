import globals from 'globals';

export default [
  { ignores: ['dist/**', 'src/template.js', 'node_modules/**'] },
  {
    files: [
      'src/**/*.js',
      'demo/**/*.js',
      'scripts/**/*.js',
      'tests/**/*.js',
      'benchmarks/**/*.js',
      'eslint.config.js',
    ],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      'no-undef': 'error',
      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-const-assign': 'error',
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
];

module.exports = {
  root: true,
  extends: '@react-native',
  // Standalone bun tooling (the e2e suite and helpers), not part of the RN
  // app sources; run directly with bun, linted/typed under their own rules.
  ignorePatterns: ['scripts/'],
  env: {
    jest: true,
  },
  rules: {
    // Allow underscore-prefixed variables to be unused (convention for intentionally unused vars)
    '@typescript-eslint/no-unused-vars': [
      'error',
      {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
      },
    ],
  },
  overrides: [
    {
      files: [
        'jest.setup.js',
        '**/*.test.ts',
        '**/*.test.tsx',
        '__tests__/**/*',
      ],
      rules: {
        '@react-native/no-deep-imports': 'off',
      },
    },
  ],
};

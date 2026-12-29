/** @type {import('jest').Config} */
const config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  setupFiles: ['<rootDir>/tests/setup-database.js'],
  // Suites share one database and clear its tables between tests
  maxWorkers: 1,
  // bad-words and its word list ship as ES modules, which Jest can't load as is
  transform: {
    '^.+\\.tsx?$': 'ts-jest',
    'node_modules/(bad-words|badwords-list)/.+\\.js$': [
      'ts-jest',
      { tsconfig: { allowJs: true, module: 'commonjs', esModuleInterop: true }, diagnostics: false },
    ],
  },
  transformIgnorePatterns: ['/node_modules/(?!(bad-words|badwords-list)/)'],
  testTimeout: 30000,
  verbose: true,
};

module.exports = config;

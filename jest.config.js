const base = { preset: 'ts-jest', testEnvironment: 'node', setupFiles: ['<rootDir>/test/setup-env.ts'] };
module.exports = {
  projects: [
    { ...base, displayName: 'unit', testMatch: ['<rootDir>/test/unit/**/*.test.ts'] },
    { ...base, displayName: 'integration', testMatch: ['<rootDir>/test/integration/**/*.test.ts'] },
  ],
  collectCoverageFrom: ['src/**/*.ts'],
  coverageThreshold: {
    './src/domain/**/*.ts': { statements: 80, branches: 80, functions: 80, lines: 80 },
    './src/repositories/**/*.ts': { statements: 80, branches: 80, functions: 80, lines: 80 },
  },
};

const base = { preset: 'ts-jest', testEnvironment: 'node', setupFiles: ['<rootDir>/test/setup-env.ts'] };
module.exports = {
  projects: [
    { ...base, displayName: 'unit', testMatch: ['<rootDir>/test/unit/**/*.test.ts'] },
    { ...base, displayName: 'integration', testMatch: ['<rootDir>/test/integration/**/*.test.ts'] },
  ],
  collectCoverageFrom: ['src/**/*.ts'],
};

import { config } from 'dotenv'
import { configDefaults, defineConfig } from 'vitest/config'

import { ENV_FILE_PATHS } from './src/config/constants.js'

config({ path: [...ENV_FILE_PATHS], quiet: true })

const authEnv = {
  AUTH_JWKS_URL: 'https://auth.example.test/.well-known/jwks.json',
  AUTH_ISSUER: 'https://auth.example.test',
  AUTH_AUDIENCE: 'authenticated',
  CATALOG_IMAGE_BASE_URL: 'https://images.example.test',
}

const COVERAGE_FLOORS = Object.fromEntries(
  [
    'auth',
    'people',
    'plans',
    'nutrition-goals',
    'restrictions',
    'onboarding',
    'consent',
    'recipe-marks',
  ].map((area) => [`src/${area}/**`, { lines: 95 }]),
)

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        'src/generated/**',
        'src/**/*.test.ts',
        'src/**/*.cli.ts',
        'src/main.ts',
        'src/openapi/**',
      ],
      reporter: ['text', 'json-summary'],
      thresholds: COVERAGE_FLOORS,
    },
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
          exclude: [...configDefaults.exclude, 'test/db/**'],
          env: {
            DATABASE_URL: 'postgresql://unused:unused@localhost:5432/unused',
            ...authEnv,
          },
        },
      },
      {
        test: {
          name: 'db',
          include: ['test/db/**/*.test.ts'],
          globalSetup: ['test/support/db-global-setup.ts'],
          fileParallelism: false,
          testTimeout: 30_000,
          env: {
            DATABASE_URL: process.env['TEST_DATABASE_URL'] ?? '',
            ...authEnv,
          },
        },
      },
    ],
  },
})

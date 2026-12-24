import { config } from 'dotenv'
import { defineConfig } from 'vitest/config'

import { ENV_FILE_PATHS } from './src/config/constants.js'
import { TEST_AUTH_ENV } from './test/support/test-env.js'

config({ path: [...ENV_FILE_PATHS], quiet: true })

export default defineConfig({
  test: {
    name: 'bench',
    include: ['test/bench/**/*.bench.ts'],
    globalSetup: ['test/support/db-global-setup.ts'],
    fileParallelism: false,
    silent: false,
    env: {
      DATABASE_URL: process.env['TEST_DATABASE_URL'] ?? '',
      ...TEST_AUTH_ENV,
    },
  },
})

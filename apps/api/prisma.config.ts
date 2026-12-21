import { config } from 'dotenv'
import { defineConfig } from 'prisma/config'

import { ENV_FILE_PATHS } from './src/config/constants.js'

config({ path: [...ENV_FILE_PATHS], quiet: true })

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env['DATABASE_URL'] },
})

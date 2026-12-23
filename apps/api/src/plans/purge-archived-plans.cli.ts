import { PrismaPg } from '@prisma/adapter-pg'

import {
  databaseNameOf,
  hostOf,
  parsePurgeArguments,
} from '../catalog/import-arguments.js'
import { loadEnvFiles } from '../config/load-env-files.js'
import { PrismaClient } from '../generated/prisma/client.js'
import {
  countArchivedPlans,
  deleteArchivedPlans,
} from './archived-plans-purge.js'

async function main() {
  loadEnvFiles()
  const { isDelete, confirmDatabase, confirmHost } = parsePurgeArguments(
    process.argv.slice(2),
  )
  const connectionString = process.env['DATABASE_URL']
  if (!connectionString) throw new Error('DATABASE_URL is required')
  const databaseName = databaseNameOf(connectionString)
  if (
    databaseName !== confirmDatabase ||
    hostOf(connectionString) !== confirmHost
  ) {
    throw new Error(
      'The confirmed database name or host does not match DATABASE_URL; nothing was changed',
    )
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  })
  try {
    if (!isDelete) {
      const found = await countArchivedPlans(prisma)
      process.stdout.write(
        `archived plans in ${databaseName}: ${found}; run again with --delete to delete them\n`,
      )
      return
    }
    const deleted = await deleteArchivedPlans(prisma)
    process.stdout.write(
      `deleted archived plans in ${databaseName}: ${deleted}\n`,
    )
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Purge failed'}\n`,
  )
  process.exitCode = 1
})

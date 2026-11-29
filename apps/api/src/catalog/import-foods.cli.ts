import { PrismaPg } from '@prisma/adapter-pg'

import { PrismaClient } from '../generated/prisma/client.js'
import { loadFoodRecords } from './food-dataset.js'
import { importFoods } from './food-import.js'
import { databaseNameOf, parseImportArguments } from './import-arguments.js'

async function main() {
  const { file, confirmDatabase } = parseImportArguments(process.argv.slice(2))
  const connectionString = process.env['DATABASE_URL']
  if (!connectionString) throw new Error('DATABASE_URL is required')
  const databaseName = databaseNameOf(connectionString)
  if (databaseName !== confirmDatabase) {
    throw new Error(
      'The confirmed database name does not match DATABASE_URL; nothing was imported',
    )
  }

  const records = loadFoodRecords(file)
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  })
  try {
    const report = await importFoods(prisma, records)
    process.stdout.write(
      `database ${databaseName}: created ${report.created.length}, updated ${report.updated.length}, unchanged ${report.unchanged.length}, conflicts ${report.conflicts.length}\n`,
    )
    for (const { key, revision, status } of report.conflicts) {
      process.stdout.write(
        `conflict: ${key} revision ${revision} is ${status}; import a new revision\n`,
      )
    }
    if (report.conflicts.length > 0) process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Import failed'}\n`,
  )
  process.exitCode = 1
})

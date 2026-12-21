import { PrismaPg } from '@prisma/adapter-pg'

import { PrismaClient } from '../generated/prisma/client.js'
import { loadFoodRecords } from './food-dataset.js'
import { importFoods } from './food-import.js'
import {
  databaseNameOf,
  hostOf,
  parseImportArguments,
} from './import-arguments.js'
import { loadEnvFiles } from '../config/load-env-files.js'

async function main() {
  loadEnvFiles()
  const { file, confirmDatabase, confirmHost, updateDrafts } =
    parseImportArguments(process.argv.slice(2))
  const connectionString = process.env['DATABASE_URL']
  if (!connectionString) throw new Error('DATABASE_URL is required')
  const databaseName = databaseNameOf(connectionString)
  const host = hostOf(connectionString)
  if (databaseName !== confirmDatabase || host !== confirmHost) {
    throw new Error(
      'The confirmed database name or host does not match DATABASE_URL; nothing was imported',
    )
  }

  const records = loadFoodRecords(file)
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  })
  try {
    const report = await importFoods(prisma, records, { updateDrafts })
    process.stdout.write(
      `database ${databaseName} on ${host}: created ${report.created.length}, updated ${report.updated.length}, unchanged ${report.unchanged.length}, drafts that differ ${report.changedDrafts.length}, conflicts ${report.conflicts.length}\n`,
    )
    for (const { key, revision, fields } of report.changedDrafts) {
      process.stdout.write(
        `draft differs, not changed (use --update-drafts): ${key} revision ${revision}: ${fields.join(', ')}\n`,
      )
    }
    process.stdout.write(
      'Records without a conflict are committed even when the exit code is 1.\n',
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

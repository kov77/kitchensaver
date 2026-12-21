import { PrismaPg } from '@prisma/adapter-pg'

import { PrismaClient } from '../generated/prisma/client.js'
import { loadFoodRecords } from './food-dataset.js'
import {
  databaseNameOf,
  hostOf,
  parseRecipeImportArguments,
} from './import-arguments.js'
import { importRecipes } from './recipe-import.js'
import { loadRecipeRecords } from './recipe-dataset.js'
import { loadEnvFiles } from '../config/load-env-files.js'

async function main() {
  loadEnvFiles()
  const { foodsFile, recipesDirectory, confirmDatabase, confirmHost } =
    parseRecipeImportArguments(process.argv.slice(2))
  const connectionString = process.env['DATABASE_URL']
  if (!connectionString) throw new Error('DATABASE_URL is required')
  const databaseName = databaseNameOf(connectionString)
  const host = hostOf(connectionString)
  if (databaseName !== confirmDatabase || host !== confirmHost) {
    throw new Error(
      'The confirmed database name or host does not match DATABASE_URL; nothing was imported',
    )
  }

  const foods = new Map(
    loadFoodRecords(foodsFile).map((food) => [food.key, food]),
  )
  const records = loadRecipeRecords(recipesDirectory)
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  })
  try {
    const report = await importRecipes(prisma, records, foods)
    process.stdout.write(
      `database ${databaseName} on ${host}: created ${report.created.length}, updated ${report.updated.length}, unchanged ${report.unchanged.length}, blocked ${report.blocked.length}, conflicts ${report.conflicts.length}\n`,
    )
    for (const { slug, codes } of report.blocked) {
      process.stdout.write(`blocked: ${slug}: ${codes.join(', ')}\n`)
    }
    for (const { slug, version, status } of report.conflicts) {
      process.stdout.write(
        `conflict: ${slug} version ${version} is ${status}; import a new version\n`,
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

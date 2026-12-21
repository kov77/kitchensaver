import { PrismaPg } from '@prisma/adapter-pg'

import { PrismaClient } from '../generated/prisma/client.js'
import {
  checkRelease,
  loadReleaseManifest,
  publishRelease,
  type ReleaseReport,
} from './catalog-release.js'
import { loadFoodRecords } from './food-dataset.js'
import {
  databaseNameOf,
  hostOf,
  parseReleaseArguments,
} from './import-arguments.js'
import { loadRecipeRecords } from './recipe-dataset.js'
import { loadEnvFiles } from '../config/load-env-files.js'

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function describe(report: ReleaseReport, isCheck: boolean) {
  const { published, alreadyPublished, held, notImported, failed } = report
  write(`${isCheck ? 'would publish' : 'published'}: ${published.length}`)
  write(`already published: ${alreadyPublished.length}`)
  write(`not imported yet: ${notImported.length}`)
  write(`held for review: ${held.length}`)
  for (const { slug, version, flags } of held) {
    write(`  ${slug} v${version}: ${flags.join(', ')}`)
  }
  write(`failed: ${failed.length}`)
  for (const { slug, version, message } of failed) {
    write(`  ${slug} v${version}: ${message}`)
  }
}

async function main() {
  loadEnvFiles()
  const {
    releaseFile,
    foodsFile,
    recipesDirectory,
    reviewer,
    accept,
    isCheck,
    confirmDatabase,
    confirmHost,
  } = parseReleaseArguments(process.argv.slice(2))
  const connectionString = process.env['DATABASE_URL']
  if (!connectionString) throw new Error('DATABASE_URL is required')
  const databaseName = databaseNameOf(connectionString)
  const host = hostOf(connectionString)
  if (databaseName !== confirmDatabase || host !== confirmHost) {
    throw new Error(
      'The confirmed database name or host does not match DATABASE_URL; nothing was changed',
    )
  }
  const input = {
    manifest: loadReleaseManifest(releaseFile),
    foods: loadFoodRecords(foodsFile),
    recipes: loadRecipeRecords(recipesDirectory),
    accept,
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  })
  try {
    write(`release ${input.manifest.name} in ${databaseName} on ${host}`)
    const report =
      isCheck || reviewer === undefined
        ? await checkRelease(prisma, input)
        : await publishRelease(prisma, { ...input, reviewer })
    describe(report, isCheck)
    if (report.failed.length > 0) process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Release failed'}\n`,
  )
  process.exitCode = 1
})

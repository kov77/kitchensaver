import { PrismaPg } from '@prisma/adapter-pg'

import { PrismaClient } from '../generated/prisma/client.js'
import {
  approveBatch,
  type BatchRow,
  buildBatchReport,
} from './catalog-batch.js'
import {
  approveRecipe,
  describeRecipe,
  listRecipes,
  publishRecipe,
} from './catalog-review.js'
import {
  databaseNameOf,
  hostOf,
  parseReviewArguments,
} from './import-arguments.js'
import { loadEnvFiles } from '../config/load-env-files.js'

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function describeRow({
  slug,
  version,
  inputHash,
  kcalPerServing,
  totalMinutes,
  contains,
  flags,
}: BatchRow) {
  return `${slug} v${version} ${inputHash.slice(0, 12)} ${kcalPerServing === null ? 'kcal unknown' : `${Math.round(kcalPerServing)} kcal`}, ${totalMinutes} min, contains: ${contains.length === 0 ? 'none' : contains.join(', ')}${flags.length === 0 ? '' : ` [${flags.join(', ')}]`}`
}

async function main() {
  loadEnvFiles()
  const {
    command,
    slug,
    version,
    reviewer,
    inputHashPrefix,
    batchHashPrefix,
    slugPrefix,
    accept,
    confirmDatabase,
    confirmHost,
  } = parseReviewArguments(process.argv.slice(2))
  const connectionString = process.env['DATABASE_URL']
  if (!connectionString) throw new Error('DATABASE_URL is required')
  const databaseName = databaseNameOf(connectionString)
  const host = hostOf(connectionString)
  if (databaseName !== confirmDatabase || host !== confirmHost) {
    throw new Error(
      'The confirmed database name or host does not match DATABASE_URL; nothing was changed',
    )
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  })
  try {
    if (command === 'list') {
      for (const row of await listRecipes(prisma)) {
        write(
          `${row.slug} version ${row.version}: ${row.status}, blockers ${row.blockers}`,
        )
      }
      return
    }
    if (command === 'report') {
      const {
        batchHash,
        clean,
        needsLook,
        foodsToReview,
        acceptedFlags,
        estimatedFoods,
        unknownAllergenFoods,
      } = await buildBatchReport(prisma, { slugPrefix, accept })
      write(`clean recipes: ${clean.length}`)
      for (const row of clean) write(`  ${describeRow(row)}`)
      write(`needs a look one by one: ${needsLook.length}`)
      for (const row of needsLook) {
        write(`  ${describeRow(row)}`)
      }
      write(
        `accepted flags: ${acceptedFlags.length === 0 ? 'none' : acceptedFlags.join(', ')}`,
      )
      write(`estimated foods in the clean set: ${estimatedFoods.length}`)
      for (const food of estimatedFoods) write(`  ${food}`)
      write(
        `foods with unknown allergens in the clean set: ${unknownAllergenFoods.length}`,
      )
      for (const food of unknownAllergenFoods) write(`  ${food}`)
      write(`foods that will be marked REVIEWED: ${foodsToReview.length}`)
      for (const food of foodsToReview) write(`  ${food}`)
      write(`batch hash: ${batchHash}`)
      return
    }
    if (command === 'approve-batch') {
      if (reviewer === undefined || batchHashPrefix === undefined) {
        throw new Error('A reviewer and a batch hash are required')
      }
      const { published, failed } = await approveBatch(prisma, {
        reviewer,
        batchHashPrefix,
        slugPrefix,
        accept,
      })
      write(`published in ${databaseName}: ${published.length}`)
      for (const { name, foodsReviewed, retired } of published) {
        write(
          `  ${name}; foods reviewed: ${foodsReviewed.length}${retired.length === 0 ? '' : `; retired versions: ${retired.join(', ')}`}`,
        )
      }
      write(`failed: ${failed.length}`)
      for (const { name, message } of failed) write(`  ${name}: ${message}`)
      if (failed.length > 0) process.exitCode = 1
      return
    }
    if (slug === undefined || version === undefined) {
      throw new Error('A slug and a version are required')
    }
    if (command === 'show') {
      for (const line of await describeRecipe(prisma, { slug, version })) {
        write(line)
      }
      return
    }
    if (inputHashPrefix === undefined) {
      throw new Error('An input hash is required')
    }
    if (command === 'approve') {
      if (reviewer === undefined) throw new Error('A reviewer is required')
      const { foodsReviewed } = await approveRecipe(prisma, {
        slug,
        version,
        reviewer,
        inputHashPrefix,
      })
      write(
        `${slug} version ${version} is REVIEWED in ${databaseName}; foods reviewed with it: ${foodsReviewed.length === 0 ? 'none' : foodsReviewed.join(', ')}`,
      )
      return
    }
    if (command === 'publish') {
      const { retiredVersions } = await publishRecipe(prisma, {
        slug,
        version,
        inputHashPrefix,
      })
      write(
        `${slug} version ${version} is PUBLISHED in ${databaseName}; retired versions: ${retiredVersions.length === 0 ? 'none' : retiredVersions.join(', ')}`,
      )
    }
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Review failed'}\n`,
  )
  process.exitCode = 1
})

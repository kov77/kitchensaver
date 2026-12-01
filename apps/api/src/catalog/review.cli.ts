import { PrismaPg } from '@prisma/adapter-pg'

import { PrismaClient } from '../generated/prisma/client.js'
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

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

async function main() {
  const {
    command,
    slug,
    version,
    reviewer,
    inputHashPrefix,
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
    if (slug === undefined || version === undefined) return
    if (command === 'show') {
      for (const line of await describeRecipe(prisma, { slug, version })) {
        write(line)
      }
      return
    }
    if (inputHashPrefix === undefined) return
    if (command === 'approve' && reviewer !== undefined) {
      const { foodsReviewed } = await approveRecipe(prisma, {
        slug,
        version,
        reviewer,
        inputHashPrefix,
      })
      write(
        `${slug} version ${version} is REVIEWED in ${databaseName}; foods reviewed with it: ${foodsReviewed.length}`,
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

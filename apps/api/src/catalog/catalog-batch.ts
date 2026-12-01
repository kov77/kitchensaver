import { createHash } from 'node:crypto'

import * as zod from 'zod'

import type { PrismaClient } from '../generated/prisma/client.js'
import { approveRecipe, publishRecipe } from './catalog-review.js'

const ESTIMATE_PREFIX = 'Estimate from a similar product'
const BATCH_HASH_LENGTH = 16
const MIN_BATCH_HASH_PREFIX = 12
const MAX_ENERGY_DIFFERENCE_RATIO = 0.05
const MIN_KCAL_PER_SERVING = 100
const MAX_KCAL_PER_SERVING = 1200

export const ATTENTION_FLAGS = [
  'ESTIMATED_FOOD',
  'UNVERIFIED_COMPOSITION',
  'ENERGY_MISMATCH',
  'KCAL_OUTLIER',
  'NUTRITION_INCOMPLETE',
] as const

export type AttentionFlag = (typeof ATTENTION_FLAGS)[number]

const computedSchema = zod.object({
  nutrition: zod
    .object({
      perServing: zod.object({ kcal: zod.number().nullable() }),
      missing: zod.array(zod.unknown()),
      energyCheck: zod
        .object({ differenceRatio: zod.number().nullable() })
        .nullable(),
    })
    .nullable(),
})

export interface BatchRow {
  slug: string
  version: number
  inputHash: string
  kcalPerServing: number | null
  totalMinutes: number
  contains: string[]
  flags: AttentionFlag[]
}

export interface BatchReport {
  batchHash: string
  clean: BatchRow[]
  needsLook: BatchRow[]
}

export interface BatchScope {
  slugPrefix?: string
}

export interface BatchApprovalRequest extends BatchScope {
  reviewer: string
  batchHashPrefix: string
}

export interface BatchApprovalResult {
  published: string[]
}

function flagsOf(
  computedValue: unknown,
  compositionUnverified: boolean,
  estimatedFood: boolean,
) {
  const flags: AttentionFlag[] = []
  const computed = computedSchema.safeParse(computedValue)
  const nutrition = computed.success ? computed.data.nutrition : null
  if (estimatedFood) flags.push('ESTIMATED_FOOD')
  if (compositionUnverified) flags.push('UNVERIFIED_COMPOSITION')
  if (!nutrition || nutrition.missing.length > 0) {
    flags.push('NUTRITION_INCOMPLETE')
    return flags
  }
  const difference = nutrition.energyCheck?.differenceRatio
  if (difference === null || difference === undefined) {
    flags.push('ENERGY_MISMATCH')
  } else if (difference > MAX_ENERGY_DIFFERENCE_RATIO) {
    flags.push('ENERGY_MISMATCH')
  }
  const { kcal } = nutrition.perServing
  if (
    kcal === null ||
    kcal < MIN_KCAL_PER_SERVING ||
    kcal > MAX_KCAL_PER_SERVING
  ) {
    flags.push('KCAL_OUTLIER')
  }
  return flags
}

function batchHashOf(rows: readonly BatchRow[]) {
  const lines = rows
    .map(({ slug, version, inputHash }) => `${slug}#${version}:${inputHash}`)
    .sort()
  return createHash('sha256')
    .update(lines.join('\n'))
    .digest('hex')
    .slice(0, BATCH_HASH_LENGTH)
}

export async function buildBatchReport(
  prisma: Pick<PrismaClient, 'recipeVersion'>,
  { slugPrefix }: BatchScope = {},
): Promise<BatchReport> {
  const versions = await prisma.recipeVersion.findMany({
    where: {
      status: 'DRAFT',
      blockers: { none: {} },
      ...(slugPrefix === undefined
        ? {}
        : { recipe: { slug: { startsWith: slugPrefix } } }),
    },
    include: {
      recipe: true,
      ingredients: { include: { foodItem: true } },
      swaps: { include: { toFoodItem: true } },
    },
    orderBy: [{ recipe: { slug: 'asc' } }, { version: 'asc' }],
  })
  const rows = versions.flatMap(
    ({
      recipe,
      version,
      inputHash,
      computed,
      totalMinutes,
      containsAllergens,
      compositionUnverified,
      ingredients,
      swaps,
    }): BatchRow[] => {
      if (inputHash === null) return []
      const estimatedFood = [
        ...ingredients.map(({ foodItem }) => foodItem),
        ...swaps.map(({ toFoodItem }) => toFoodItem),
      ].some(({ sourceDescription }) =>
        sourceDescription.startsWith(ESTIMATE_PREFIX),
      )
      const parsed = computedSchema.safeParse(computed)
      const kcal = parsed.success
        ? parsed.data.nutrition?.perServing.kcal
        : null
      return [
        {
          slug: recipe.slug,
          version,
          inputHash,
          kcalPerServing: kcal === null || kcal === undefined ? null : kcal,
          totalMinutes,
          contains: containsAllergens,
          flags: flagsOf(computed, compositionUnverified, estimatedFood),
        },
      ]
    },
  )
  const clean = rows.filter(({ flags }) => flags.length === 0)
  return {
    batchHash: batchHashOf(clean),
    clean,
    needsLook: rows.filter(({ flags }) => flags.length > 0),
  }
}

export async function approveBatch(
  prisma: PrismaClient,
  { reviewer, batchHashPrefix, slugPrefix }: BatchApprovalRequest,
): Promise<BatchApprovalResult> {
  const report = await buildBatchReport(prisma, { slugPrefix })
  if (
    batchHashPrefix.length < MIN_BATCH_HASH_PREFIX ||
    !report.batchHash.startsWith(batchHashPrefix)
  ) {
    throw new Error(
      'The batch hash does not match the report that was shown; run the report again',
    )
  }
  const published: string[] = []
  for (const { slug, version, inputHash } of report.clean) {
    const inputHashPrefix = inputHash.slice(0, MIN_BATCH_HASH_PREFIX)
    await approveRecipe(prisma, { slug, version, reviewer, inputHashPrefix })
    await publishRecipe(prisma, { slug, version, inputHashPrefix })
    published.push(`${slug} version ${version}`)
  }
  return { published }
}

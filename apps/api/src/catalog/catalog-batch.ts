import { createHash } from 'node:crypto'

import type {
  MealType,
  Prisma,
  PrismaClient,
} from '../generated/prisma/client.js'
import {
  approveRecipe,
  computedSchema,
  publishRecipe,
} from './catalog-review.js'
import { ESTIMATE_SOURCE_PREFIX } from './constants.js'

const BATCH_HASH_LENGTH = 16
const MIN_BATCH_HASH_PREFIX = 12
const MAX_ENERGY_EXCESS_RATIO = 0.05
const MAX_ENERGY_SHORTFALL_RATIO = 0.15
const MIN_KCAL_PER_SERVING = 100
const MIN_SNACK_KCAL_PER_SERVING = 80
const MAX_KCAL_PER_SERVING = 1200

export const ATTENTION_FLAGS = [
  'ESTIMATED_FOOD',
  'UNVERIFIED_COMPOSITION',
  'ENERGY_MISMATCH',
  'KCAL_OUTLIER',
  'NUTRITION_INCOMPLETE',
] as const

export type AttentionFlag = (typeof ATTENTION_FLAGS)[number]

export const ACCEPTABLE_FLAGS = [
  'ESTIMATED_FOOD',
  'UNVERIFIED_COMPOSITION',
] as const satisfies readonly AttentionFlag[]

export type AcceptableFlag = (typeof ACCEPTABLE_FLAGS)[number]

export interface BatchRow {
  slug: string
  version: number
  inputHash: string
  kcalPerServing: number | null
  totalMinutes: number
  contains: string[]
  flags: AttentionFlag[]
  estimatedFoods: string[]
  unknownAllergenFoods: string[]
  draftFoods: string[]
}

export interface BatchReport {
  batchHash: string
  clean: BatchRow[]
  needsLook: BatchRow[]
  foodsToReview: string[]
  acceptedFlags: AcceptableFlag[]
  estimatedFoods: string[]
  unknownAllergenFoods: string[]
}

export interface BatchScope {
  slugPrefix?: string
  accept?: readonly AcceptableFlag[]
}

export interface BatchApprovalRequest extends BatchScope {
  reviewer: string
  batchHashPrefix: string
}

export interface BatchApprovalResult {
  published: { name: string; foodsReviewed: string[]; retired: number[] }[]
  failed: { name: string; message: string }[]
}

interface FlagInput {
  mealType: MealType
  computed: unknown
  compositionUnverified: boolean
  foods: readonly { sourceDescription: string; allergenKnowledge: string }[]
}

function isEnergyPlausible(
  energyCheck: {
    statedKcal?: number | null | undefined
    macroKcal?: number | null | undefined
    differenceRatio: number | null
  } | null,
) {
  if (!energyCheck || energyCheck.differenceRatio === null) return false
  const { statedKcal, macroKcal, differenceRatio } = energyCheck
  const isShortfall =
    typeof statedKcal === 'number' &&
    typeof macroKcal === 'number' &&
    statedKcal < macroKcal
  return (
    differenceRatio <=
    (isShortfall ? MAX_ENERGY_SHORTFALL_RATIO : MAX_ENERGY_EXCESS_RATIO)
  )
}

export function flagsOf({
  mealType,
  computed,
  compositionUnverified,
  foods,
}: FlagInput) {
  const flags: AttentionFlag[] = []
  if (
    foods.some(({ sourceDescription }) =>
      sourceDescription.startsWith(ESTIMATE_SOURCE_PREFIX),
    )
  ) {
    flags.push('ESTIMATED_FOOD')
  }
  if (
    compositionUnverified ||
    foods.some(({ allergenKnowledge }) => allergenKnowledge === 'UNKNOWN')
  ) {
    flags.push('UNVERIFIED_COMPOSITION')
  }
  const parsed = computedSchema.safeParse(computed)
  const nutrition = parsed.success ? parsed.data.nutrition : null
  if (!nutrition || nutrition.missing.length > 0) {
    flags.push('NUTRITION_INCOMPLETE')
    return flags
  }
  if (!isEnergyPlausible(nutrition.energyCheck)) flags.push('ENERGY_MISMATCH')
  const { kcal } = nutrition.perServing
  const minimum =
    mealType === 'SNACK' ? MIN_SNACK_KCAL_PER_SERVING : MIN_KCAL_PER_SERVING
  if (kcal === null || kcal < minimum || kcal > MAX_KCAL_PER_SERVING) {
    flags.push('KCAL_OUTLIER')
  }
  return flags
}

function batchHashOf(
  rows: readonly BatchRow[],
  accepted: readonly AcceptableFlag[],
) {
  const lines = [
    ...rows.map(
      ({ slug, version, inputHash }) => `${slug}#${version}:${inputHash}`,
    ),
    ...accepted.map((flag) => `accept:${flag}`),
  ].sort()
  return createHash('sha256')
    .update(lines.join('\n'))
    .digest('hex')
    .slice(0, BATCH_HASH_LENGTH)
}

export const BATCH_VERSION_INCLUDE = {
  recipe: true,
  ingredients: { include: { foodItem: true } },
  swaps: { include: { toFoodItem: true } },
} as const satisfies Prisma.RecipeVersionInclude

export type BatchVersion = Prisma.RecipeVersionGetPayload<{
  include: typeof BATCH_VERSION_INCLUDE
}>

export function toBatchRow({
  recipe,
  version,
  inputHash,
  mealType,
  computed,
  totalMinutes,
  containsAllergens,
  compositionUnverified,
  ingredients,
  swaps,
}: BatchVersion): BatchRow | null {
  if (inputHash === null) return null
  const foods = [
    ...ingredients.map(({ foodItem }) => foodItem),
    ...swaps.map(({ toFoodItem }) => toFoodItem),
  ]
  const parsed = computedSchema.safeParse(computed)
  const kcal = parsed.success
    ? (parsed.data.nutrition?.perServing.kcal ?? null)
    : null
  return {
    slug: recipe.slug,
    version,
    inputHash,
    kcalPerServing: kcal,
    totalMinutes,
    contains: containsAllergens,
    flags: flagsOf({ mealType, computed, compositionUnverified, foods }),
    estimatedFoods: foods
      .filter(({ sourceDescription }) =>
        sourceDescription.startsWith(ESTIMATE_SOURCE_PREFIX),
      )
      .map(({ foodKey, revision }) => `${foodKey}#${revision}`),
    unknownAllergenFoods: foods
      .filter(({ allergenKnowledge }) => allergenKnowledge === 'UNKNOWN')
      .map(({ foodKey, revision }) => `${foodKey}#${revision}`),
    draftFoods: foods
      .filter(({ status }) => status === 'DRAFT')
      .map(({ foodKey, revision }) => `${foodKey}#${revision}`),
  }
}

export function isAccepted(
  flags: readonly AttentionFlag[],
  accepted: readonly AcceptableFlag[],
) {
  return flags.every((flag) => accepted.some((candidate) => candidate === flag))
}

export async function buildBatchReport(
  prisma: Pick<PrismaClient, 'recipeVersion'>,
  { slugPrefix, accept = [] }: BatchScope = {},
): Promise<BatchReport> {
  const acceptedFlags = [...new Set(accept)].sort()
  const versions = await prisma.recipeVersion.findMany({
    where: {
      status: 'DRAFT',
      blockers: { none: {} },
      ...(slugPrefix === undefined
        ? {}
        : { recipe: { slug: { startsWith: slugPrefix } } }),
    },
    include: BATCH_VERSION_INCLUDE,
    orderBy: [{ recipe: { slug: 'asc' } }, { version: 'asc' }],
  })
  const rows = versions.flatMap((version) => {
    const row = toBatchRow(version)
    return row ? [row] : []
  })
  const isClean = ({ flags }: BatchRow) => isAccepted(flags, acceptedFlags)
  const clean = rows.filter(isClean)
  return {
    batchHash: batchHashOf(clean, acceptedFlags),
    clean,
    needsLook: rows.filter((row) => !isClean(row)),
    foodsToReview: [...new Set(clean.flatMap(({ draftFoods }) => draftFoods))],
    acceptedFlags,
    estimatedFoods: [
      ...new Set(clean.flatMap(({ estimatedFoods }) => estimatedFoods)),
    ],
    unknownAllergenFoods: [
      ...new Set(
        clean.flatMap(({ unknownAllergenFoods }) => unknownAllergenFoods),
      ),
    ],
  }
}

export async function approveBatch(
  prisma: PrismaClient,
  { reviewer, batchHashPrefix, slugPrefix, accept }: BatchApprovalRequest,
): Promise<BatchApprovalResult> {
  const report = await buildBatchReport(prisma, { slugPrefix, accept })
  if (
    batchHashPrefix.length < MIN_BATCH_HASH_PREFIX ||
    !report.batchHash.startsWith(batchHashPrefix)
  ) {
    throw new Error(
      'The batch hash does not match the report that was shown; run the report again',
    )
  }
  const result: BatchApprovalResult = { published: [], failed: [] }
  for (const { slug, version, inputHash } of report.clean) {
    const name = `${slug} version ${version}`
    const inputHashPrefix = inputHash.slice(0, MIN_BATCH_HASH_PREFIX)
    try {
      const { foodsReviewed } = await approveRecipe(prisma, {
        slug,
        version,
        reviewer,
        inputHashPrefix,
      })
      const { retiredVersions } = await publishRecipe(prisma, {
        slug,
        version,
        inputHashPrefix,
      })
      result.published.push({ name, foodsReviewed, retired: retiredVersions })
    } catch (error) {
      result.failed.push({
        name,
        message: error instanceof Error ? error.message : 'Unknown error',
      })
    }
  }
  return result
}

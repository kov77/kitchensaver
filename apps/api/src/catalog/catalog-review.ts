import * as zod from 'zod'

import type { PrismaClient } from '../generated/prisma/client.js'
import { ESTIMATE_SOURCE_PREFIX } from './constants.js'

export const computedSchema = zod.object({
  nutrition: zod
    .object({
      perServing: zod.object({
        kcal: zod.number().nullable(),
        proteinG: zod.number().nullable(),
        fatG: zod.number().nullable(),
        carbsG: zod.number().nullable(),
      }),
      missing: zod.array(zod.unknown()),
      energyCheck: zod
        .object({
          statedKcal: zod.number().nullable().optional(),
          macroKcal: zod.number().nullable().optional(),
          differenceRatio: zod.number().nullable(),
        })
        .nullable(),
    })
    .nullable(),
})

export interface ReviewTarget {
  slug: string
  version: number
}

export interface PublishRequest extends ReviewTarget {
  inputHashPrefix: string
}

export interface ApprovalRequest extends PublishRequest {
  reviewer: string
}

export interface ApprovalResult {
  foodsReviewed: string[]
}

export interface RecipeListRow {
  slug: string
  version: number
  status: string
  blockers: number
}

const HASH_PREFIX_LENGTH = 12

interface FoodLineSource {
  foodKey: string
  revision: number
  status: string
  sourceDescription: string
  allergenKnowledge: string
}

function assertShownHash(inputHash: string | null, inputHashPrefix: string) {
  if (
    inputHash === null ||
    inputHashPrefix.length < HASH_PREFIX_LENGTH ||
    !inputHash.startsWith(inputHashPrefix)
  ) {
    throw new Error(
      'The input hash does not match the version that was shown; review it again',
    )
  }
}

function perServing(value: number | null, unit: string) {
  return value === null ? 'unknown' : `${Math.round(value)} ${unit}`
}

function listOf(values: readonly string[]) {
  return values.length === 0 ? 'none' : values.join(', ')
}

async function loadVersion(
  prisma: Pick<PrismaClient, 'recipeVersion'>,
  { slug, version }: ReviewTarget,
) {
  const found = await prisma.recipeVersion.findFirst({
    where: { version, recipe: { slug } },
    include: {
      recipe: true,
      translations: { where: { language: 'en' } },
      ingredients: {
        orderBy: { position: 'asc' },
        include: { foodItem: true },
      },
      swaps: { include: { toFoodItem: true } },
      steps: {
        orderBy: { n: 'asc' },
        include: { translations: { where: { language: 'en' } } },
      },
      safetyRules: true,
      blockers: true,
    },
  })
  if (!found) throw new Error(`Recipe ${slug} version ${version} not found`)
  return found
}

function foodLine({
  foodKey,
  revision,
  status,
  sourceDescription,
  allergenKnowledge,
}: FoodLineSource) {
  const estimated = sourceDescription.startsWith(ESTIMATE_SOURCE_PREFIX)
  return `${foodKey} r${revision} [${status}]${estimated ? ' ESTIMATE FROM A SIMILAR PRODUCT' : ''}${allergenKnowledge === 'UNKNOWN' ? ' ALLERGENS UNKNOWN' : ''}`
}

export async function listRecipes(prisma: PrismaClient) {
  const versions = await prisma.recipeVersion.findMany({
    include: { recipe: true, _count: { select: { blockers: true } } },
    orderBy: [{ recipe: { slug: 'asc' } }, { version: 'asc' }],
  })
  return versions.map(({ recipe, version, status, _count }): RecipeListRow => ({
    slug: recipe.slug,
    version,
    status,
    blockers: _count.blockers,
  }))
}

export async function describeRecipe(
  prisma: PrismaClient,
  target: ReviewTarget,
) {
  const recipe = await loadVersion(prisma, target)
  const computed = computedSchema.safeParse(recipe.computed)
  const nutrition = computed.success ? computed.data.nutrition : null
  const title = recipe.translations[0]?.title ?? recipe.recipe.slug
  const lines = [
    `${title} (${recipe.recipe.slug} version ${recipe.version}, ${recipe.status})`,
    `input hash: ${recipe.inputHash ?? 'none'}`,
    `meal ${recipe.mealType}, ${recipe.cuisine}, difficulty ${recipe.difficulty}, ${recipe.servings} servings (${recipe.servingsMin}-${recipe.servingsMax}), vegetarian ${recipe.isVegetarian}, vegan ${recipe.isVegan}`,
    `time: ${recipe.totalMinutes} min total, ${recipe.activeMinutes} min active, ${recipe.unattendedMinutes} min unattended`,
    nutrition
      ? `per serving: ${perServing(nutrition.perServing.kcal, 'kcal')}, protein ${perServing(nutrition.perServing.proteinG, 'g')}, fat ${perServing(nutrition.perServing.fatG, 'g')}, carbs ${perServing(nutrition.perServing.carbsG, 'g')}; missing nutrient data: ${nutrition.missing.length}`
      : computed.success
        ? 'per serving: no nutrition result'
        : 'per serving: the stored result is unreadable',
    `contains: ${listOf(recipe.containsAllergens)}`,
    `may contain: ${listOf(recipe.mayContainAllergens)}`,
    `possible (unverified composition): ${listOf(recipe.possibleAllergens)}`,
    `composition unverified: ${recipe.compositionUnverified}`,
    `leftovers: ${recipe.leftovers === null ? 'none' : JSON.stringify(recipe.leftovers)}`,
    'ingredients:',
    ...recipe.ingredients.map(
      ({ localId, grams, form, required, foodItem }) =>
        `  ${localId}: ${grams.toString()} g ${form} ${foodLine(foodItem)}${required ? '' : ' optional'}`,
    ),
    'swaps:',
    ...recipe.swaps.map(
      ({ ratio, toFoodItem }) =>
        `  to ${foodLine(toFoodItem)}, ratio ${ratio.toString()}`,
    ),
    'safety rules:',
    ...recipe.safetyRules.map(
      ({ productClass, minInternalTempF, restMinutes }) =>
        `  ${productClass}: ${minInternalTempF} F, rest ${restMinutes} min`,
    ),
    'steps:',
    ...recipe.steps.map(
      ({ n, attended, durationMinutes, translations }) =>
        `  ${n}. [${attended ? 'attended' : 'unattended'}, ${durationMinutes} min] ${translations[0]?.text ?? ''}`,
    ),
    `blockers: ${recipe.blockers.length === 0 ? 'none' : recipe.blockers.map(({ code }) => code).join(', ')}`,
  ]
  return lines
}

export async function approveRecipe(
  prisma: PrismaClient,
  { slug, version, reviewer, inputHashPrefix }: ApprovalRequest,
): Promise<ApprovalResult> {
  return prisma.$transaction(async (transaction) => {
    const recipe = await loadVersion(transaction, { slug, version })
    if (recipe.status !== 'DRAFT') {
      throw new Error(`The version is ${recipe.status}, not DRAFT`)
    }
    if (recipe.blockers.length > 0) {
      throw new Error('The version has blockers and cannot be approved')
    }
    assertShownHash(recipe.inputHash, inputHashPrefix)
    const reviewedAt = new Date()
    const usedFoods = [
      ...recipe.ingredients.map(({ foodItem }) => foodItem),
      ...recipe.swaps.map(({ toFoodItem }) => toFoodItem),
    ]
    const unusable = usedFoods.find(
      ({ status }) =>
        status !== 'DRAFT' && status !== 'REVIEWED' && status !== 'PUBLISHED',
    )
    if (unusable) {
      throw new Error(
        `Food ${unusable.foodKey}#${unusable.revision} is ${unusable.status}`,
      )
    }
    const draftFoods = new Map(
      usedFoods
        .filter(({ status }) => status === 'DRAFT')
        .map((food) => [`${food.foodKey}#${food.revision}`, food]),
    )
    for (const { foodKey, revision } of draftFoods.values()) {
      const { count } = await transaction.foodItem.updateMany({
        where: { foodKey, revision, status: 'DRAFT' },
        data: { status: 'REVIEWED', reviewedBy: reviewer, reviewedAt },
      })
      if (count !== 1) throw new Error('A food changed during the review')
    }
    const { count } = await transaction.recipeVersion.updateMany({
      where: { id: recipe.id, status: 'DRAFT', inputHash: recipe.inputHash },
      data: { status: 'REVIEWED', reviewedBy: reviewer, reviewedAt },
    })
    if (count !== 1) throw new Error('The version changed during the review')
    return {
      foodsReviewed: [...draftFoods.values()].map(
        ({ foodKey, revision }) => `${foodKey}#${revision}`,
      ),
    }
  })
}

export async function publishRecipe(
  prisma: PrismaClient,
  { slug, version, inputHashPrefix }: PublishRequest,
) {
  return prisma.$transaction(async (transaction) => {
    const recipe = await transaction.recipeVersion.findFirst({
      where: { version, recipe: { slug } },
    })
    if (!recipe) throw new Error(`Recipe ${slug} version ${version} not found`)
    if (recipe.status !== 'REVIEWED') {
      throw new Error(`The version is ${recipe.status}, not REVIEWED`)
    }
    assertShownHash(recipe.inputHash, inputHashPrefix)
    const retired = await transaction.recipeVersion.updateManyAndReturn({
      where: { recipeId: recipe.recipeId, status: 'PUBLISHED' },
      data: {
        status: 'RETIRED',
        retiredAt: new Date(),
        retiredReason: 'SUPERSEDED',
      },
    })
    const { count } = await transaction.recipeVersion.updateMany({
      where: { id: recipe.id, status: 'REVIEWED', inputHash: recipe.inputHash },
      data: { status: 'PUBLISHED' },
    })
    if (count !== 1) throw new Error('The version changed during publishing')
    return {
      retiredVersions: retired.map(
        ({ version: retiredVersion }) => retiredVersion,
      ),
    }
  })
}

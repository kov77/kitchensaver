import * as zod from 'zod'

import type { PrismaClient } from '../generated/prisma/client.js'

const ESTIMATE_PREFIX = 'Estimate from a similar product'

const computedSchema = zod.object({
  nutrition: zod
    .object({
      perServing: zod.object({
        kcal: zod.number().nullable(),
        proteinG: zod.number().nullable(),
        fatG: zod.number().nullable(),
        carbsG: zod.number().nullable(),
      }),
      missing: zod.array(zod.unknown()),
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
      swaps: true,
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
  const computed = computedSchema.parse(recipe.computed)
  const nutrition = computed.nutrition
  const title = recipe.translations[0]?.title ?? recipe.recipe.slug
  const lines = [
    `${title} (${recipe.recipe.slug} version ${recipe.version}, ${recipe.status})`,
    `input hash: ${recipe.inputHash ?? 'none'}`,
    `meal ${recipe.mealType}, ${recipe.cuisine}, difficulty ${recipe.difficulty}, ${recipe.servings} servings (${recipe.servingsMin}-${recipe.servingsMax}), vegetarian ${recipe.isVegetarian}, vegan ${recipe.isVegan}`,
    `time: ${recipe.totalMinutes} min total, ${recipe.activeMinutes} min active, ${recipe.unattendedMinutes} min unattended`,
    nutrition
      ? `per serving: ${perServing(nutrition.perServing.kcal, 'kcal')}, protein ${perServing(nutrition.perServing.proteinG, 'g')}, fat ${perServing(nutrition.perServing.fatG, 'g')}, carbs ${perServing(nutrition.perServing.carbsG, 'g')}; missing nutrient data: ${nutrition.missing.length}`
      : 'per serving: no nutrition result',
    `contains: ${listOf(recipe.containsAllergens)}`,
    `may contain: ${listOf(recipe.mayContainAllergens)}`,
    `possible (unverified composition): ${listOf(recipe.possibleAllergens)}`,
    `composition unverified: ${recipe.compositionUnverified}`,
    `leftovers: ${recipe.leftovers === null ? 'none' : JSON.stringify(recipe.leftovers)}`,
    'ingredients:',
    ...recipe.ingredients.map(
      ({ localId, grams, form, required, foodItem }) => {
        const estimated = foodItem.sourceDescription.startsWith(ESTIMATE_PREFIX)
        return `  ${localId}: ${grams.toString()} g ${form} ${foodItem.foodKey} r${foodItem.revision} [${foodItem.status}]${required ? '' : ' optional'}${estimated ? ' ESTIMATE FROM A SIMILAR PRODUCT' : ''}${foodItem.allergenKnowledge === 'UNKNOWN' ? ' ALLERGENS UNKNOWN' : ''}`
      },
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
    const draftFoods = new Map(
      [
        ...recipe.ingredients.map(({ foodItem }) => foodItem),
        ...(await transaction.foodItem.findMany({
          where: {
            OR: recipe.swaps.map(({ toFoodKey, toFoodRevision }) => ({
              foodKey: toFoodKey,
              revision: toFoodRevision,
            })),
          },
        })),
      ]
        .filter(({ status }) => status === 'DRAFT')
        .map((food) => [`${food.foodKey}#${food.revision}`, food]),
    )
    for (const { foodKey, revision } of draftFoods.values()) {
      await transaction.foodItem.update({
        where: { foodKey_revision: { foodKey, revision } },
        data: { status: 'REVIEWED', reviewedBy: reviewer, reviewedAt },
      })
    }
    await transaction.recipeVersion.update({
      where: { id: recipe.id },
      data: { status: 'REVIEWED', reviewedBy: reviewer, reviewedAt },
    })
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
    await transaction.recipeVersion.update({
      where: { id: recipe.id },
      data: { status: 'PUBLISHED' },
    })
    return { retiredVersions: retired.map((row) => row.version) }
  })
}

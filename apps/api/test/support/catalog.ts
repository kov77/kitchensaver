import { createHash, randomUUID } from 'node:crypto'

import { PrismaPg } from '@prisma/adapter-pg'
import { onTestFinished } from 'vitest'

import { PrismaClient, type Prisma } from '../../src/generated/prisma/client.js'
import {
  CLASSIFICATION_SCHEMA_VERSION,
  LEFTOVER_CATEGORIES,
  LEFTOVER_SOURCES,
  LEFTOVERS_MIN_REHEAT_TEMPERATURE_F,
  LEFTOVERS_SCHEMA_VERSION,
  type LeftoverCategory,
} from '../../src/catalog/constants.js'
import { resolveTestDatabaseUrl } from './test-database-url.js'

export function createCatalogClient() {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: resolveTestDatabaseUrl({
        TEST_DATABASE_URL: process.env['DATABASE_URL'],
      }),
    }),
  })
  onTestFinished(() => prisma.$disconnect())
  return prisma
}

export const VALID_CLASSIFICATION = {
  schemaVersion: CLASSIFICATION_SCHEMA_VERSION,
  technique: 'STIR_FRY',
  structure: 'RICE_DISH',
  flavorBase: 'soy-ginger',
  culinaryFamily: 'stir-fry',
} satisfies Prisma.InputJsonObject

export function validLeftovers(
  category: LeftoverCategory,
  overrides: Prisma.InputJsonObject = {},
): Prisma.InputJsonObject {
  const { fridgeDaysMax, freezerMonthsMax, source } =
    LEFTOVER_CATEGORIES[category]
  return {
    schemaVersion: LEFTOVERS_SCHEMA_VERSION,
    category,
    fridgeDays: fridgeDaysMax,
    freezerMonths: freezerMonthsMax,
    reheatMinInternalTempF: LEFTOVERS_MIN_REHEAT_TEMPERATURE_F,
    source: LEFTOVER_SOURCES[source],
    ...overrides,
  }
}

export function uniqueFoodKey(name = 'item') {
  return `food:${name}-${randomUUID()}`
}

export async function createFoodItem(
  prisma: PrismaClient,
  overrides: Partial<Prisma.FoodItemUncheckedCreateInput> = {},
) {
  const foodKey = overrides.foodKey ?? uniqueFoodKey()
  await prisma.food.upsert({
    where: { key: foodKey },
    create: { key: foodKey },
    update: {},
  })
  return prisma.foodItem.create({
    data: {
      foodKey,
      revision: 1,
      form: 'RAW',
      foodGroup: 'vegetable',
      kcalPer100g: 100,
      kcalDerivation: 'Reported by the source',
      kcalSamples: 3,
      proteinGPer100g: 10,
      fatGPer100g: 5,
      carbsGPer100g: 20,
      sourceKind: 'USDA_FDC',
      sourceExternalId: '170379',
      sourceDataType: 'SR Legacy',
      sourceRelease: '2018-04',
      sourceDescription: 'Test food',
      sourceRetrievedAt: new Date('2026-11-28'),
      allergenKnowledge: 'KNOWN',
      allergenEvidence: 'INHERENT',
      allergens: [],
      mayContain: [],
      otherAllergenLabels: [],
      possibleAllergens: [],
      ...overrides,
    },
  })
}

export function reviewFood(
  prisma: PrismaClient,
  { foodKey, revision }: { foodKey: string; revision: number },
) {
  return prisma.foodItem.update({
    where: { foodKey_revision: { foodKey, revision } },
    data: {
      status: 'REVIEWED',
      reviewedBy: 'tester',
      reviewedAt: new Date(),
    },
  })
}

export async function createRecipeVersion(
  prisma: PrismaClient,
  overrides: Partial<Prisma.RecipeVersionUncheckedCreateInput> = {},
  { recipeId }: { recipeId?: string } = {},
) {
  const recipe = recipeId
    ? { id: recipeId }
    : await prisma.recipe.create({
        data: { slug: `test-${randomUUID()}`, kind: 'DISH' },
      })
  return prisma.recipeVersion.create({
    data: {
      recipeId: recipe.id,
      version: 1,
      mealType: 'DINNER',
      cuisine: 'American',
      difficulty: 1,
      servings: 2,
      servingsMin: 1,
      servingsMax: 6,
      portioningMode: 'COMPONENT_BASED',
      activeMinutes: 10,
      unattendedMinutes: 20,
      totalMinutes: 25,
      isVegetarian: false,
      isVegan: false,
      containsAllergens: [],
      mayContainAllergens: [],
      possibleAllergens: [],
      compositionUnverified: false,
      origin: 'AUTHORED',
      ...overrides,
    },
  })
}

export function reviewRecipeVersion(prisma: PrismaClient, id: string) {
  return prisma.recipeVersion.update({
    where: { id },
    data: {
      status: 'REVIEWED',
      reviewedBy: 'tester',
      reviewedAt: new Date(),
      computed: {},
      inputHash: 'hash',
      classification: VALID_CLASSIFICATION,
    },
  })
}

export async function createDraftVersionWithContent(
  prisma: PrismaClient,
  versionOverrides: Partial<Prisma.RecipeVersionUncheckedCreateInput> = {},
) {
  const food = await createFoodItem(prisma)
  await reviewFood(prisma, food)
  const version = await createRecipeVersion(prisma, versionOverrides)
  const component = await prisma.recipeComponent.create({
    data: { recipeVersionId: version.id, key: 'main', position: 0 },
  })
  const ingredient = await prisma.recipeIngredient.create({
    data: {
      recipeVersionId: version.id,
      localId: 'main-food',
      position: 0,
      foodKey: food.foodKey,
      foodRevision: food.revision,
      grams: 100,
      form: 'RAW',
      role: 'MAIN',
      componentId: component.id,
    },
  })
  const step = await prisma.recipeStep.create({
    data: {
      recipeVersionId: version.id,
      localId: 's1',
      n: 1,
      phase: 'COOK',
      attended: true,
      durationMinutes: 5,
      after: [],
      uses: [],
      ingredientIds: ['main-food'],
    },
  })
  await prisma.recipeTranslation.create({
    data: {
      recipeVersionId: version.id,
      language: 'en',
      title: 'Test dish',
      summary: 'A test dish',
    },
  })
  await prisma.recipeStepTranslation.create({
    data: { recipeStepId: step.id, language: 'en', text: 'Cook it.' },
  })
  const swapFood = await createFoodItem(prisma)
  await reviewFood(prisma, swapFood)
  await prisma.recipeSwap.create({
    data: {
      recipeVersionId: version.id,
      ingredientId: ingredient.id,
      toFoodKey: swapFood.foodKey,
      toFoodRevision: swapFood.revision,
      ratio: 1,
    },
  })
  await prisma.recipeSafety.create({
    data: {
      recipeVersionId: version.id,
      ingredientId: ingredient.id,
      productClass: 'poultry',
      minInternalTempF: 165,
      sourceName: 'FSIS',
      sourceRetrievedAt: new Date('2026-11-28'),
    },
  })
  return { version, food, ingredient, step }
}

export function openTransaction(
  prisma: PrismaClient,
  work: (transaction: Prisma.TransactionClient) => Promise<unknown>,
) {
  let release: () => void = () => undefined
  let markStarted: () => void = () => undefined
  const mayFinish = new Promise<void>((resolve) => {
    release = resolve
  })
  const started = new Promise<void>((resolve) => {
    markStarted = resolve
  })
  const finished = prisma.$transaction(async (transaction) => {
    await work(transaction)
    markStarted()
    await mayFinish
  })
  return { ready: Promise.race([started, finished]), release, finished }
}

export async function isStillWaiting(
  promise: Promise<unknown>,
  milliseconds = 300,
) {
  const outcome = await Promise.race([
    promise.then(
      () => 'settled',
      () => 'settled',
    ),
    new Promise((resolve) =>
      setTimeout(() => resolve('waiting'), milliseconds),
    ),
  ])
  return outcome === 'waiting'
}

export const TEST_IMAGE_BASE_URL = 'https://images.example.test'

export async function storeCatalogImage(
  prisma: PrismaClient,
  owner:
    { recipeVersionId: string } | { foodKey: string; foodRevision: number },
) {
  const sha256 = createHash('sha256').update(randomUUID()).digest('hex')
  const folder =
    'recipeVersionId' in owner
      ? `recipes/test-${randomUUID()}/1`
      : `foods/test-${randomUUID()}/${owner.foodRevision}`
  const objectKey = `catalog/v1/${folder}/${sha256}-288.webp`
  await prisma.catalogImage.create({
    data: {
      ...owner,
      width: 288,
      height: 288,
      contentType: 'image/webp',
      byteSize: 1000,
      sha256,
      objectKey,
    },
  })
  return { url: `${TEST_IMAGE_BASE_URL}/${objectKey}`, width: 288, height: 288 }
}

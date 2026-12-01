import { Prisma, type PrismaClient } from '../generated/prisma/client.js'
import type { FoodRecord } from './food-record.schema.js'
import type { RecipeRecord } from './recipe-record.schema.js'
import { validateRecipe, type RecipeValidation } from './recipe-validation.js'

const IMPORT_TIMEOUT_MILLISECONDS = 600_000

export interface RecipeImportReport {
  created: string[]
  updated: string[]
  unchanged: string[]
  conflicts: { slug: string; version: number; status: string }[]
  blocked: { slug: string; codes: string[] }[]
}

function perServing(value: number | null, servings: number) {
  return value === null ? null : value / servings
}

function computedOf(
  record: RecipeRecord,
  { nutrition, schedule, allergens, inputHash }: RecipeValidation,
): Prisma.InputJsonObject {
  const servings = record.servings.base
  return {
    schemaVersion: 1,
    inputHash,
    nutrition: nutrition
      ? {
          totals: nutrition.totals,
          perServing: {
            kcal: perServing(nutrition.totals.kcal, servings),
            proteinG: perServing(nutrition.totals.proteinG, servings),
            fatG: perServing(nutrition.totals.fatG, servings),
            carbsG: perServing(nutrition.totals.carbsG, servings),
          },
          missing: nutrition.missing,
          finishedMassG: nutrition.finishedMassG,
          energyCheck: nutrition.energyCheck,
        }
      : null,
    time: {
      activeMinutes: schedule.activeMinutes,
      unattendedMinutes: schedule.unattendedMinutes,
      totalMinutes: schedule.totalMinutes,
    },
    resources: {
      maxBurnerConcurrency: schedule.maxBurnerConcurrency,
      burnerLimit: record.resources.burner,
    },
    allergens,
  }
}

function versionColumns(record: RecipeRecord, validation: RecipeValidation) {
  const { schedule, allergens, inputHash } = validation
  return {
    mealType: record.mealType,
    cuisine: record.cuisine,
    difficulty: record.difficulty,
    servings: record.servings.base,
    servingsMin: record.servings.min,
    servingsMax: record.servings.max,
    portioningMode: record.portioningMode,
    mealPrep: record.mealPrep,
    familyFriendly: record.familyFriendly,
    classification: record.classification,
    leftovers: record.leftovers ?? Prisma.DbNull,
    activeMinutes: schedule.activeMinutes,
    unattendedMinutes: schedule.unattendedMinutes,
    totalMinutes: schedule.totalMinutes,
    isVegetarian: record.isVegetarian,
    isVegan: record.isVegan,
    containsAllergens: allergens.contains,
    mayContainAllergens: allergens.mayContain,
    possibleAllergens: allergens.possible,
    compositionUnverified: allergens.unverifiedIngredients.length > 0,
    computed: computedOf(record, validation),
    inputHash,
    origin: record.origin,
  } satisfies Omit<
    Prisma.RecipeVersionUncheckedCreateInput,
    'recipeId' | 'version' | 'status'
  >
}

async function writeChildren(
  transaction: Prisma.TransactionClient,
  versionId: string,
  record: RecipeRecord,
  validation: RecipeValidation,
) {
  const componentIds = new Map<string, string>()
  for (const [position, { key }] of record.components.entries()) {
    const { id } = await transaction.recipeComponent.create({
      data: { recipeVersionId: versionId, key, position },
    })
    componentIds.set(key, id)
  }
  const ingredientIds = new Map<string, string>()
  for (const [position, ingredient] of record.ingredients.entries()) {
    const { id } = await transaction.recipeIngredient.create({
      data: {
        recipeVersionId: versionId,
        localId: ingredient.id,
        position,
        foodKey: ingredient.food.key,
        foodRevision: ingredient.food.revision,
        grams: ingredient.grams,
        form: ingredient.form,
        yieldFactor: ingredient.yieldFactor ?? null,
        yieldBasis: ingredient.yieldBasis ?? null,
        role: ingredient.role,
        required: ingredient.required,
        componentId: ingredient.component
          ? (componentIds.get(ingredient.component) ?? null)
          : null,
        displayAmount: ingredient.display?.amount ?? null,
        displayUnit: ingredient.display?.unit ?? null,
      },
    })
    ingredientIds.set(ingredient.id, id)
  }
  for (const swap of record.swaps) {
    await transaction.recipeSwap.create({
      data: {
        recipeVersionId: versionId,
        ingredientId: requiredId(ingredientIds, swap.ingredientId),
        toFoodKey: swap.to.key,
        toFoodRevision: swap.to.revision,
        ratio: swap.ratio,
      },
    })
  }
  for (const step of record.steps) {
    const { id } = await transaction.recipeStep.create({
      data: {
        recipeVersionId: versionId,
        localId: step.id,
        n: step.n,
        phase: step.phase,
        attended: step.attended,
        durationMinutes: step.durationMinutes,
        after: step.after,
        uses: step.uses,
        ingredientIds: step.ingredients,
      },
    })
    await transaction.recipeStepTranslation.create({
      data: { recipeStepId: id, language: 'en', text: step.text.en },
    })
  }
  await transaction.recipeTranslation.create({
    data: {
      recipeVersionId: versionId,
      language: 'en',
      title: record.title.en,
      summary: record.summary.en,
    },
  })
  for (const rule of record.safety) {
    await transaction.recipeSafety.create({
      data: {
        recipeVersionId: versionId,
        ingredientId: requiredId(ingredientIds, rule.ingredientId),
        productClass: rule.productClass,
        minInternalTempF: rule.minInternalTempF,
        restMinutes: rule.restMinutes,
        sourceName: rule.source.name,
        sourceUrl: rule.source.url,
        sourceRetrievedAt: new Date(rule.source.retrievedOn),
      },
    })
  }
  await transaction.recipeBlocker.deleteMany({
    where: { recipeVersionId: versionId },
  })
  for (const { code, details } of validation.blockers) {
    await transaction.recipeBlocker.create({
      data: { recipeVersionId: versionId, code, details },
    })
  }
}

function requiredId(ids: ReadonlyMap<string, string>, localId: string) {
  const id = ids.get(localId)
  if (id === undefined) throw new Error(`Unknown local id ${localId}`)
  return id
}

async function assertFoodsExist(
  prisma: PrismaClient,
  records: readonly RecipeRecord[],
) {
  const wanted = new Map(
    records
      .flatMap(({ ingredients, swaps }) => [
        ...ingredients.map(({ food }) => food),
        ...swaps.map(({ to }) => to),
      ])
      .map(({ key, revision }) => [`${key}#${revision}`, { key, revision }]),
  )
  const found = await prisma.foodItem.findMany({
    where: {
      OR: [...wanted.values()].map(({ key, revision }) => ({
        foodKey: key,
        revision,
      })),
    },
    select: { foodKey: true, revision: true },
  })
  const present = new Set(
    found.map(({ foodKey, revision }) => `${foodKey}#${revision}`),
  )
  const missing = [...wanted.keys()].filter((id) => !present.has(id))
  if (missing.length > 0) {
    throw new Error(`Import the foods first; missing: ${missing.join(', ')}`)
  }
}

export async function importRecipes(
  prisma: PrismaClient,
  records: readonly RecipeRecord[],
  foods: ReadonlyMap<string, FoodRecord>,
): Promise<RecipeImportReport> {
  await assertFoodsExist(prisma, records)
  return prisma.$transaction(
    async (transaction) => {
      const report: RecipeImportReport = {
        created: [],
        updated: [],
        unchanged: [],
        conflicts: [],
        blocked: [],
      }
      for (const record of records) {
        const validation = validateRecipe(record, foods)
        const { slug, version } = record
        const recipe = await transaction.recipe.upsert({
          where: { slug },
          create: { slug, kind: record.kind },
          update: {},
        })
        if (recipe.kind !== record.kind) {
          report.conflicts.push({
            slug,
            version,
            status: `KIND_${recipe.kind}`,
          })
          continue
        }
        const existing = await transaction.recipeVersion.findUnique({
          where: { recipeId_version: { recipeId: recipe.id, version } },
        })
        const columns = versionColumns(record, validation)
        if (!existing) {
          const { id } = await transaction.recipeVersion.create({
            data: { recipeId: recipe.id, version, status: 'DRAFT', ...columns },
          })
          await writeChildren(transaction, id, record, validation)
          report.created.push(slug)
        } else if (existing.inputHash === validation.inputHash) {
          report.unchanged.push(slug)
        } else if (existing.status !== 'DRAFT') {
          report.conflicts.push({ slug, version, status: existing.status })
          continue
        } else {
          await transaction.recipeIngredient.deleteMany({
            where: { recipeVersionId: existing.id },
          })
          await transaction.recipeStep.deleteMany({
            where: { recipeVersionId: existing.id },
          })
          await transaction.recipeComponent.deleteMany({
            where: { recipeVersionId: existing.id },
          })
          await transaction.recipeTranslation.deleteMany({
            where: { recipeVersionId: existing.id },
          })
          await transaction.recipeVersion.update({
            where: { id: existing.id },
            data: columns,
          })
          await writeChildren(transaction, existing.id, record, validation)
          report.updated.push(slug)
        }
        if (validation.blockers.length > 0) {
          report.blocked.push({
            slug,
            codes: validation.blockers.map(({ code }) => code),
          })
        }
      }
      return report
    },
    { timeout: IMPORT_TIMEOUT_MILLISECONDS },
  )
}

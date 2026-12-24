import type { CandidateRecipe } from '@kitchensaver/nutrition'

import type {
  CatalogStatus,
  FoodForm,
  FoodSourceKind,
  IngredientRole,
  Prisma,
  RetiredReason,
  StepPhase,
} from '../generated/prisma/client.js'
import { computedSchema } from './catalog-review.js'
import { ESTIMATE_SOURCE_PREFIX, type MEAL_RECIPE_ARGS } from './constants.js'
import type { CatalogImageDto } from '../catalog-images/catalog-images.dto.js'
import { toCatalogImages } from '../catalog-images/image-urls.js'
import { stepImagesOf } from '../catalog-images/step-images.js'
import { toPlanningRecipe } from './planning-recipes.js'
import { toIsoDate } from '../common/dates.js'

export type MealRecipeRow = Prisma.RecipeVersionGetPayload<
  typeof MEAL_RECIPE_ARGS
>

export interface MealIngredient {
  localId: string
  images: CatalogImageDto[]
  foodKey: string
  foodRevision: number
  name: string
  role: IngredientRole
  required: boolean
  form: FoodForm
  foodGroup: string
  grams: number
  displayAmount: number | null
  displayUnit: string | null
  source: {
    kind: FoodSourceKind
    description: string
    retrievedOn: string
    url: string | null
    isEstimate: boolean
  }
  safety: {
    productClass: string
    minInternalTempF: number
    restMinutes: number
    sourceName: string
  } | null
}

export interface MealStep {
  images: CatalogImageDto[]
  n: number
  phase: StepPhase
  attended: boolean
  durationMinutes: number
  text: string
  ingredientIds: string[]
}

export interface PerServingNutrition {
  kcal: number | null
  proteinG: number | null
  fatG: number | null
  carbsG: number | null
}

export interface MealRecipe {
  recipeId: string
  recipeVersionId: string
  slug: string
  version: number
  status: CatalogStatus
  retiredReason: RetiredReason | null
  title: string
  summary: string
  cuisine: string
  difficulty: number
  servings: number
  activeMinutes: number
  unattendedMinutes: number
  totalMinutes: number
  isVegetarian: boolean
  isVegan: boolean
  checked: CandidateRecipe
  images: CatalogImageDto[]
  ingredients: MealIngredient[]
  steps: MealStep[]
  perServing: PerServingNutrition | null
  missingNutritionCount: number | null
  energyDifferenceRatio: number | null
}

export function toMealRecipe(
  row: MealRecipeRow,
  imageBaseUrl: string | undefined,
): MealRecipe {
  const [translation] = row.translations
  const nutrition = computedSchema.safeParse(row.computed)
  const computed = nutrition.success ? nutrition.data.nutrition : null
  return {
    recipeId: row.recipe.id,
    recipeVersionId: row.id,
    slug: row.recipe.slug,
    version: row.version,
    status: row.status,
    retiredReason: row.retiredReason,
    title: translation?.title ?? row.recipe.slug,
    summary: translation?.summary ?? '',
    cuisine: row.cuisine,
    difficulty: row.difficulty,
    servings: row.servings,
    activeMinutes: row.activeMinutes,
    unattendedMinutes: row.unattendedMinutes,
    totalMinutes: row.totalMinutes,
    isVegetarian: row.isVegetarian,
    isVegan: row.isVegan,
    checked: toPlanningRecipe(row, []).recipe,
    images: toCatalogImages(row.images, imageBaseUrl),
    ingredients: row.ingredients.map(
      ({
        localId,
        foodKey,
        foodRevision,
        role,
        required,
        form,
        grams,
        displayAmount,
        displayUnit,
        foodItem,
        safetyRules,
      }) => {
        const [safety] = safetyRules
        return {
          localId,
          images: toCatalogImages(foodItem.images, imageBaseUrl),
          foodKey,
          foodRevision,
          name: foodItem.food.aliases[0]?.term ?? foodKey,
          role,
          required,
          form,
          foodGroup: foodItem.foodGroup,
          grams: grams.toNumber(),
          displayAmount: displayAmount?.toNumber() ?? null,
          displayUnit,
          source: {
            kind: foodItem.sourceKind,
            description: foodItem.sourceDescription,
            retrievedOn: toIsoDate(foodItem.sourceRetrievedAt),
            url: foodItem.sourceUrl,
            isEstimate: foodItem.sourceDescription.startsWith(
              ESTIMATE_SOURCE_PREFIX,
            ),
          },
          safety: safety
            ? {
                productClass: safety.productClass,
                minInternalTempF: safety.minInternalTempF,
                restMinutes: safety.restMinutes,
                sourceName: safety.sourceName,
              }
            : null,
        }
      },
    ),
    steps: row.steps.map(
      ({
        localId,
        n,
        phase,
        attended,
        durationMinutes,
        ingredientIds,
        translations,
      }) => {
        const text = translations[0]?.text ?? ''
        return {
          images: stepImagesOf(
            { slug: row.recipe.slug, version: row.version, localId, text },
            row.images,
            imageBaseUrl,
          ),
          n,
          phase,
          attended,
          durationMinutes,
          text,
          ingredientIds,
        }
      },
    ),
    perServing: computed?.perServing ?? null,
    missingNutritionCount: computed ? computed.missing.length : null,
    energyDifferenceRatio: computed?.energyCheck?.differenceRatio ?? null,
  }
}

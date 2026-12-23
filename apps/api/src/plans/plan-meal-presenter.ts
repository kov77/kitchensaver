import {
  OUTPUT_DECIMALS,
  roundTo,
  sumServings,
  type SharedMealParticipantResult,
} from '@kitchensaver/nutrition'

import type { MealRecipe } from '../catalog/meal-recipe.js'
import { toIsoDate } from '../common/dates.js'
import type {
  MealParticipantPortion,
  PlanMeal,
} from '../generated/prisma/client.js'
import type { RecipeMark } from '../recipe-marks/types.js'
import type {
  MealIngredientDto,
  MealRecipeDetailDto,
  PlanMealDetailDto,
} from './plan-meal-detail.dto.js'
import {
  type MealReview,
  portionMacros,
  roundPerServing,
  roundPortionTotals,
  roundRatio,
  scaleAmount,
  scaleGrams,
  toPersonCheck,
} from './plan-meal-detail.js'
import { mealTotalsSchema } from './plan-meals.js'

export interface PlanMealDetailSource {
  plan: {
    id: string
    status: PlanMealDetailDto['planStatus']
    currentRevision: number
    extraPortions: number
  }
  meal: PlanMeal & { portions: MealParticipantPortion[] }
  recipe: MealRecipe
  recipeMark: RecipeMark | null
  names: ReadonlyMap<string, string>
  checks: ReadonlyMap<string, SharedMealParticipantResult>
  review: MealReview
  checkedAt: Date | null
}

export function isWithheld({ status, retiredReason }: MealRecipe) {
  return status === 'RETIRED' && retiredReason === 'SAFETY_DEFECT'
}

export function toMealRecipeDetail({
  recipeId,
  recipeVersionId,
  slug,
  version,
  status,
  title,
  summary,
  cuisine,
  difficulty,
  servings,
  activeMinutes,
  unattendedMinutes,
  totalMinutes,
  isVegetarian,
  isVegan,
  images,
}: MealRecipe): MealRecipeDetailDto {
  return {
    recipeId,
    recipeVersionId,
    slug,
    version,
    status,
    title,
    summary,
    cuisine,
    difficulty,
    servings,
    activeMinutes,
    unattendedMinutes,
    totalMinutes,
    isVegetarian,
    isVegan,
    images,
  }
}

export function toMealIngredients(
  { ingredients }: MealRecipe,
  scale: number,
): MealIngredientDto[] {
  return ingredients.map(({ grams, displayAmount, ...ingredient }) => ({
    ...ingredient,
    totalGrams: scaleGrams(grams, scale),
    displayAmount: scaleAmount(displayAmount, scale),
  }))
}

export function toPlanMealDetail({
  plan,
  meal,
  recipe,
  recipeMark,
  names,
  checks,
  review,
  checkedAt,
}: PlanMealDetailSource): PlanMealDetailDto {
  const portions = meal.portions.map(
    ({ personId, factor, nutritionTotals, engineVersion }) => ({
      personId,
      factor: factor.toNumber(),
      engineVersion,
      ...mealTotalsSchema.parse(nutritionTotals),
    }),
  )
  const servingsNeeded = sumServings(
    portions.map(({ factor }) => factor),
    plan.extraPortions,
  )
  const scale = servingsNeeded / recipe.servings
  const withheld = isWithheld(recipe)
  const [firstPortion] = portions
  return {
    id: meal.id,
    planId: plan.id,
    planStatus: plan.status,
    planRevision: plan.currentRevision,
    mealDate: toIsoDate(meal.mealDate),
    mealType: meal.mealType,
    status: meal.status,
    recipe: toMealRecipeDetail(recipe),
    recipeMark,
    servingsNeeded,
    extraPortions: plan.extraPortions,
    scale: roundTo(scale, OUTPUT_DECIMALS.amount),
    portions: portions.map(({ personId, factor, bound, ...totals }) => ({
      personId,
      name: names.get(personId) ?? '',
      factor,
      ...roundPortionTotals(totals),
      bound,
      ...portionMacros(recipe.perServing, factor),
      check: toPersonCheck(checks.get(personId)),
    })),
    ingredients: toMealIngredients(recipe, scale),
    instructionsWithheld: withheld,
    steps: withheld ? [] : recipe.steps,
    nutrition: {
      perServing: roundPerServing(recipe.perServing),
      provenance: {
        method: recipe.perServing ? 'RECIPE_COMPUTED' : 'UNAVAILABLE',
        missingValueCount: recipe.missingNutritionCount,
        energyDifferenceRatio: roundRatio(recipe.energyDifferenceRatio),
        estimatedIngredientIds: recipe.ingredients
          .filter(({ source }) => source.isEstimate)
          .map(({ localId }) => localId),
        portionEngineVersion: firstPortion?.engineVersion ?? null,
      },
    },
    review: {
      ...review,
      checkedAt: checkedAt?.toISOString() ?? null,
    },
  }
}

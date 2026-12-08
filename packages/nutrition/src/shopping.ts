import {
  FOOD_LIMITS,
  FOOD_STATES,
  OUTPUT_DECIMALS,
  SHOPPING_LIMITS,
} from './constants.js'
import { compareText } from './compare-text.js'
import { NutritionInputError } from './errors.js'
import { roundTo } from './rounding.js'
import type { ShoppingIngredient, ShoppingItem, ShoppingMeal } from './types.js'

interface Contribution extends ShoppingIngredient {
  mealId: string
}

function isNonBlank(value: string) {
  return typeof value === 'string' && value.trim().length > 0
}

function isBoolean(value: unknown) {
  return typeof value === 'boolean'
}

function assertGrams(grams: number) {
  if (!Number.isFinite(grams)) {
    throw new NutritionInputError('GRAMS_NOT_FINITE')
  }
  if (grams < 0 || grams > FOOD_LIMITS.maxIngredientGrams) {
    throw new NutritionInputError('GRAMS_OUT_OF_RANGE')
  }
}

function assertIngredient(
  {
    localId,
    foodKey,
    foodRevision,
    name,
    form,
    grams,
    required,
  }: ShoppingIngredient,
  seenLocalIds: Set<string>,
) {
  const isInvalid =
    !isNonBlank(localId) ||
    seenLocalIds.has(localId) ||
    !isNonBlank(foodKey) ||
    !Number.isInteger(foodRevision) ||
    foodRevision < 1 ||
    !isNonBlank(name) ||
    !isBoolean(required) ||
    !FOOD_STATES.some((known) => known === form)
  if (isInvalid) throw new NutritionInputError('SHOPPING_INPUT_INVALID')
  seenLocalIds.add(localId)
  assertGrams(grams)
}

function assertMeal(
  { mealId, servingsNeeded, recipeServings, ingredients }: ShoppingMeal,
  seenMealIds: Set<string>,
) {
  const isInvalid =
    !isNonBlank(mealId) ||
    seenMealIds.has(mealId) ||
    !Number.isFinite(servingsNeeded) ||
    servingsNeeded <= 0 ||
    servingsNeeded > SHOPPING_LIMITS.maxServingsNeeded ||
    !Number.isInteger(recipeServings) ||
    recipeServings < 1 ||
    ingredients.length === 0
  if (isInvalid) throw new NutritionInputError('SHOPPING_INPUT_INVALID')
  seenMealIds.add(mealId)
  const seenLocalIds = new Set<string>()
  ingredients.forEach((ingredient) =>
    assertIngredient(ingredient, seenLocalIds),
  )
}

function toContributions({
  mealId,
  servingsNeeded,
  recipeServings,
  ingredients,
}: ShoppingMeal): Contribution[] {
  return ingredients.map(
    ({ localId, foodKey, foodRevision, name, form, grams, required }) => ({
      mealId,
      localId,
      foodKey,
      foodRevision,
      name,
      form,
      grams: (grams * servingsNeeded) / recipeServings,
      required,
    }),
  )
}

function byMealThenIngredient(first: Contribution, second: Contribution) {
  return (
    compareText(first.mealId, second.mealId) ||
    compareText(first.localId, second.localId)
  )
}

function sumGrams(contributions: readonly Contribution[]) {
  return contributions.reduce((total, { grams }) => total + grams, 0)
}

function isPreferredName(candidate: Contribution, current: Contribution) {
  return (
    candidate.foodRevision > current.foodRevision ||
    (candidate.foodRevision === current.foodRevision &&
      compareText(candidate.name, current.name) < 0)
  )
}

function vanishesWhenRounded(sum: number, rounded: number) {
  return sum > 0 && rounded === 0
}

function toItem(contributions: readonly Contribution[]): ShoppingItem {
  const [first] = contributions
  if (!first) throw new NutritionInputError('SHOPPING_INPUT_INVALID')
  const { name } = contributions.reduce((current, candidate) =>
    isPreferredName(candidate, current) ? candidate : current,
  )
  const requiredSum = sumGrams(contributions.filter(({ required }) => required))
  const optionalSum = sumGrams(
    contributions.filter(({ required }) => !required),
  )
  const requiredG = roundTo(requiredSum, OUTPUT_DECIMALS.grams)
  const optionalG = roundTo(optionalSum, OUTPUT_DECIMALS.grams)
  return {
    foodKey: first.foodKey,
    form: first.form,
    name,
    requiredG,
    optionalG,
    unmeasured:
      contributions.some(({ grams }) => grams === 0) ||
      vanishesWhenRounded(requiredSum, requiredG) ||
      vanishesWhenRounded(optionalSum, optionalG),
    mealIds: [...new Set(contributions.map(({ mealId }) => mealId))],
  }
}

function byNameThenKeyThenForm(first: ShoppingItem, second: ShoppingItem) {
  return (
    compareText(first.name, second.name) ||
    compareText(first.foodKey, second.foodKey) ||
    compareText(first.form, second.form)
  )
}

function groupByFood(contributions: readonly Contribution[]) {
  const groups = new Map<string, Contribution[]>()
  contributions.forEach((contribution) => {
    const key = JSON.stringify([contribution.foodKey, contribution.form])
    const group = groups.get(key)
    if (group) group.push(contribution)
    else groups.set(key, [contribution])
  })
  return [...groups.values()]
}

export function buildShoppingList(meals: readonly ShoppingMeal[]) {
  const seenMealIds = new Set<string>()
  meals.forEach((meal) => assertMeal(meal, seenMealIds))

  return groupByFood(meals.flatMap(toContributions).sort(byMealThenIngredient))
    .map(toItem)
    .sort(byNameThenKeyThenForm)
}

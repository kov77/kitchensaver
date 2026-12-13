import { ALLERGEN_CODES, ALLERGY_STATUSES } from '../constants.js'
import type {
  AllergenCode,
  CandidateParticipant,
  CandidateRecipe,
  CheckedIngredient,
  MealType,
} from '../types.js'
import { narrow } from './narrow.js'

interface KnownIngredientOptions {
  allergens?: readonly AllergenCode[]
  names?: readonly string[]
  mayContain?: readonly AllergenCode[]
}

export function knownIngredient(
  id: string,
  {
    allergens = [],
    names = [id],
    mayContain = [],
  }: KnownIngredientOptions = {},
): CheckedIngredient {
  return {
    id,
    names,
    allergenMetadata: {
      status: 'KNOWN',
      evidence: 'INHERENT',
      allergens,
      mayContain,
      otherAllergenLabels: [],
    },
  }
}

function known(
  id: string,
  allergens: readonly AllergenCode[] = [],
  names: readonly string[] = [id],
) {
  return knownIngredient(id, { allergens, names })
}

export const INGREDIENT_LIBRARY: Record<string, CheckedIngredient> = {
  chicken: known('chicken', [], ['chicken', 'chicken breast']),
  rice: known('rice'),
  broccoli: known('broccoli'),
  salmon: known('salmon', ['FISH']),
  quinoa: known('quinoa'),
  spinach: known('spinach'),
  tofu: known('tofu', ['SOY']),
  beef: known('beef'),
  beans: known('beans'),
  tomato: known('tomato'),
  pasta: known('pasta', ['WHEAT']),
  pesto: {
    id: 'pesto',
    names: ['pesto'],
    allergenMetadata: {
      status: 'UNKNOWN',
      reason: 'BRAND_DEPENDENT',
      possibleAllergens: [
        { code: 'MILK', basis: 'TYPICAL_FORMULATION' },
        { code: 'TREE_NUT', basis: 'TYPICAL_FORMULATION' },
      ],
    },
  },
  chickpeas: known('chickpeas'),
  coconut: known('coconut'),
  tortilla: known('tortilla', ['WHEAT']),
  lettuce: known('lettuce'),
}

export interface RecipeJson {
  id: string
  mealType: string
  varietyKey: string
  totalMinutes: number
  servings: number
  servingsMin: number
  servingsMax: number
  kcalPerServing: number | null
  ingredients: string[]
}

export function recipeWith(
  id: string,
  ingredients: readonly CheckedIngredient[],
  changes: Partial<CandidateRecipe> = {},
): CandidateRecipe {
  return {
    id,
    version: 1,
    mealType: 'DINNER',
    varietyKey: id,
    familyKey: id,
    foodKeys: ingredients.map(({ id: ingredientId }) => ingredientId),
    totalMinutes: 30,
    servings: 2,
    servingsMin: 1,
    servingsMax: 6,
    kcalPerServing: 500,
    ingredients,
    ...changes,
  }
}

export interface ParticipantJson {
  personId: string
  dailyKcal: number | null
  allergyStatus: string
  allergies: string[]
  exclusions: string[]
  preferences: { name: string; rating: number }[]
}

export function ingredientOf(id: string) {
  const ingredient = INGREDIENT_LIBRARY[id]
  if (ingredient) return ingredient
  throw new Error(`Unknown ingredient in the golden file: ${id}`)
}

export function toRecipe(
  { ingredients, mealType, ...rest }: RecipeJson,
  mealTypes: readonly MealType[],
): CandidateRecipe {
  return {
    ...rest,
    version: 1,
    familyKey: rest.varietyKey,
    foodKeys: ingredients,
    mealType: narrow(mealTypes, mealType),
    ingredients: ingredients.map(ingredientOf),
  }
}

export function toParticipant({
  allergies,
  allergyStatus,
  ...rest
}: ParticipantJson): CandidateParticipant {
  return {
    ...rest,
    restrictions: {
      allergyStatus: narrow(ALLERGY_STATUSES, allergyStatus),
      allergies: allergies.map((code) => ({
        allergenCode: narrow(ALLERGEN_CODES, code),
        label: '',
      })),
      exclusions: rest.exclusions,
    },
  }
}

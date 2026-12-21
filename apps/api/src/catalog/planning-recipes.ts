import {
  ALLERGEN_CODES,
  POSSIBLE_ALLERGEN_BASES,
  type AllergenMetadata,
  type CandidateRecipe,
  type CheckedIngredient,
} from '@kitchensaver/nutrition'
import * as zod from 'zod'

import type {
  AllergenCode,
  AllergenEvidence,
  AllergenKnowledge,
  MealType,
  Prisma,
  UnknownAllergenReason,
} from '../generated/prisma/client.js'
import type { CatalogImageDto } from '../catalog-images/catalog-images.dto.js'
import { computedSchema } from './catalog-review.js'

export interface RecipeSummary {
  recipeId: string
  recipeVersionId: string
  slug: string
  version: number
  title: string
  cuisine: string
  totalMinutes: number
  kcalPerServing: number | null
  images: CatalogImageDto[]
}

export interface PlanningRecipe {
  recipe: CandidateRecipe
  recipeId: string
  slug: string
  title: string
  cuisine: string
  images: CatalogImageDto[]
}

const classificationSchema = zod.object({
  technique: zod.string().min(1),
  structure: zod.string().min(1),
})

const familySchema = zod.object({ culinaryFamily: zod.string().min(1) })

const possibleAllergensSchema = zod.array(
  zod.object({
    code: zod.enum(ALLERGEN_CODES),
    basis: zod.enum(POSSIBLE_ALLERGEN_BASES),
  }),
)

export interface PlanningIngredientInput {
  localId: string
  foodRevision: number
  foodItem: {
    foodKey: string
    allergenKnowledge: AllergenKnowledge
    allergenEvidence: AllergenEvidence | null
    unknownReason: UnknownAllergenReason | null
    allergens: AllergenCode[]
    mayContain: AllergenCode[]
    otherAllergenLabels: string[]
    possibleAllergens: Prisma.JsonValue
    food: { aliases: { term: string }[] }
  }
}

export interface PlanningRecipeInput {
  id: string
  version: number
  mealType: MealType
  cuisine: string
  totalMinutes: number
  servings: number
  servingsMin: number
  servingsMax: number
  classification: Prisma.JsonValue | null
  computed: Prisma.JsonValue | null
  recipe: { id: string; slug: string }
  translations: { title: string }[]
  ingredients: PlanningIngredientInput[]
}

type IngredientRow = PlanningIngredientInput

const UNREADABLE_METADATA: AllergenMetadata = {
  status: 'UNKNOWN',
  reason: 'DATA_GAP',
  possibleAllergens: [],
}

function allergenMetadataOf({ foodItem }: IngredientRow): AllergenMetadata {
  const {
    allergenKnowledge,
    allergenEvidence,
    unknownReason,
    allergens,
    mayContain,
    otherAllergenLabels,
    possibleAllergens,
  } = foodItem
  if (allergenKnowledge === 'KNOWN') {
    if (allergenEvidence === null) return UNREADABLE_METADATA
    return {
      status: 'KNOWN',
      evidence: allergenEvidence,
      allergens,
      mayContain,
      otherAllergenLabels,
    }
  }
  const possible = possibleAllergensSchema.safeParse(possibleAllergens)
  if (unknownReason === null || !possible.success) return UNREADABLE_METADATA
  return {
    status: 'UNKNOWN',
    reason: unknownReason,
    possibleAllergens: possible.data,
  }
}

function toCheckedIngredient(row: IngredientRow): CheckedIngredient {
  return {
    id: row.localId,
    names: row.foodItem.food.aliases.map(({ term }) => term),
    foodKey: row.foodItem.foodKey,
    foodRevision: row.foodRevision,
    allergenMetadata: allergenMetadataOf(row),
  }
}

function varietyKeyOf(classification: unknown, slug: string) {
  const parsed = classificationSchema.safeParse(classification)
  return parsed.success
    ? `${parsed.data.technique}:${parsed.data.structure}`
    : slug
}

function familyKeyOf(classification: unknown, slug: string) {
  const parsed = familySchema.safeParse(classification)
  return parsed.success ? parsed.data.culinaryFamily : slug
}

export function kcalPerServingOf(computed: unknown) {
  const parsed = computedSchema.safeParse(computed)
  return parsed.success
    ? (parsed.data.nutrition?.perServing.kcal ?? null)
    : null
}

export function toPlanningRecipe(
  row: PlanningRecipeInput,
  images: CatalogImageDto[] = [],
): PlanningRecipe {
  const { id: recipeId, slug } = row.recipe
  return {
    recipeId,
    slug,
    images,
    title: row.translations[0]?.title ?? slug,
    cuisine: row.cuisine,
    recipe: {
      id: row.id,
      version: row.version,
      mealType: row.mealType,
      varietyKey: varietyKeyOf(row.classification, slug),
      familyKey: familyKeyOf(row.classification, slug),
      foodKeys: [
        ...new Set(row.ingredients.map(({ foodItem }) => foodItem.foodKey)),
      ],
      totalMinutes: row.totalMinutes,
      servings: row.servings,
      servingsMin: row.servingsMin,
      servingsMax: row.servingsMax,
      kcalPerServing: kcalPerServingOf(row.computed),
      ingredients: row.ingredients.map(toCheckedIngredient),
    },
  }
}

export function toRecipeSummary({
  recipeId,
  recipe,
  slug,
  title,
  cuisine,
  images,
}: PlanningRecipe): RecipeSummary {
  return {
    recipeId,
    recipeVersionId: recipe.id,
    slug,
    version: recipe.version,
    title,
    cuisine,
    totalMinutes: recipe.totalMinutes,
    kcalPerServing: recipe.kcalPerServing,
    images,
  }
}

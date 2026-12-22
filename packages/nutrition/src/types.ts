import type {
  ALLERGEN_CODES,
  ALLERGEN_EVIDENCES,
  ALLERGY_STATUSES,
  AMOUNT_UNITS,
  CANDIDATE_EXCLUSION_REASONS,
  CANDIDATE_WARNING_CODES,
  CHECK_REASON_CODES,
  CHECK_VERDICTS,
  FOOD_STATES,
  MEAL_TYPES,
  MENU_EMPHASES,
  MENU_UNFILLED_REASONS,
  NUTRIENT_KEYS,
  NUTRITION_INPUT_ERROR_CODES,
  POSSIBLE_ALLERGEN_BASES,
  UNKNOWN_ALLERGEN_REASONS,
} from './constants.js'

export type FoodState = (typeof FOOD_STATES)[number]

export type AmountUnit = (typeof AMOUNT_UNITS)[number]

export type NutritionInputErrorCode =
  (typeof NUTRITION_INPUT_ERROR_CODES)[number]

export interface NutritionTotals {
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
}

export type NutrientKey = (typeof NUTRIENT_KEYS)[number]

export type NullableNutrition = Record<NutrientKey, number | null>

export interface FoodItem {
  id: string
  state: FoodState
  per100g: NullableNutrition
  source: { name: string; version: string }
}

export interface IngredientPortion {
  food: FoodItem
  grams: number
  gramsState: FoodState
  yieldFactor?: number
}

export type AllergenCode = (typeof ALLERGEN_CODES)[number]

export type AllergyStatus = (typeof ALLERGY_STATUSES)[number]

export type CheckVerdict = (typeof CHECK_VERDICTS)[number]

export type CheckReasonCode = (typeof CHECK_REASON_CODES)[number]

export type AllergenEvidence = (typeof ALLERGEN_EVIDENCES)[number]

export type UnknownAllergenReason = (typeof UNKNOWN_ALLERGEN_REASONS)[number]

export type PossibleAllergenBasis = (typeof POSSIBLE_ALLERGEN_BASES)[number]

export interface PossibleAllergen {
  code: AllergenCode
  basis: PossibleAllergenBasis
}

export type AllergenMetadata =
  | {
      status: 'KNOWN'
      evidence: AllergenEvidence
      allergens: readonly AllergenCode[]
      mayContain: readonly AllergenCode[]
      otherAllergenLabels: readonly string[]
    }
  | {
      status: 'UNKNOWN'
      reason: UnknownAllergenReason
      possibleAllergens: readonly PossibleAllergen[]
    }

export interface CheckedIngredient {
  id: string
  names: readonly string[]
  allergenMetadata: AllergenMetadata
  foodKey?: string
  foodRevision?: number
  labelText?: string
}

export interface ProductConfirmation {
  foodKey: string
  foodRevision: number
  allergens: readonly AllergenCode[]
  mayContain: readonly AllergenCode[]
  ingredientsText: string
  confirmedAt: Date
}

export interface PersonRestrictions {
  allergyStatus: AllergyStatus | null
  allergies: readonly { allergenCode: AllergenCode; label: string }[]
  exclusions: readonly string[]
}

export interface CheckReason {
  code: CheckReasonCode
  ingredientId?: string
  allergenCode?: AllergenCode
  basis?: PossibleAllergenBasis
  otherPersonId?: string
}

export interface AllergenBadge {
  allergens: AllergenCode[]
  mayContainAllergens: AllergenCode[]
  possibleAllergens: AllergenCode[]
  unverifiedIngredientIds: string[]
}

export interface PersonCheckResult {
  verdict: CheckVerdict
  reasons: CheckReason[]
  badge: AllergenBadge
}

export interface SharedMealParticipant {
  personId: string
  restrictions: PersonRestrictions
  addOns: readonly CheckedIngredient[]
}

export interface SharedMealParticipantResult {
  personId: string
  result: PersonCheckResult
}

export type MealType = (typeof MEAL_TYPES)[number]

export type MealShares = Record<MealType, number>

export interface PortionRequest {
  dailyKcal: number | null
  mealType: MealType
  recipeKcalPerServing: number | null
  mealShares?: MealShares
}

export type PortionBound = 'MIN' | 'MAX'

export type PortionUnavailableReason = 'GOAL_MISSING' | 'RECIPE_KCAL_UNKNOWN'

export type PortionResult =
  | {
      status: 'ESTIMATED'
      factor: number
      kcal: number
      targetKcal: number
      deviationRatio: number
      bound: PortionBound | null
    }
  | { status: 'UNAVAILABLE'; reason: PortionUnavailableReason }

export type CandidateExclusionReason =
  (typeof CANDIDATE_EXCLUSION_REASONS)[number]

export type CandidateWarningCode = (typeof CANDIDATE_WARNING_CODES)[number]

export interface CandidateRecipe {
  id: string
  version: number
  mealType: MealType
  varietyKey: string
  familyKey: string
  foodKeys: readonly string[]
  totalMinutes: number
  servings: number
  servingsMin: number
  servingsMax: number
  kcalPerServing: number | null
  ingredients: readonly CheckedIngredient[]
}

export interface FoodPreference {
  name: string
  rating: number
}

export interface CandidateParticipant {
  personId: string
  dailyKcal: number | null
  restrictions: PersonRestrictions
  preferences: readonly FoodPreference[]
}

export interface CandidateRequest {
  mealType: MealType
  participants: readonly CandidateParticipant[]
  extraPortions: number
  recipes: readonly CandidateRecipe[]
  dislikedRecipeIds?: readonly string[]
  maxMinutes?: number | null
  mealShares?: MealShares
  limit?: number
}

export interface CandidatePortion {
  personId: string
  factor: number
  kcal: number
  targetKcal: number
  deviationRatio: number
  bound: PortionBound | null
  check: PersonCheckResult
}

export interface CandidateWarning {
  code: CandidateWarningCode
  personId?: string
}

export interface MenuCandidate {
  recipeId: string
  recipeVersion: number
  servingsNeeded: number
  extraPortions: number
  portions: CandidatePortion[]
  preferenceScore: number
  maxDeviationRatio: number
  score: number
  warnings: CandidateWarning[]
}

export type MenuEmphasis = (typeof MENU_EMPHASES)[number]

export type MenuUnfilledReason = (typeof MENU_UNFILLED_REASONS)[number]

export interface MenuSlot {
  date: string
  mealType: MealType
}

export interface LockedMeal extends MenuSlot {
  recipeId: string
}

export interface ExcludedMeal extends MenuSlot {
  recipeId: string
}

export interface MenuPlanRequest {
  slots: readonly MenuSlot[]
  participants: readonly CandidateParticipant[]
  extraPortions: number
  recipes: readonly CandidateRecipe[]
  dislikedRecipeIds?: readonly string[]
  maxMinutes?: number | null
  mealShares?: MealShares
  lockedMeals?: readonly LockedMeal[]
  excludedMeals?: readonly ExcludedMeal[]
  variants?: number
}

export type MenuSlotResult =
  | (MenuSlot & {
      status: 'FILLED'
      candidate: MenuCandidate
      locked: boolean
    })
  | (MenuSlot & { status: 'UNFILLED'; reason: MenuUnfilledReason })

export interface MenuPlanWarning {
  code: 'REPEATED_RECIPE'
  recipeId: string
  slots: MenuSlot[]
}

export interface MenuPlanVariant {
  emphasis: MenuEmphasis
  slots: MenuSlotResult[]
  warnings: MenuPlanWarning[]
}

export interface MenuPoolSummary {
  mealType: MealType
  consideredCount: number
  eligibleCount: number
  excluded: CandidateExclusion[]
}

export interface MenuPlanResult {
  variants: MenuPlanVariant[]
  pools: MenuPoolSummary[]
}

export interface MealPoolEntry {
  candidate: MenuCandidate
  recipe: CandidateRecipe
}

export interface MealPool {
  entries: MealPoolEntry[]
  excluded: CandidateExclusion[]
  consideredCount: number
}

export interface CandidateExclusion {
  recipeId: string
  reason: CandidateExclusionReason
  personId?: string
}

export interface CandidateResult {
  candidates: MenuCandidate[]
  excluded: CandidateExclusion[]
  consideredCount: number
}

export interface ShoppingIngredient {
  localId: string
  foodKey: string
  foodRevision: number
  name: string
  form: FoodState
  grams: number
  required: boolean
}

export interface ShoppingMeal {
  mealId: string
  servingsNeeded: number
  recipeServings: number
  ingredients: readonly ShoppingIngredient[]
}

export interface ShoppingAmount {
  requiredG: number
  optionalG: number
  unmeasured: boolean
}

export interface ShoppingContribution extends ShoppingAmount {
  mealId: string
}

export interface ShoppingItem extends ShoppingAmount {
  foodKey: string
  form: FoodState
  name: string
  mealIds: string[]
  contributions: ShoppingContribution[]
}

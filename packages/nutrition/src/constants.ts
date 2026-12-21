export const GOAL_PACES = ['MILD', 'MODERATE'] as const

export const DAILY_KCAL_ISSUES = [
  'BELOW_BLOCKED_MINIMUM',
  'BELOW_ADVISED_MINIMUM',
  'ABOVE_ADVISED_MAXIMUM',
  'DEFICIT_ABOVE_ADVISED_RANGE',
  'SURPLUS_ABOVE_ADVISED_RANGE',
] as const

export const DAILY_KCAL_LIMITS = {
  blockedMinimum: 800,
  advisedMinimum: 1200,
  advisedMaximum: 3200,
  advisedMaximumDeficit: 1000,
  advisedMaximumSurplus: 500,
} as const

export const FOOD_STATES = [
  'RAW',
  'COOKED',
  'DRIED',
  'CANNED_DRAINED',
  'CANNED_WITH_LIQUID',
  'FROZEN',
  'READY',
] as const

export const NUTRIENT_KEYS = ['kcal', 'proteinG', 'fatG', 'carbsG'] as const

export const AMOUNT_UNITS = ['G', 'ML'] as const

export const FOOD_LIMITS = {
  maxIngredientGrams: 5000,
  minYieldFactor: 0.05,
  maxYieldFactor: 10,
  maxKcalPer100g: 900,
  maxMacroGramsPer100g: 100,
  macroGramsTolerance: 1,
} as const

export const NUTRITION_INPUT_ERROR_CODES = [
  'GRAMS_NOT_FINITE',
  'GRAMS_OUT_OF_RANGE',
  'FOOD_VALUES_INVALID',
  'FOOD_STATE_MISMATCH',
  'YIELD_FACTOR_INVALID',
  'YIELD_ON_NON_RAW_GRAMS',
  'DENSITY_REQUIRED',
  'DENSITY_INVALID',
  'RECIPE_EMPTY',
  'PARTICIPANTS_EMPTY',
  'PARTICIPANTS_DUPLICATE',
  'MEAL_SHARES_INVALID',
  'PORTION_INPUT_INVALID',
  'CANDIDATE_REQUEST_INVALID',
  'ROUNDING_INPUT_INVALID',
  'SHOPPING_INPUT_INVALID',
  'MENU_REQUEST_INVALID',
] as const

export const ROUNDING_TOLERANCE = 1e-9

export const OUTPUT_DECIMALS = {
  kcal: 0,
  targetGrams: 0,
  grams: 1,
  amount: 3,
  ratio: 3,
} as const

export const MEAL_TYPES = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const

export const DEFAULT_MEAL_SHARES = {
  BREAKFAST: 0.25,
  LUNCH: 0.35,
  DINNER: 0.3,
  SNACK: 0.1,
} as const

export const MEAL_SHARE_SUM_TOLERANCE = 0.001

export const PORTION_LIMITS = {
  minFactor: 0.5,
  maxFactor: 2,
  step: 0.25,
} as const

export const ALLERGEN_CODES = [
  'MILK',
  'EGG',
  'FISH',
  'CRUSTACEAN_SHELLFISH',
  'MOLLUSC',
  'TREE_NUT',
  'PEANUT',
  'WHEAT',
  'SOY',
  'SESAME',
  'MUSTARD',
  'SULPHITES',
  'OTHER',
] as const

export const ALLERGY_STATUSES = ['HAS_ALLERGIES', 'NONE', 'UNKNOWN'] as const

export const CHECK_VERDICTS = [
  'BLOCKED',
  'NEEDS_VERIFICATION',
  'NO_KNOWN_CONFLICT',
] as const

export const CHECK_REASON_CODES = [
  'ALLERGEN_PRESENT',
  'ALLERGEN_MAY_CONTAIN',
  'ALLERGEN_POSSIBLE',
  'EXCLUDED_INGREDIENT',
  'INGREDIENT_COMPOSITION_UNVERIFIED',
  'ALLERGY_STATUS_MISSING',
  'ALLERGY_STATUS_UNKNOWN',
  'ALLERGY_DATA_INCONSISTENT',
  'RESTRICTION_LABEL_EMPTY',
  'ADD_ON_CONFLICTS_WITH_PARTICIPANT',
] as const

export const ALLERGEN_EVIDENCES = ['INHERENT', 'FORMULATION', 'LABEL'] as const

export const PRODUCT_CONFIRMATION_VALID_DAYS = 365

export const MILLISECONDS_PER_DAY = 86_400_000

export const UNKNOWN_ALLERGEN_REASONS = ['BRAND_DEPENDENT', 'DATA_GAP'] as const

export const POSSIBLE_ALLERGEN_BASES = [
  'TYPICAL_FORMULATION',
  'INGREDIENT_NAME',
  'SIMILAR_PRODUCT',
] as const

export const CANDIDATE_LIMITS = {
  maxCandidates: 3,
  maxExtraPortions: 20,
  maxDailyKcal: 20_000,
  maxKcalPerServing: 10_000,
} as const

export const CANDIDATE_RATING_POINTS: ReadonlyMap<number, number> = new Map([
  [1, -2],
  [2, -1],
  [3, 0],
  [4, 1],
  [5, 2],
])

export const CANDIDATE_SCORING = {
  deviationPointsPerRatio: 10,
  minutesPerPoint: 60,
  notForMePenalty: 4,
  rankPrecision: 1e9,
} as const

export const CANDIDATE_EXCLUSION_REASONS = [
  'RECIPE_INVALID',
  'TOO_SLOW',
  'BLOCKED_BY_RESTRICTION',
  'NEEDS_VERIFICATION',
  'PORTION_UNAVAILABLE',
  'SERVINGS_OUT_OF_RANGE',
  'FINAL_CHECK_FAILED',
] as const

export const CANDIDATE_WARNING_CODES = [
  'PORTION_BOUNDED',
  'NO_RESTRICTIONS_CHECKED',
  'EXTRA_PORTIONS_NOT_CHECKED',
] as const

export const MENU_LIMITS = {
  maxSlots: 28,
  maxVariants: 3,
  maxPoolPerMealType: 30,
  maxSimilarity: 0.8,
} as const

export const MENU_EMPHASES = ['BALANCED', 'VARIETY', 'REUSE'] as const

export const MENU_SCORING: Readonly<
  Record<
    (typeof MENU_EMPHASES)[number],
    {
      repeatPenalty: number
      varietyPenalty: number
      familyPenalty: number
      reuseBonus: number
      offeredPenalty: number
    }
  >
> = {
  BALANCED: {
    repeatPenalty: 6,
    varietyPenalty: 1.5,
    familyPenalty: 0.75,
    reuseBonus: 1,
    offeredPenalty: 0,
  },
  VARIETY: {
    repeatPenalty: 6,
    varietyPenalty: 3,
    familyPenalty: 1.5,
    reuseBonus: 0,
    offeredPenalty: 3,
  },
  REUSE: {
    repeatPenalty: 6,
    varietyPenalty: 0.75,
    familyPenalty: 0.25,
    reuseBonus: 3,
    offeredPenalty: 3,
  },
}

export const MENU_UNFILLED_REASONS = [
  'NO_ELIGIBLE_RECIPE',
  'LOCKED_RECIPE_NOT_ELIGIBLE',
  'NO_NEW_RECIPE',
] as const

export const SHOPPING_LIMITS = {
  maxServingsNeeded: 100,
} as const

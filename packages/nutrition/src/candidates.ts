import { isEligibleForAutoPlan, isVerifiedComposition } from './allergens.js'
import {
  meanOf,
  preferencePoints,
  rankKey,
  scoreCandidate,
} from './candidate-score.js'
import {
  CANDIDATE_LIMITS,
  CANDIDATE_RATING_POINTS,
  MEAL_TYPES,
} from './constants.js'
import { compareText } from './compare-text.js'
import { NutritionInputError } from './errors.js'
import { normalizeName } from './normalize-name.js'
import { planPersonPortion, validateMealShares } from './portions.js'
import { sumServings } from './servings.js'
import { checkSharedMeal } from './shared-meal.js'
import type {
  CandidateExclusion,
  CandidateExclusionReason,
  CandidateParticipant,
  CandidatePortion,
  CandidateRecipe,
  CandidateRequest,
  CandidateResult,
  CandidateWarning,
  MealPool,
  MealPoolEntry,
  MenuCandidate,
  SharedMealParticipantResult,
} from './types.js'

type Evaluation =
  | { candidate: MenuCandidate; exclusion?: undefined }
  | { exclusion: CandidateExclusion; candidate?: undefined }

function isNonNegativeFinite(value: number) {
  return Number.isFinite(value) && value >= 0
}

function hasDuplicateName(preferences: CandidateParticipant['preferences']) {
  const names = preferences.map(({ name }) => normalizeName(name))
  return new Set(names).size !== names.length
}

function isPlausibleDailyKcal(dailyKcal: number) {
  return (
    dailyKcal === 0 ||
    (Number.isFinite(dailyKcal) &&
      dailyKcal >= 1 &&
      dailyKcal <= CANDIDATE_LIMITS.maxDailyKcal)
  )
}

function validateRequest({
  mealType,
  participants,
  extraPortions,
  recipes,
  mealShares,
  maxMinutes = null,
  limit = CANDIDATE_LIMITS.maxCandidates,
}: CandidateRequest) {
  const isInvalid =
    !MEAL_TYPES.some((known) => known === mealType) ||
    !Number.isInteger(extraPortions) ||
    extraPortions < 0 ||
    extraPortions > CANDIDATE_LIMITS.maxExtraPortions ||
    (maxMinutes !== null && !isNonNegativeFinite(maxMinutes)) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > CANDIDATE_LIMITS.maxCandidates ||
    new Set(recipes.map(({ id }) => id)).size !== recipes.length ||
    participants.some(
      ({ dailyKcal, preferences }) =>
        (dailyKcal !== null && !isPlausibleDailyKcal(dailyKcal)) ||
        preferences.some(
          ({ rating }) => !CANDIDATE_RATING_POINTS.has(rating),
        ) ||
        hasDuplicateName(preferences),
    )
  if (isInvalid) throw new NutritionInputError('CANDIDATE_REQUEST_INVALID')
  if (mealShares) validateMealShares(mealShares)
  if (participants.length + extraPortions === 0) {
    throw new NutritionInputError('PARTICIPANTS_EMPTY')
  }
  const personIds = new Set(participants.map(({ personId }) => personId))
  if (personIds.size !== participants.length) {
    throw new NutritionInputError('PARTICIPANTS_DUPLICATE')
  }
}

function hasUsableName({ names }: CandidateRecipe['ingredients'][number]) {
  return names.some((name) => normalizeName(name) !== '')
}

function isRecipeValid({
  totalMinutes,
  servings,
  servingsMin,
  servingsMax,
  kcalPerServing,
  ingredients,
}: CandidateRecipe) {
  return (
    isNonNegativeFinite(totalMinutes) &&
    [servings, servingsMin, servingsMax].every(
      (value) => Number.isInteger(value) && value > 0,
    ) &&
    servingsMin <= servings &&
    servings <= servingsMax &&
    (kcalPerServing === null ||
      (isNonNegativeFinite(kcalPerServing) &&
        kcalPerServing <= CANDIDATE_LIMITS.maxKcalPerServing)) &&
    ingredients.length > 0 &&
    ingredients.every(hasUsableName)
  )
}

function exclude(
  recipe: CandidateRecipe,
  reason: CandidateExclusionReason,
  personId?: string,
): Evaluation {
  return {
    exclusion: {
      recipeId: recipe.id,
      reason,
      ...(personId === undefined ? {} : { personId }),
    },
  }
}

function toSharedParticipants(participants: readonly CandidateParticipant[]) {
  return participants.map(({ personId, restrictions }) => ({
    personId,
    restrictions,
    addOns: [],
  }))
}

function hasUnverifiedComposition({ ingredients }: CandidateRecipe) {
  return ingredients.some(
    ({ allergenMetadata }) => !isVerifiedComposition(allergenMetadata),
  )
}

function findSafetyExclusion(
  recipe: CandidateRecipe,
  checks: readonly SharedMealParticipantResult[],
  participants: readonly CandidateParticipant[],
): Evaluation | null {
  if (participants.length === 0) {
    return hasUnverifiedComposition(recipe)
      ? exclude(recipe, 'NEEDS_VERIFICATION')
      : null
  }
  const blocked = checks.find(({ result }) => result.verdict === 'BLOCKED')
  if (blocked) {
    return exclude(recipe, 'BLOCKED_BY_RESTRICTION', blocked.personId)
  }
  const unverified = checks.find(({ result }) => !isEligibleForAutoPlan(result))
  if (unverified) {
    return exclude(recipe, 'NEEDS_VERIFICATION', unverified.personId)
  }
  return null
}

function runSafetyChecks(
  recipe: CandidateRecipe,
  participants: readonly CandidateParticipant[],
) {
  if (participants.length === 0) return []
  return checkSharedMeal(recipe.ingredients, toSharedParticipants(participants))
}

function planPortions(
  recipe: CandidateRecipe,
  { mealType, participants, mealShares }: CandidateRequest,
  checks: readonly SharedMealParticipantResult[],
) {
  const portions: CandidatePortion[] = []
  for (const { personId, dailyKcal } of participants) {
    const portion = planPersonPortion({
      dailyKcal,
      mealType,
      recipeKcalPerServing: recipe.kcalPerServing,
      ...(mealShares ? { mealShares } : {}),
    })
    const check = checks.find((entry) => entry.personId === personId)
    if (portion.status === 'UNAVAILABLE' || !check) {
      return { unavailablePersonId: personId }
    }
    const { factor, kcal, targetKcal, deviationRatio, bound } = portion
    portions.push({
      personId,
      factor,
      kcal,
      targetKcal,
      deviationRatio,
      bound,
      check: check.result,
    })
  }
  return { portions }
}

function buildWarnings(
  portions: readonly CandidatePortion[],
  participants: readonly CandidateParticipant[],
  extraPortions: number,
): CandidateWarning[] {
  if (participants.length === 0) return [{ code: 'NO_RESTRICTIONS_CHECKED' }]
  const bounded: CandidateWarning[] = portions
    .filter(({ bound }) => bound !== null)
    .map(({ personId }) => ({ code: 'PORTION_BOUNDED', personId }))
  return extraPortions > 0
    ? [...bounded, { code: 'EXTRA_PORTIONS_NOT_CHECKED' }]
    : bounded
}

function evaluateRecipe(
  recipe: CandidateRecipe,
  request: CandidateRequest,
  dislikedRecipeIds: ReadonlySet<string>,
): Evaluation {
  const { participants, extraPortions, maxMinutes = null } = request
  if (!isRecipeValid(recipe)) return exclude(recipe, 'RECIPE_INVALID')
  const checks = runSafetyChecks(recipe, participants)
  const safetyExclusion = findSafetyExclusion(recipe, checks, participants)
  if (safetyExclusion) return safetyExclusion
  if (maxMinutes !== null && recipe.totalMinutes > maxMinutes) {
    return exclude(recipe, 'TOO_SLOW')
  }

  const planned = planPortions(recipe, request, checks)
  if (planned.portions === undefined) {
    return exclude(recipe, 'PORTION_UNAVAILABLE', planned.unavailablePersonId)
  }
  const { portions } = planned
  const servingsNeeded = sumServings(
    portions.map(({ factor }) => factor),
    extraPortions,
  )
  if (
    servingsNeeded < recipe.servingsMin ||
    servingsNeeded > recipe.servingsMax
  ) {
    return exclude(recipe, 'SERVINGS_OUT_OF_RANGE')
  }

  const preferenceScore = meanOf(
    participants.map((participant) => preferencePoints(recipe, participant)),
  )
  const deviations = portions.map(({ deviationRatio }) =>
    Math.abs(deviationRatio),
  )
  const score = scoreCandidate({
    preferenceMean: preferenceScore,
    deviationMean: meanOf(deviations),
    totalMinutes: recipe.totalMinutes,
    isNotForMe: dislikedRecipeIds.has(recipe.id),
  })
  return {
    candidate: {
      recipeId: recipe.id,
      recipeVersion: recipe.version,
      servingsNeeded,
      extraPortions,
      portions,
      preferenceScore,
      maxDeviationRatio: deviations.reduce(
        (largest, value) => Math.max(largest, value),
        0,
      ),
      score,
      warnings: buildWarnings(portions, participants, extraPortions),
    },
  }
}

function byScoreThenId(first: MealPoolEntry, second: MealPoolEntry) {
  return (
    rankKey(second.candidate.score) - rankKey(first.candidate.score) ||
    rankKey(first.candidate.maxDeviationRatio) -
      rankKey(second.candidate.maxDeviationRatio) ||
    compareText(first.candidate.recipeId, second.candidate.recipeId)
  )
}

function pickDistinct(ranked: readonly MealPoolEntry[], limit: number) {
  const usedKeys = new Set<string>()
  const picked: MenuCandidate[] = []
  for (const { candidate, recipe } of ranked) {
    if (picked.length >= limit) break
    const { varietyKey } = recipe
    if (usedKeys.has(varietyKey)) continue
    usedKeys.add(varietyKey)
    picked.push(candidate)
  }
  return picked
}

export function verifyMenuCandidate(
  candidate: MenuCandidate,
  recipe: CandidateRecipe,
  { participants, extraPortions }: CandidateRequest,
) {
  const checks = runSafetyChecks(recipe, participants)
  const isSafe =
    participants.length === 0
      ? !hasUnverifiedComposition(recipe)
      : checks.every(({ result }) => isEligibleForAutoPlan(result))
  const servings = sumServings(
    candidate.portions.map(({ factor }) => factor),
    extraPortions,
  )
  const samePeople =
    candidate.portions.length === participants.length &&
    participants.every(
      ({ personId }, index) => candidate.portions[index]?.personId === personId,
    )
  return (
    candidate.recipeId === recipe.id &&
    candidate.recipeVersion === recipe.version &&
    isSafe &&
    samePeople &&
    servings === candidate.servingsNeeded &&
    servings >= recipe.servingsMin &&
    servings <= recipe.servingsMax
  )
}

function byRecipeIdThenReason(
  first: CandidateExclusion,
  second: CandidateExclusion,
) {
  return (
    compareText(first.recipeId, second.recipeId) ||
    compareText(first.reason, second.reason)
  )
}

export function evaluateMealPool(request: CandidateRequest): MealPool {
  validateRequest(request)
  const considered = request.recipes.filter(
    ({ mealType }) => mealType === request.mealType,
  )
  const dislikedRecipeIds = new Set(request.dislikedRecipeIds)
  const evaluations = considered.map((recipe) => ({
    recipe,
    evaluation: evaluateRecipe(recipe, request, dislikedRecipeIds),
  }))
  const entries = evaluations
    .flatMap(({ recipe, evaluation }) =>
      evaluation.candidate ? [{ candidate: evaluation.candidate, recipe }] : [],
    )
    .sort(byScoreThenId)
  return {
    entries,
    excluded: evaluations.flatMap(({ evaluation }) =>
      evaluation.exclusion ? [evaluation.exclusion] : [],
    ),
    consideredCount: considered.length,
  }
}

export function findMealCandidates(request: CandidateRequest): CandidateResult {
  const { limit = CANDIDATE_LIMITS.maxCandidates } = request
  const pool = evaluateMealPool(request)
  const recipesById = new Map(
    pool.entries.map(({ recipe }) => [recipe.id, recipe]),
  )
  const failedFinalCheck: CandidateExclusion[] = []
  const candidates = pickDistinct(pool.entries, limit).filter((candidate) => {
    const recipe = recipesById.get(candidate.recipeId)
    if (recipe && verifyMenuCandidate(candidate, recipe, request)) return true
    failedFinalCheck.push({
      recipeId: candidate.recipeId,
      reason: 'FINAL_CHECK_FAILED',
    })
    return false
  })

  return {
    candidates,
    excluded: [...pool.excluded, ...failedFinalCheck].sort(
      byRecipeIdThenReason,
    ),
    consideredCount: pool.consideredCount,
  }
}

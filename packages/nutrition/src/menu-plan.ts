import { rankKey } from './candidate-score.js'
import { evaluateMealPool, verifyMenuCandidate } from './candidates.js'
import { compareText } from './compare-text.js'
import {
  MEAL_TYPES,
  MENU_EMPHASES,
  MENU_LIMITS,
  MENU_SCORING,
} from './constants.js'
import { NutritionInputError } from './errors.js'
import type {
  CandidateRecipe,
  CandidateRequest,
  LockedMeal,
  MealPool,
  MealPoolEntry,
  MealType,
  MenuEmphasis,
  MenuPlanRequest,
  MenuPlanResult,
  MenuPlanVariant,
  MenuPlanWarning,
  MenuPoolSummary,
  MenuSlot,
  MenuSlotResult,
} from './types.js'

interface PlanCounts {
  recipes: Map<string, number>
  varieties: Map<string, number>
  families: Map<string, number>
  foods: Map<string, number>
}

interface PlanContext {
  pools: Map<MealType, MealPool>
  requests: Map<MealType, CandidateRequest>
  lockedRecipeIds: Map<string, string>
  excludedRecipeIds: Map<string, Set<string>>
}

interface Chosen {
  entry: MealPoolEntry
  locked: boolean
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function slotKey({ date, mealType }: MenuSlot) {
  return `${date}|${mealType}`
}

function bySlot(first: MenuSlot, second: MenuSlot) {
  return (
    compareText(first.date, second.date) ||
    MEAL_TYPES.indexOf(first.mealType) - MEAL_TYPES.indexOf(second.mealType)
  )
}

function isCalendarDate(value: string) {
  if (!DATE_PATTERN.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  )
}

function validateMenuRequest({
  slots,
  lockedMeals = [],
  excludedMeals = [],
  variants = MENU_LIMITS.maxVariants,
}: MenuPlanRequest) {
  const slotKeys = new Set(slots.map(slotKey))
  const lockedKeys = new Set(lockedMeals.map(slotKey))
  const isInvalid =
    slots.length < 1 ||
    slots.length > MENU_LIMITS.maxSlots ||
    slotKeys.size !== slots.length ||
    slots.some(
      ({ date, mealType }) =>
        !isCalendarDate(date) ||
        !MEAL_TYPES.some((known) => known === mealType),
    ) ||
    lockedKeys.size !== lockedMeals.length ||
    lockedMeals.some((locked) => !slotKeys.has(slotKey(locked))) ||
    excludedMeals.some((excluded) => !slotKeys.has(slotKey(excluded))) ||
    !Number.isInteger(variants) ||
    variants < 1 ||
    variants > MENU_LIMITS.maxVariants
  if (isInvalid) throw new NutritionInputError('MENU_REQUEST_INVALID')
}

function toMealRequest(
  {
    participants,
    extraPortions,
    recipes,
    dislikedRecipeIds,
    maxMinutes,
    mealShares,
  }: MenuPlanRequest,
  mealType: MealType,
): CandidateRequest {
  return {
    mealType,
    participants,
    extraPortions,
    recipes,
    ...(dislikedRecipeIds ? { dislikedRecipeIds } : {}),
    ...(maxMinutes === undefined ? {} : { maxMinutes }),
    ...(mealShares ? { mealShares } : {}),
  }
}

function buildContext(
  request: MenuPlanRequest,
  orderedSlots: readonly MenuSlot[],
): PlanContext {
  const mealTypes = MEAL_TYPES.filter((mealType) =>
    orderedSlots.some((slot) => slot.mealType === mealType),
  )
  const requests = new Map(
    mealTypes.map((mealType) => [mealType, toMealRequest(request, mealType)]),
  )
  const pools = new Map(
    [...requests].map(([mealType, mealRequest]) => [
      mealType,
      evaluateMealPool(mealRequest),
    ]),
  )
  const lockedRecipeIds = new Map(
    (request.lockedMeals ?? []).map((locked) => [
      slotKey(locked),
      locked.recipeId,
    ]),
  )
  const excludedRecipeIds = new Map<string, Set<string>>()
  for (const excluded of request.excludedMeals ?? []) {
    const key = slotKey(excluded)
    const known = excludedRecipeIds.get(key) ?? new Set<string>()
    excludedRecipeIds.set(key, known.add(excluded.recipeId))
  }
  return { pools, requests, lockedRecipeIds, excludedRecipeIds }
}

function isExcluded(slot: MenuSlot, recipeId: string, context: PlanContext) {
  return context.excludedRecipeIds.get(slotKey(slot))?.has(recipeId) ?? false
}

function createCounts(): PlanCounts {
  return {
    recipes: new Map(),
    varieties: new Map(),
    families: new Map(),
    foods: new Map(),
  }
}

function bump(counts: Map<string, number>, key: string, delta: 1 | -1) {
  const next = (counts.get(key) ?? 0) + delta
  if (next <= 0) counts.delete(key)
  else counts.set(key, next)
}

function track(counts: PlanCounts, recipe: CandidateRecipe, delta: 1 | -1) {
  bump(counts.recipes, recipe.id, delta)
  bump(counts.varieties, recipe.varietyKey, delta)
  bump(counts.families, recipe.familyKey, delta)
  for (const foodKey of new Set(recipe.foodKeys)) {
    bump(counts.foods, foodKey, delta)
  }
}

function reuseShare({ foodKeys }: CandidateRecipe, counts: PlanCounts) {
  const uniqueKeys = new Set(foodKeys)
  if (uniqueKeys.size === 0) return 0
  const reused = [...uniqueKeys].filter((key) => counts.foods.has(key))
  return reused.length / uniqueKeys.size
}

function offerKey(slot: MenuSlot, recipeId: string) {
  return `${slotKey(slot)}|${recipeId}`
}

function adjustedScore(
  { candidate, recipe }: MealPoolEntry,
  slot: MenuSlot,
  counts: PlanCounts,
  emphasis: MenuEmphasis,
  offered: ReadonlySet<string>,
) {
  const profile = MENU_SCORING[emphasis]
  return (
    candidate.score -
    profile.repeatPenalty * (counts.recipes.get(recipe.id) ?? 0) -
    profile.varietyPenalty * (counts.varieties.get(recipe.varietyKey) ?? 0) -
    profile.familyPenalty * (counts.families.get(recipe.familyKey) ?? 0) +
    profile.reuseBonus * reuseShare(recipe, counts) -
    (offered.has(offerKey(slot, recipe.id)) ? profile.offeredPenalty : 0)
  )
}

function chooseBest(
  slot: MenuSlot,
  context: PlanContext,
  counts: PlanCounts,
  emphasis: MenuEmphasis,
  offered: ReadonlySet<string>,
) {
  const pool = context.pools.get(slot.mealType)
  const mealRequest = context.requests.get(slot.mealType)
  if (!pool || !mealRequest) return undefined
  const ranked = pool.entries
    .filter(({ recipe }) => !isExcluded(slot, recipe.id, context))
    .slice(0, MENU_LIMITS.maxPoolPerMealType)
    .map((entry) => ({
      entry,
      isRepeat: counts.recipes.has(entry.recipe.id),
      adjusted: rankKey(adjustedScore(entry, slot, counts, emphasis, offered)),
    }))
    .sort(
      (first, second) =>
        Number(first.isRepeat) - Number(second.isRepeat) ||
        second.adjusted - first.adjusted ||
        rankKey(first.entry.candidate.maxDeviationRatio) -
          rankKey(second.entry.candidate.maxDeviationRatio) ||
        compareText(first.entry.recipe.id, second.entry.recipe.id),
    )
  return ranked.find(({ entry }) =>
    verifyMenuCandidate(entry.candidate, entry.recipe, mealRequest),
  )
}

function findLockedEntry(slot: MenuSlot, context: PlanContext) {
  const recipeId = context.lockedRecipeIds.get(slotKey(slot))
  const mealRequest = context.requests.get(slot.mealType)
  if (recipeId === undefined || !mealRequest) return undefined
  const entry = context.pools
    .get(slot.mealType)
    ?.entries.find(({ recipe }) => recipe.id === recipeId)
  const isVerified =
    entry !== undefined &&
    verifyMenuCandidate(entry.candidate, entry.recipe, mealRequest)
  return isVerified ? entry : undefined
}

function toSlotResult(
  slot: MenuSlot,
  chosen: Chosen | undefined,
  context: PlanContext,
): MenuSlotResult {
  const { date, mealType } = slot
  if (chosen) {
    return {
      date,
      mealType,
      status: 'FILLED',
      candidate: chosen.entry.candidate,
      locked: chosen.locked,
    }
  }
  return {
    date,
    mealType,
    status: 'UNFILLED',
    reason: findUnfilledReason(slot, context),
  }
}

function findUnfilledReason(slot: MenuSlot, context: PlanContext) {
  if (context.lockedRecipeIds.has(slotKey(slot))) {
    return 'LOCKED_RECIPE_NOT_ELIGIBLE'
  }
  const entries = context.pools.get(slot.mealType)?.entries ?? []
  const isExhausted =
    entries.length > 0 &&
    entries.every(({ recipe }) => isExcluded(slot, recipe.id, context))
  return isExhausted ? 'NO_NEW_RECIPE' : 'NO_ELIGIBLE_RECIPE'
}

function findRepeats(slots: readonly MenuSlotResult[]): MenuPlanWarning[] {
  const slotsByRecipe = new Map<string, MenuSlot[]>()
  for (const result of slots) {
    if (result.status === 'UNFILLED') continue
    const { date, mealType, candidate } = result
    const repeated = slotsByRecipe.get(candidate.recipeId) ?? []
    slotsByRecipe.set(candidate.recipeId, [...repeated, { date, mealType }])
  }
  return [...slotsByRecipe]
    .filter(([, repeated]) => repeated.length > 1)
    .map(([recipeId, repeated]) => ({
      code: 'REPEATED_RECIPE' as const,
      recipeId,
      slots: repeated,
    }))
    .sort((first, second) => compareText(first.recipeId, second.recipeId))
}

function buildVariant(
  emphasis: MenuEmphasis,
  orderedSlots: readonly MenuSlot[],
  context: PlanContext,
  offered: ReadonlySet<string>,
): MenuPlanVariant {
  const counts = createCounts()
  const chosenBySlot = new Map<string, Chosen>()

  for (const slot of orderedSlots) {
    const entry = findLockedEntry(slot, context)
    if (!entry) continue
    chosenBySlot.set(slotKey(slot), { entry, locked: true })
    track(counts, entry.recipe, 1)
  }

  for (const slot of orderedSlots) {
    if (context.lockedRecipeIds.has(slotKey(slot))) continue
    const best = chooseBest(slot, context, counts, emphasis, offered)
    if (!best) continue
    chosenBySlot.set(slotKey(slot), { entry: best.entry, locked: false })
    track(counts, best.entry.recipe, 1)
  }

  for (const slot of orderedSlots) {
    const current = chosenBySlot.get(slotKey(slot))
    if (!current || current.locked) continue
    track(counts, current.entry.recipe, -1)
    const currentAdjusted = rankKey(
      adjustedScore(current.entry, slot, counts, emphasis, offered),
    )
    const best = chooseBest(slot, context, counts, emphasis, offered)
    const replacement =
      best && best.adjusted > currentAdjusted ? best.entry : current.entry
    chosenBySlot.set(slotKey(slot), { entry: replacement, locked: false })
    track(counts, replacement.recipe, 1)
  }

  const slots = orderedSlots.map((slot) =>
    toSlotResult(slot, chosenBySlot.get(slotKey(slot)), context),
  )
  return { emphasis, slots, warnings: findRepeats(slots) }
}

function describeSlot(result: MenuSlotResult) {
  return result.status === 'FILLED' ? result.candidate.recipeId : null
}

function isTooSimilar(first: MenuPlanVariant, second: MenuPlanVariant) {
  const sameCount = first.slots.filter((result, index) => {
    const other = second.slots[index]
    return other !== undefined && describeSlot(result) === describeSlot(other)
  }).length
  return sameCount / first.slots.length >= MENU_LIMITS.maxSimilarity
}

function summarizePools(context: PlanContext): MenuPoolSummary[] {
  return [...context.pools].map(
    ([mealType, { entries, excluded, consideredCount }]) => ({
      mealType,
      consideredCount,
      eligibleCount: entries.length,
      excluded,
    }),
  )
}

export function planMenus(request: MenuPlanRequest): MenuPlanResult {
  validateMenuRequest(request)
  const { variants: variantLimit = MENU_LIMITS.maxVariants } = request
  const orderedSlots = [...request.slots].sort(bySlot)
  const context = buildContext(request, orderedSlots)
  const accepted: MenuPlanVariant[] = []
  const offered = new Set<string>()
  for (const emphasis of MENU_EMPHASES.slice(0, variantLimit)) {
    const variant = buildVariant(emphasis, orderedSlots, context, offered)
    if (accepted.some((other) => isTooSimilar(variant, other))) continue
    accepted.push(variant)
    for (const result of variant.slots) {
      if (result.status === 'FILLED') {
        offered.add(offerKey(result, result.candidate.recipeId))
      }
    }
  }
  return { variants: accepted, pools: summarizePools(context) }
}

function respectsLockedMeals(
  slots: readonly MenuSlotResult[],
  lockedMeals: readonly LockedMeal[],
) {
  const lockedRecipeIds = new Map(
    lockedMeals.map((locked) => [slotKey(locked), locked.recipeId]),
  )
  return slots.every((result) => {
    const lockedRecipeId = lockedRecipeIds.get(slotKey(result))
    if (result.status === 'UNFILLED') {
      return (
        (lockedRecipeId !== undefined) ===
        (result.reason === 'LOCKED_RECIPE_NOT_ELIGIBLE')
      )
    }
    return (
      result.locked === (lockedRecipeId !== undefined) &&
      (lockedRecipeId === undefined ||
        lockedRecipeId === result.candidate.recipeId)
    )
  })
}

export function verifyMenuPlan(
  { slots }: MenuPlanVariant,
  request: MenuPlanRequest,
) {
  const expectedKeys = new Set(request.slots.map(slotKey))
  const actualKeys = new Set(slots.map(slotKey))
  const coversRequest =
    slots.length === request.slots.length &&
    actualKeys.size === slots.length &&
    [...actualKeys].every((key) => expectedKeys.has(key))
  if (!coversRequest) return false
  if (!respectsLockedMeals(slots, request.lockedMeals ?? [])) return false
  const recipesById = new Map(
    request.recipes.map((recipe) => [recipe.id, recipe]),
  )
  return slots.every((result) => {
    if (result.status === 'UNFILLED') return true
    const recipe = recipesById.get(result.candidate.recipeId)
    return (
      recipe !== undefined &&
      recipe.mealType === result.mealType &&
      verifyMenuCandidate(
        result.candidate,
        recipe,
        toMealRequest(request, result.mealType),
      )
    )
  })
}

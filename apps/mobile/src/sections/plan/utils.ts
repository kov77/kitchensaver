import type {
  CreatePlanBody,
  FilledMenuSlot,
  MealType,
  MenuExclusionReason,
  MenuPool,
  MenuRecipe,
  MenuSlot,
  MenuVariant,
  PlanCandidate,
  PlanMeal,
  PlanMealPortion,
  PlanStatus,
  PlanSummary,
  PutShoppingMarkBody,
  SelectMenuBody,
  ShoppingItemMark,
  ShoppingListItem,
  ShoppingListMeal,
  ShoppingManualItem,
  ShoppingMarkState,
} from '@/api/types'
import {
  addDays,
  formatPlanPeriod,
  parseIsoDate,
  toIsoDate,
} from '@/utils/dates'
import { parseDecimal } from '@/utils/numbers'

import {
  COOKING_TIME_MINUTES,
  DEFAULT_COOKING_TIME,
  DEFAULT_EXTRA_PORTIONS,
  DEFAULT_MEAL_TYPES,
  EMPTY_MENU_CHOICE,
  MEAL_TYPES,
  NEUTRAL_MODES,
  PLAN_STEP,
  SHOPPING_DEPARTMENTS,
  SHOPPING_HAVE_GRAMS,
  SHOPPING_MARK_STATES,
  SHOPPING_TABS,
} from './constants'
import type { PeopleValues, WhenValues } from './schemas'
import type {
  CalorieParticipant,
  MenuSwap,
  ParticipantDrafts,
  PersonDayCalories,
  PeopleDraft,
  PlanDraft,
  PlanFlowAction,
  PlanFlowState,
  ShoppingTab,
  WhenDraft,
} from './types'

export function createInitialFlowState(today = new Date()): PlanFlowState {
  return {
    step: PLAN_STEP.PEOPLE,
    draft: {
      people: {
        participants: {},
        hasExtraPortions: false,
        extraPortions: DEFAULT_EXTRA_PORTIONS,
      },
      when: {
        startDate: today,
        days: '1',
        mealTypes: [...DEFAULT_MEAL_TYPES],
        cookingTime: DEFAULT_COOKING_TIME,
      },
    },
    result: null,
  }
}

export function planFlowReducer(
  state: PlanFlowState,
  action: PlanFlowAction,
): PlanFlowState {
  const { draft, result } = state
  switch (action.type) {
    case 'peopleSubmitted':
      return {
        ...state,
        step: PLAN_STEP.WHEN,
        draft: { ...draft, people: action.people },
      }
    case 'whenBack':
      return {
        ...state,
        step: PLAN_STEP.PEOPLE,
        draft: { ...draft, when: action.when },
      }
    case 'generateRequested':
      return { ...state, draft: { ...draft, when: action.when } }
    case 'planCreated':
      return {
        ...state,
        step: PLAN_STEP.OPTIONS,
        result: {
          plan: action.plan,
          submittedDraft: draft,
          choice: EMPTY_MENU_CHOICE,
        },
      }
    case 'settingsOpened':
      return result ? { ...state, step: PLAN_STEP.PEOPLE } : state
    case 'settingsClosed':
      return result
        ? { ...state, step: PLAN_STEP.OPTIONS, draft: result.submittedDraft }
        : state
    case 'menuChosen':
      return result
        ? { ...state, result: { ...result, choice: action.choice } }
        : state
    case 'planGone':
      return { ...state, step: PLAN_STEP.WHEN, result: null }
    case 'limitReached':
      return result ? { ...state, step: PLAN_STEP.OPTIONS } : state
  }
}

export function getSelectedPersonIds(participants: ParticipantDrafts) {
  return Object.entries(participants)
    .filter(([, { isSelected }]) => isSelected)
    .map(([personId]) => personId)
}

function getDeviceTimezone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function buildCreatePlanBody({
  people: { participants, hasExtraPortions, extraPortions },
  when: { startDate, days, mealTypes, cookingTime },
}: PlanDraft): CreatePlanBody {
  const participantIds = getSelectedPersonIds(participants)
  const kcalOverrides = participantIds.flatMap((personId) => {
    const dailyKcal = parseDecimal(participants[personId]?.kcal ?? '')
    return dailyKcal === null ? [] : [{ personId, dailyKcal }]
  })
  return {
    participantIds,
    kcalOverrides,
    periodStart: toIsoDate(startDate),
    days: Number(days),
    timezone: getDeviceTimezone(),
    mealTypes,
    modes: {
      ...NEUTRAL_MODES,
      maxCookingMinutes: COOKING_TIME_MINUTES[cookingTime],
    },
    extraPortions: hasExtraPortions ? extraPortions : 0,
  }
}

export function confirmKcalWarning(
  body: CreatePlanBody,
  personId: string,
): CreatePlanBody {
  return {
    ...body,
    kcalOverrides: body.kcalOverrides?.map((override) =>
      override.personId === personId
        ? { ...override, warningConfirmedFor: override.dailyKcal }
        : override,
    ),
  }
}

export function toPeopleDraft({
  people,
  hasExtraPortions,
  extraPortions,
}: PeopleValues): PeopleDraft {
  return {
    participants: Object.fromEntries(
      people.map(({ personId, isSelected, kcal }) => [
        personId,
        { isSelected, kcal },
      ]),
    ),
    hasExtraPortions,
    extraPortions,
  }
}

export function toWhenDraft({
  startDate,
  days,
  mealTypes,
  cookingTime,
}: WhenValues): WhenDraft | null {
  if (startDate === null || days === null || cookingTime === null) return null
  return { startDate, days, mealTypes, cookingTime }
}

export function listPlanDays(periodStart: string, days: number) {
  const start = parseIsoDate(periodStart)
  return Array.from({ length: days }, (_day, index) =>
    toIsoDate(addDays(start, index)),
  )
}

export function findMealsToReview(meals: readonly ShoppingListMeal[]) {
  return meals.filter(({ review }) => review.required)
}

export function findItemReviewMeals(
  { reviewMealIds }: ShoppingListItem,
  meals: readonly ShoppingListMeal[],
) {
  return meals.filter(({ mealId }) => reviewMealIds.includes(mealId))
}

function isFilledSlot(slot: MenuSlot): slot is FilledMenuSlot {
  return slot.status === 'FILLED'
}

export function getFilledSlots({ slots }: MenuVariant) {
  return slots.filter(isFilledSlot)
}

export function buildMenuSelection(variant: MenuVariant) {
  return getFilledSlots(variant).map(({ mealDate, mealType, candidateId }) => ({
    mealDate,
    mealType,
    candidateId,
  }))
}

export function isSelectionStored(
  storedMeals: readonly PlanMeal[],
  selection: SelectMenuBody['meals'],
) {
  const stored = new Set(
    storedMeals.map(
      ({ mealDate, mealType, recipe: { recipeVersionId } }) =>
        `${mealDate}|${mealType}|${recipeVersionId}`,
    ),
  )
  return (
    stored.size === selection.length &&
    selection.every(({ mealDate, mealType, candidateId }) =>
      stored.has(`${mealDate}|${mealType}|${candidateId}`),
    )
  )
}

export function groupSlotsByDay({ slots }: MenuVariant) {
  const days = new Map<string, MenuSlot[]>()
  for (const slot of slots) {
    days.set(slot.mealDate, [...(days.get(slot.mealDate) ?? []), slot])
  }
  return [...days].map(([mealDate, daySlots]) => ({
    mealDate,
    slots: daySlots,
  }))
}

export function countExcluded(
  pools: readonly MenuPool[],
  reason: MenuExclusionReason,
) {
  return pools.reduce(
    (total, { excluded }) =>
      total + (excluded.find((entry) => entry.reason === reason)?.count ?? 0),
    0,
  )
}

export function hasStoredMealThatNoLongerFits({ slots }: MenuVariant) {
  return slots.some(
    (slot) =>
      slot.status === 'UNFILLED' &&
      slot.reason === 'LOCKED_RECIPE_NOT_ELIGIBLE',
  )
}

export function hasUnknownRecipe(
  variant: MenuVariant,
  recipes: ReadonlyMap<string, MenuRecipe>,
) {
  return getFilledSlots(variant).some(
    ({ candidateId }) => !recipes.has(candidateId),
  )
}

export function findSmallPools(
  pools: readonly MenuPool[],
  { slots }: MenuVariant,
) {
  return pools.filter(({ mealType, eligibleCount }) => {
    const needed = slots.filter((slot) => slot.mealType === mealType).length
    return eligibleCount > 0 && eligibleCount < needed
  })
}

export function findUnavailableSlots(
  { slots }: MenuVariant,
  recipesById: ReadonlyMap<string, MenuRecipe>,
) {
  return slots.filter(
    (slot) => slot.status === 'UNFILLED' || !recipesById.has(slot.candidateId),
  )
}

export function hasEmptyMeal({ slots }: MenuVariant) {
  return slots.some(
    (slot) =>
      slot.status === 'UNFILLED' && slot.reason === 'NO_ELIGIBLE_RECIPE',
  )
}

const SHOPPABLE_STATUSES: readonly PlanStatus[] = ['SAVED', 'ACTIVE']

export function listShoppablePlans(plans: readonly PlanSummary[], today: Date) {
  const todayIso = toIsoDate(today)
  const shoppable = plans
    .filter(({ status }) => SHOPPABLE_STATUSES.includes(status))
    .map((plan) => {
      const lastDay = toIsoDate(
        addDays(parseIsoDate(plan.periodStart), plan.days - 1),
      )
      return { plan, lastDay }
    })
    .filter(({ lastDay }) => lastDay >= todayIso)
    .sort((first, second) =>
      first.plan.periodStart.localeCompare(second.plan.periodStart),
    )
  return shoppable.map(({ plan }) => plan)
}

function sumKcal(values: readonly number[]) {
  return values.reduce((total, kcal) => total + kcal, 0)
}

export function summarizeDayCalories(
  participants: readonly CalorieParticipant[],
  portions: readonly Pick<
    PlanMealPortion,
    'personId' | 'kcal' | 'targetKcal' | 'bound'
  >[],
): PersonDayCalories[] {
  return participants.flatMap(
    ({ personId, name, effectiveTargets: { dailyKcal } }) => {
      const own = portions.filter((portion) => portion.personId === personId)
      if (own.length === 0) return []
      const plannedKcal = sumKcal(own.map(({ targetKcal }) => targetKcal))
      return [
        {
          personId,
          name,
          dailyKcal,
          plannedKcal,
          plannedPercent: Math.round((plannedKcal / dailyKcal) * 100),
          portionsKcal: sumKcal(own.map(({ kcal }) => kcal)),
          hasBoundedPortion: own.some(({ bound }) => bound !== null),
        },
      ]
    },
  )
}

export function toSlotKey({
  mealDate,
  mealType,
}: Pick<MenuSlot, 'mealDate' | 'mealType'>) {
  return `${mealDate}|${mealType}`
}

export function applySwaps(
  variant: MenuVariant,
  swaps: Readonly<Record<string, MenuSwap>>,
): MenuVariant {
  if (Object.keys(swaps).length === 0) return variant
  const slots = variant.slots.map(
    (slot) => swaps[toSlotKey(slot)]?.slot ?? slot,
  )
  return { ...variant, slots, warnings: findRepeatedRecipes(slots) }
}

function findRepeatedRecipes(
  slots: MenuVariant['slots'],
): MenuVariant['warnings'] {
  const slotsByRecipe = Object.groupBy(
    slots.filter((slot) => slot.status === 'FILLED'),
    ({ candidateId }) => candidateId,
  )
  return Object.entries(slotsByRecipe).flatMap(([recipeId, repeated = []]) =>
    repeated.length > 1
      ? [
          {
            code: 'REPEATED_RECIPE' as const,
            recipeId,
            slots: repeated.map(({ mealDate, mealType }) => ({
              mealDate,
              mealType,
            })),
          },
        ]
      : [],
  )
}

export function toSwap(
  { mealDate, mealType }: Pick<MenuSlot, 'mealDate' | 'mealType'>,
  { candidateId, recipe, servingsNeeded, portions, warnings }: PlanCandidate,
): MenuSwap {
  return {
    slot: {
      mealDate,
      mealType,
      status: 'FILLED',
      locked: false,
      candidateId,
      servingsNeeded,
      portions,
      warnings,
    },
    recipe,
  }
}

export function listSlots(
  days: readonly string[],
  mealTypes: readonly MealType[],
) {
  const ordered = MEAL_TYPES.filter((mealType) => mealTypes.includes(mealType))
  return days.flatMap((mealDate) =>
    ordered.map((mealType) => ({ mealDate, mealType })),
  )
}

export function findMealGaps(
  days: readonly string[],
  mealTypes: readonly MealType[],
  meals: readonly Pick<MenuSlot, 'mealDate' | 'mealType'>[],
) {
  const filled = new Set(meals.map(toSlotKey))
  return listSlots(days, mealTypes).filter(
    (slot) => !filled.has(toSlotKey(slot)),
  )
}

export function toChoiceKey({
  candidateId,
  ...slot
}: Pick<FilledMenuSlot, 'mealDate' | 'mealType' | 'candidateId'>) {
  return `${toSlotKey(slot)}|${candidateId}`
}

export function getPlanTitle({
  label,
  periodStart,
  days,
}: Pick<PlanSummary, 'label' | 'periodStart' | 'days'>) {
  return label ?? formatPlanPeriod(periodStart, days)
}

export function isMarkSettled({
  moreRequiredG,
  moreOptionalG,
}: ShoppingItemMark) {
  return moreRequiredG === 0 && moreOptionalG === 0
}

type ShortfallMark = ShoppingItemMark & {
  state: Exclude<ShoppingMarkState, 'EXCLUDED'>
}

function isShortfall(mark: ShoppingItemMark): mark is ShortfallMark {
  return mark.state !== 'EXCLUDED' && !isMarkSettled(mark)
}

export function findShortfall({ mark }: ShoppingListItem) {
  return mark && isShortfall(mark) ? mark : null
}

function isStillToBuy({ mark, reviewMealIds }: ShoppingListItem) {
  return (
    !mark ||
    reviewMealIds.length > 0 ||
    !isMarkSettled(mark) ||
    !SHOPPING_MARK_STATES.includes(mark.state)
  )
}

function shownDepartment({ department }: ShoppingListItem) {
  return SHOPPING_DEPARTMENTS.includes(department) ? department : 'OTHER'
}

export function chooseShoppingTab(
  items: readonly ShoppingListItem[],
  chosen: ShoppingTab,
) {
  const departments = groupShoppingItems(items).departments.map(
    ({ department }) => department,
  )
  const tabs: ShoppingTab[] = [
    SHOPPING_TABS.ALL,
    ...departments,
    SHOPPING_TABS.OWN,
  ]
  return { tabs, tab: tabs.includes(chosen) ? chosen : SHOPPING_TABS.ALL }
}

export function filterShoppingTab(
  items: readonly ShoppingListItem[],
  tab: ShoppingTab,
) {
  if (tab === SHOPPING_TABS.ALL) return items
  if (tab === SHOPPING_TABS.OWN) return []
  return items.filter((item) => shownDepartment(item) === tab)
}

export function groupShoppingItems(items: readonly ShoppingListItem[]) {
  const toBuy = items.filter(isStillToBuy)
  const done = items.filter((item) => !isStillToBuy(item))
  return {
    departments: SHOPPING_DEPARTMENTS.map((department) => ({
      department,
      items: toBuy.filter((item) => shownDepartment(item) === department),
    })).filter(({ items: departmentItems }) => departmentItems.length > 0),
    done: SHOPPING_MARK_STATES.map((state) => ({
      state,
      items: done.filter(({ mark }) => mark?.state === state),
    })).filter(({ items: doneItems }) => doneItems.length > 0),
  }
}

export function toMarkBody(
  { requiredG, optionalG, mark }: ShoppingListItem,
  state: ShoppingMarkState,
): PutShoppingMarkBody {
  return { state, requiredG, optionalG, revision: mark?.revision ?? null }
}

export function toHaveMarkBody(
  { requiredG, optionalG, mark }: ShoppingListItem,
  haveG: number,
): PutShoppingMarkBody {
  const haveRequiredG = Math.min(haveG, requiredG)
  return {
    state: 'ALREADY_HAVE',
    requiredG: haveRequiredG,
    optionalG: Math.min(haveG - haveRequiredG, optionalG),
    revision: mark?.revision ?? null,
  }
}

export function formatHaveGrams({
  requiredG,
  optionalG,
  mark,
}: ShoppingListItem) {
  const grams =
    mark?.state === 'ALREADY_HAVE'
      ? mark.requiredG + mark.optionalG
      : requiredG + optionalG
  return String(Number(grams.toFixed(SHOPPING_HAVE_GRAMS.decimals)))
}

export function sortManualItems(items: readonly ShoppingManualItem[]) {
  return [...items].sort(
    (first, second) => Number(first.collected) - Number(second.collected),
  )
}

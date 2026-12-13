import type {
  CreatePlanBody,
  FilledMenuSlot,
  MenuExclusionReason,
  MenuPool,
  MenuRecipe,
  MenuSlot,
  MenuVariant,
  PlanMeal,
  ShoppingListItem,
  ShoppingListMeal,
} from '@/api/types'
import {
  addDays,
  formatDisplayDate,
  parseIsoDate,
  toIsoDate,
} from '@/utils/dates'
import { parseDecimal } from '@/utils/numbers'

import {
  DEFAULT_EXTRA_PORTIONS,
  DEFAULT_MEAL_TYPES,
  DEFAULT_MODES,
  MEAL_TYPES,
  PLAN_STEP,
  PREVIOUS_STEP,
} from './constants'
import type { WhenValues } from './schemas'
import type {
  ParticipantDrafts,
  PlanDraft,
  PlanFlowAction,
  PlanFlowState,
  WhenDraft,
} from './types'

export function createInitialFlowState(today = new Date()): PlanFlowState {
  return {
    step: PLAN_STEP.PEOPLE,
    draft: {
      participants: {},
      when: {
        startDate: today,
        days: '1',
        mealTypes: [...DEFAULT_MEAL_TYPES],
        hasExtraPortions: false,
        extraPortions: DEFAULT_EXTRA_PORTIONS,
      },
      modes: DEFAULT_MODES,
    },
    plan: null,
  }
}

export function planFlowReducer(
  state: PlanFlowState,
  action: PlanFlowAction,
): PlanFlowState {
  const { step, draft } = state
  switch (action.type) {
    case 'peopleSubmitted':
      return {
        ...state,
        step: PLAN_STEP.WHEN,
        draft: { ...draft, participants: action.participants },
      }
    case 'whenSubmitted':
      return {
        ...state,
        step: PLAN_STEP.PRIORITIES,
        draft: { ...draft, when: action.when },
      }
    case 'whenBack':
      return {
        ...state,
        step: PLAN_STEP.PEOPLE,
        draft: { ...draft, when: action.when },
      }
    case 'prioritiesBack':
      return {
        ...state,
        step: PLAN_STEP.WHEN,
        draft: { ...draft, modes: action.modes },
      }
    case 'planCreated':
      return { ...state, step: PLAN_STEP.OPTIONS, plan: action.plan }
    case 'optionsClosed':
      return { ...state, step: PLAN_STEP.PRIORITIES, plan: null }
    case 'back':
      return { ...state, step: PREVIOUS_STEP[step] }
  }
}

export function getSelectedPersonIds(participants: ParticipantDrafts) {
  return Object.entries(participants)
    .filter(([, { isSelected }]) => isSelected)
    .map(([personId]) => personId)
}

export function getDeviceTimezone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function buildCreatePlanBody({
  participants,
  when,
  modes,
}: PlanDraft): CreatePlanBody {
  const participantIds = getSelectedPersonIds(participants)
  const kcalOverrides = participantIds.flatMap((personId) => {
    const dailyKcal = parseDecimal(participants[personId]?.kcal ?? '')
    return dailyKcal === null ? [] : [{ personId, dailyKcal }]
  })
  return {
    participantIds,
    kcalOverrides,
    periodStart: toIsoDate(when.startDate),
    days: Number(when.days),
    timezone: getDeviceTimezone(),
    mealTypes: when.mealTypes,
    modes: { ...modes, macroFit: modes.macroFit && participantIds.length > 0 },
    extraPortions: when.hasExtraPortions ? when.extraPortions : 0,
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

export function toWhenDraft({
  startDate,
  days,
  mealTypes,
  hasExtraPortions,
  extraPortions,
}: WhenValues): WhenDraft | null {
  if (startDate === null || days === null) return null
  return { startDate, days, mealTypes, hasExtraPortions, extraPortions }
}

export function listPlanDays(periodStart: string, days: number) {
  const start = parseIsoDate(periodStart)
  return Array.from({ length: days }, (_day, index) =>
    toIsoDate(addDays(start, index)),
  )
}

export function formatPlanPeriod(periodStart: string, days: number) {
  const start = parseIsoDate(periodStart)
  if (days === 1) return formatDisplayDate(start)
  return `${formatDisplayDate(start)} – ${formatDisplayDate(addDays(start, days - 1))}`
}

export function getMealsOfDay(meals: readonly PlanMeal[], mealDate: string) {
  return meals
    .filter((meal) => meal.mealDate === mealDate)
    .sort(
      (first, second) =>
        MEAL_TYPES.indexOf(first.mealType) -
        MEAL_TYPES.indexOf(second.mealType),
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

export function hasEmptyMeal({ slots }: MenuVariant) {
  return slots.some(
    (slot) =>
      slot.status === 'UNFILLED' && slot.reason === 'NO_ELIGIBLE_RECIPE',
  )
}

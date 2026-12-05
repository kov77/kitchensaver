import i18next from 'i18next'

import type {
  CreatePlanBody,
  PlanCandidate,
  PlanCandidates,
  PlanSlot,
} from '@/api/types'
import { toIsoDate } from '@/utils/dates'
import { parseDecimal } from '@/utils/numbers'

import {
  ALLERGEN_LABEL_KEY_BY_CODE,
  DEFAULT_EXTRA_PORTIONS,
  DEFAULT_MEAL_TYPES,
  DEFAULT_MODES,
  PLAN_STEP,
  PREVIOUS_STEP,
  SLOT_MEAL_PRIORITY,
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
  const { step, draft, plan } = state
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
    case 'planRevised':
      return plan
        ? { ...state, plan: { ...plan, revision: action.revision } }
        : state
    case 'optionsClosed':
      return { ...state, step: PLAN_STEP.PRIORITIES, plan: null }
    case 'back':
      return { ...state, step: PREVIOUS_STEP[step] }
  }
}

export function getFirstSlot({
  periodStart,
  mealTypes,
}: Pick<CreatePlanBody, 'periodStart' | 'mealTypes'>): PlanSlot {
  const mealType = SLOT_MEAL_PRIORITY.find((type) => mealTypes.includes(type))
  if (!mealType) throw new Error('A plan needs at least one meal type')
  return { mealDate: periodStart, mealType }
}

export function countExcluded(
  { excluded }: PlanCandidates,
  reason: PlanCandidates['excluded'][number]['reason'],
) {
  return excluded.find((entry) => entry.reason === reason)?.count ?? 0
}

export function describeAllergens(codes: readonly string[]) {
  return codes
    .map((code) => {
      const labelKey = ALLERGEN_LABEL_KEY_BY_CODE.get(code)
      return labelKey ? i18next.t(labelKey) : code
    })
    .join(', ')
}

export function collectAllergens({ portions }: PlanCandidate) {
  const badges = portions.map(({ badge }) => badge)
  return {
    contains: [...new Set(badges.flatMap(({ allergens }) => allergens))],
    mayContain: [
      ...new Set(
        badges.flatMap(({ mayContainAllergens }) => mayContainAllergens),
      ),
    ],
    possible: [
      ...new Set(badges.flatMap(({ possibleAllergens }) => possibleAllergens)),
    ],
    hasUnverified: badges.some(
      ({ unverifiedIngredientIds }) => unverifiedIngredientIds.length > 0,
    ),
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

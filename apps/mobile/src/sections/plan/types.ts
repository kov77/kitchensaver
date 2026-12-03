import type {
  BudgetTier,
  MealType,
  PantryMode,
  QuickMinutes,
} from '@/api/types'

import type { PLAN_DAYS, PLAN_STEPS } from './constants'

export type PlanStep = (typeof PLAN_STEPS)[number]

export type PlanDays = (typeof PLAN_DAYS)[number]

export type ParticipantDraft = { isSelected: boolean; kcal: string }

export type ParticipantDrafts = Record<string, ParticipantDraft>

export type WhenDraft = {
  startDate: Date
  days: PlanDays
  mealTypes: MealType[]
  hasExtraPortions: boolean
  extraPortions: number
}

export type PlanModesDraft = {
  maxCookingMinutes: QuickMinutes | null
  budgetTier: BudgetTier | null
  pantryMode: PantryMode | null
  macroFit: boolean
  variety: boolean
  prepAhead: boolean
}

export type PlanDraft = {
  participants: ParticipantDrafts
  when: WhenDraft
  modes: PlanModesDraft
}

export type PlanFlowState = { step: PlanStep; draft: PlanDraft }

export type PlanFlowAction =
  | { type: 'peopleSubmitted'; participants: ParticipantDrafts }
  | { type: 'whenSubmitted'; when: WhenDraft }
  | { type: 'whenBack'; when: WhenDraft }
  | { type: 'prioritiesBack'; modes: PlanModesDraft }
  | { type: 'back' }

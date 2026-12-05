import type {
  BudgetTier,
  MealType,
  PantryMode,
  PlanSlot,
  QuickMinutes,
} from '@/api/types'

import type { PLAN_DAYS, PLAN_STEP, PLAN_STEPS } from './constants'

export type PlanStep = (typeof PLAN_STEPS)[number]

export type FlowStep = PlanStep | typeof PLAN_STEP.OPTIONS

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

export type DraftPlan = { id: string; revision: number; slot: PlanSlot }

export type PlanFlowState = {
  step: FlowStep
  draft: PlanDraft
  plan: DraftPlan | null
}

export type PlanFlowAction =
  | { type: 'peopleSubmitted'; participants: ParticipantDrafts }
  | { type: 'whenSubmitted'; when: WhenDraft }
  | { type: 'whenBack'; when: WhenDraft }
  | { type: 'prioritiesBack'; modes: PlanModesDraft }
  | { type: 'planCreated'; plan: DraftPlan }
  | { type: 'planRevised'; revision: number }
  | { type: 'optionsClosed' }
  | { type: 'back' }

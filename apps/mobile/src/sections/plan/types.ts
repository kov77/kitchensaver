import type { MealType, MenuVariant } from '@/api/types'

import type {
  COOKING_TIMES,
  PLAN_DAYS,
  PLAN_STEP,
  PLAN_STEPS,
} from './constants'

export type PlanStep = (typeof PLAN_STEPS)[number]

export type FlowStep = PlanStep | typeof PLAN_STEP.OPTIONS

export type PlanDays = (typeof PLAN_DAYS)[number]

export type CookingTime = (typeof COOKING_TIMES)[number]

export type ParticipantDraft = { isSelected: boolean; kcal: string }

export type ParticipantDrafts = Record<string, ParticipantDraft>

export type PeopleDraft = {
  participants: ParticipantDrafts
  hasExtraPortions: boolean
  extraPortions: number
}

export type WhenDraft = {
  startDate: Date
  days: PlanDays
  mealTypes: MealType[]
  cookingTime: CookingTime
}

export type PlanDraft = {
  people: PeopleDraft
  when: WhenDraft
}

export type DraftPlan = { id: string }

export type MenuEmphasis = MenuVariant['emphasis']

export type StoredMenu = {
  emphasis: MenuEmphasis
  revision: number
}

export type MenuChoice = {
  emphasis: MenuEmphasis | null
  stored: StoredMenu | null
}

export type PlanResult = {
  plan: DraftPlan
  submittedDraft: PlanDraft
  choice: MenuChoice
}

export type PlanFlowState = {
  step: FlowStep
  draft: PlanDraft
  result: PlanResult | null
}

export type PlanFlowAction =
  | { type: 'peopleSubmitted'; people: PeopleDraft }
  | { type: 'whenBack'; when: WhenDraft }
  | { type: 'generateRequested'; when: WhenDraft }
  | { type: 'planCreated'; plan: DraftPlan }
  | { type: 'settingsOpened' }
  | { type: 'settingsClosed' }
  | { type: 'menuChosen'; choice: MenuChoice }
  | { type: 'planGone' }

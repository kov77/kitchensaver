import type {
  FilledMenuSlot,
  MealType,
  MenuRecipe,
  MenuSlot,
  MenuVariant,
  PlanDetail,
  PlanParticipant,
  ShoppingDepartment,
} from '@/api/types'

import type {
  COOKING_TIMES,
  PLAN_DAYS,
  PLAN_STEP,
  SHOPPING_TABS,
} from './constants'

type FlowStep = (typeof PLAN_STEP)[keyof typeof PLAN_STEP]

type PlanDays = (typeof PLAN_DAYS)[number]

export type CookingTime = (typeof COOKING_TIMES)[number]

export type PersonDayCalories = {
  personId: string
  name: string
  dailyKcal: number
  plannedKcal: number
  plannedPercent: number
  portionsKcal: number
  hasBoundedPortion: boolean
}

type ParticipantDraft = { isSelected: boolean; kcal: string }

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

export type CalorieParticipant = Pick<
  PlanParticipant,
  'personId' | 'name' | 'effectiveTargets'
>

export type DraftPlan = Pick<PlanDetail, 'id' | 'revision'> & {
  participants: CalorieParticipant[]
}

type MenuEmphasis = MenuVariant['emphasis']

type StoredMenu = {
  revision: number
  selectionKey: string
}

export type MenuSwap = {
  slot: FilledMenuSlot
  recipe: MenuRecipe
}

export type MenuChoice = {
  emphasis: MenuEmphasis | null
  stored: StoredMenu | null
  day: string | null
  swaps: Readonly<Record<string, MenuSwap>>
}

type PlanResult = {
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
  | { type: 'limitReached' }

export type Replacement = {
  title: string
  targets: readonly Pick<MenuSlot, 'mealDate' | 'mealType'>[]
}

export type ShoppingTab =
  ShoppingDepartment | (typeof SHOPPING_TABS)[keyof typeof SHOPPING_TABS]

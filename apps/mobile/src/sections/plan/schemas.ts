import i18next from 'i18next'
import * as zod from 'zod'

import { GOAL_LIMITS } from '@/core/constants'
import { isNumberInRange } from '@/utils/numbers'
import { choice } from '@/utils/schemas'
import { REQUIRED_MESSAGE } from '@/utils/messages'

import { MAX_EXTRA_PORTIONS, MEAL_TYPES, PLAN_DAYS } from './constants'

export const peopleSchema = zod
  .object({
    people: zod.array(
      zod.object({
        personId: zod.string(),
        isSelected: zod.boolean(),
        kcal: zod.string(),
      }),
    ),
  })
  .superRefine(({ people }, context) => {
    people.forEach(({ isSelected, kcal }, index) => {
      const isKcalValid =
        kcal.trim() === '' ||
        isNumberInRange(kcal, GOAL_LIMITS.dailyKcal, { mustBeInteger: true })
      if (!isSelected || isKcalValid) return
      context.addIssue({
        code: 'custom',
        path: ['people', index, 'kcal'],
        message: i18next.t('goal:errors-kcal'),
      })
    })
  })

export function createWhenSchema(participantCount: number) {
  return zod
    .object({
      startDate: zod.date(REQUIRED_MESSAGE),
      days: choice(PLAN_DAYS),
      mealTypes: zod.array(zod.enum(MEAL_TYPES)).min(1, REQUIRED_MESSAGE),
      hasExtraPortions: zod.boolean(),
      extraPortions: zod.number().int().min(0).max(MAX_EXTRA_PORTIONS),
    })
    .superRefine(({ hasExtraPortions, extraPortions }, context) => {
      const extra = hasExtraPortions ? extraPortions : 0
      if (participantCount + extra >= 1) return
      context.addIssue({
        code: 'custom',
        path: ['hasExtraPortions'],
        message: i18next.t('plan:errors-no-portions'),
      })
    })
}

export type PeopleValues = zod.input<typeof peopleSchema>

export type WhenValues = zod.input<ReturnType<typeof createWhenSchema>>

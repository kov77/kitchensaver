import i18next from 'i18next'
import * as zod from 'zod'

import { GOAL_LIMITS } from '@/core/constants'
import { isNumberInRange } from '@/utils/numbers'
import { choice, requiredText } from '@/utils/schemas'
import { lazyMessage, REQUIRED_MESSAGE } from '@/utils/messages'

import {
  COOKING_TIMES,
  MANUAL_ITEM_LIMITS,
  MAX_EXTRA_PORTIONS,
  SHOPPING_HAVE_GRAMS,
  MEAL_TYPES,
  PLAN_DAYS,
} from './constants'

export const peopleSchema = zod
  .object({
    people: zod.array(
      zod.object({
        personId: zod.string(),
        isSelected: zod.boolean(),
        kcal: zod.string(),
      }),
    ),
    hasExtraPortions: zod.boolean(),
    extraPortions: zod.number().int().min(0).max(MAX_EXTRA_PORTIONS),
  })
  .superRefine(({ people }, context) => {
    if (!people.some(({ isSelected }) => isSelected)) {
      context.addIssue({
        code: 'custom',
        path: ['people'],
        message: i18next.t('plan:errors-no-person'),
      })
    }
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

export const whenSchema = zod.object({
  startDate: zod.date(REQUIRED_MESSAGE),
  days: choice(PLAN_DAYS),
  mealTypes: zod.array(zod.enum(MEAL_TYPES)).min(1, REQUIRED_MESSAGE),
  cookingTime: choice(COOKING_TIMES),
})

export type PeopleValues = zod.input<typeof peopleSchema>

export type WhenValues = zod.input<typeof whenSchema>

export const manualItemSchema = zod.object({
  name: requiredText.max(
    MANUAL_ITEM_LIMITS.nameMaxLength,
    lazyMessage('plan:shopping-own-too-long', {
      max: MANUAL_ITEM_LIMITS.nameMaxLength,
    }),
  ),
  quantity: zod
    .string()
    .trim()
    .max(
      MANUAL_ITEM_LIMITS.quantityMaxLength,
      lazyMessage('plan:shopping-own-too-long', {
        max: MANUAL_ITEM_LIMITS.quantityMaxLength,
      }),
    ),
})

export type ManualItemValues = zod.infer<typeof manualItemSchema>

export const haveAmountSchema = zod.object({
  grams: requiredText.refine(
    (text) => isNumberInRange(text, SHOPPING_HAVE_GRAMS),
    lazyMessage('plan:shopping-have-invalid', {
      max: SHOPPING_HAVE_GRAMS.max.toLocaleString('en-US'),
    }),
  ),
})

export type HaveAmountValues = zod.infer<typeof haveAmountSchema>

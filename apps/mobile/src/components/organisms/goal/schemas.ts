import * as zod from 'zod'

import { GOAL_LIMITS } from '@/core/constants'
import { lazyMessage } from '@/utils/messages'
import { isNumberInRange } from '@/utils/numbers'
import { requiredText } from '@/utils/schemas'

const kcalSchema = requiredText.refine(
  (text) =>
    text === '' ||
    isNumberInRange(text, GOAL_LIMITS.dailyKcal, { mustBeInteger: true }),
  lazyMessage('goal:errors-kcal'),
)

export const kcalFieldSchema = zod.object({ dailyKcal: kcalSchema })

export type KcalFieldValues = zod.input<typeof kcalFieldSchema>

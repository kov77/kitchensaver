import type { ParseKeys } from 'i18next'

import type { ILLUSTRATION_NAMES } from '@/components/atoms/constants'
import type { RecipeStep } from '@/core/types'

export const STEP_PHASE_ILLUSTRATIONS = {
  PREP: 'prepare',
  COOK: 'cook',
  REST: 'rest',
  SERVE: 'serve',
} as const satisfies Record<
  RecipeStep['phase'],
  keyof typeof ILLUSTRATION_NAMES
>

export const STEP_PHASE_LABEL_KEYS = {
  PREP: 'step-phase-PREP',
  COOK: 'step-phase-COOK',
  REST: 'step-phase-REST',
  SERVE: 'step-phase-SERVE',
} as const satisfies Record<RecipeStep['phase'], ParseKeys<'cook'>>

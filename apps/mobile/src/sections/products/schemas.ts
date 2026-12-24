import * as zod from 'zod'

import { ALLERGEN_CODES } from '@/components/organisms/allergy/constants'
import type { AllergenCode } from '@/core/types'
import { lazyMessage, REQUIRED_MESSAGE } from '@/utils/messages'

import {
  INGREDIENTS_TEXT_MAX_LENGTH,
  LETTER_OR_DIGIT_PATTERN,
  PRODUCT_NAME_MAX_LENGTH,
} from './constants'

const allergenCodes = zod.array(
  zod.custom<AllergenCode>((input) =>
    ALLERGEN_CODES.some((code) => code === input),
  ),
)

export const confirmProductSchema = zod.object({
  productName: zod
    .string()
    .trim()
    .max(
      PRODUCT_NAME_MAX_LENGTH,
      lazyMessage('products:errors-name-too-long', {
        max: PRODUCT_NAME_MAX_LENGTH,
      }),
    ),
  ingredientsText: zod
    .string()
    .trim()
    .max(
      INGREDIENTS_TEXT_MAX_LENGTH,
      lazyMessage('products:errors-ingredients-too-long', {
        max: INGREDIENTS_TEXT_MAX_LENGTH,
      }),
    )
    .refine((text) => LETTER_OR_DIGIT_PATTERN.test(text), REQUIRED_MESSAGE),
  contains: allergenCodes,
  mayContain: allergenCodes,
  isLabelRead: zod.boolean().refine((isRead) => isRead, REQUIRED_MESSAGE),
})

export type ConfirmProductValues = zod.infer<typeof confirmProductSchema>

import { isAllergenCodeList } from './allergens.js'
import {
  MILLISECONDS_PER_DAY,
  PRODUCT_CONFIRMATION_VALID_DAYS,
} from './constants.js'
import { hasLetterOrDigit } from './normalize-name.js'
import type { CheckedIngredient, ProductConfirmation } from './types.js'

function isExpired({ confirmedAt }: ProductConfirmation, now: Date) {
  return (
    now.getTime() - confirmedAt.getTime() >=
    PRODUCT_CONFIRMATION_VALID_DAYS * MILLISECONDS_PER_DAY
  )
}

function isUsable(
  { allergens, mayContain, ingredientsText, confirmedAt }: ProductConfirmation,
  now: Date,
) {
  return (
    confirmedAt.getTime() <= now.getTime() &&
    hasLetterOrDigit(ingredientsText) &&
    isAllergenCodeList(allergens) &&
    isAllergenCodeList(mayContain)
  )
}

export function isAwaitingLabel({
  allergenMetadata,
}: Pick<CheckedIngredient, 'allergenMetadata'>) {
  return (
    allergenMetadata.status === 'UNKNOWN' &&
    allergenMetadata.reason === 'BRAND_DEPENDENT'
  )
}

export function applyProductConfirmations(
  ingredients: readonly CheckedIngredient[],
  confirmations: readonly ProductConfirmation[],
  now: Date,
): CheckedIngredient[] {
  return ingredients.map((ingredient) => {
    const { foodKey, foodRevision } = ingredient
    if (!isAwaitingLabel(ingredient)) return ingredient
    const current = confirmations.filter(
      (confirmation) =>
        confirmation.foodKey === foodKey &&
        confirmation.foodRevision === foodRevision &&
        !isExpired(confirmation, now),
    )
    const [confirmation] = current
    if (
      current.length !== 1 ||
      confirmation === undefined ||
      !isUsable(confirmation, now)
    ) {
      return ingredient
    }
    return {
      ...ingredient,
      allergenMetadata: {
        status: 'KNOWN',
        evidence: 'LABEL',
        allergens: confirmation.allergens,
        mayContain: confirmation.mayContain,
        otherAllergenLabels: [],
      },
      labelText: confirmation.ingredientsText,
    }
  })
}

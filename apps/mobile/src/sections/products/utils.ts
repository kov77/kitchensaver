import type {
  ConfirmableFood,
  ConfirmProductBody,
  DeclarationStatus,
  ProductConfirmation,
} from '@/api/types'
import { ALLERGEN_CODES } from '@/components/organisms/allergy/constants'
import { toggleAllergen } from '@/components/organisms/allergy/utils'
import type { AllergenCode } from '@/core/types'

import type { ConfirmProductValues } from './schemas'
import type { ConfirmationValidity, DeclarationGroupName } from './types'

function getStatus(
  code: AllergenCode,
  {
    contains,
    mayContain,
  }: Pick<ConfirmProductValues, 'contains' | 'mayContain'>,
): DeclarationStatus {
  if (contains.includes(code)) return 'CONTAINS'
  if (mayContain.includes(code)) return 'MAY_CONTAIN'
  return 'ABSENT'
}

export function buildConfirmProductBody(
  foodKey: string,
  {
    productName,
    barcode,
    ingredientsText,
    contains,
    mayContain,
  }: ConfirmProductValues,
): ConfirmProductBody {
  return {
    foodKey,
    productName,
    barcode: barcode === '' ? null : barcode,
    ingredientsText,
    declarations: ALLERGEN_CODES.map((allergen) => ({
      allergen,
      status: getStatus(allergen, { contains, mayContain }),
    })),
  }
}

export function toFormValues(
  confirmation: ProductConfirmation | undefined,
): ConfirmProductValues {
  return {
    productName: confirmation?.productName ?? '',
    barcode: confirmation?.barcode ?? '',
    ingredientsText: confirmation?.ingredientsText ?? '',
    contains: confirmation?.allergens ?? [],
    mayContain: confirmation?.mayContain ?? [],
    isLabelRead: false,
  }
}

export function getValidity(
  confirmation: ProductConfirmation,
  food: ConfirmableFood | undefined,
  now: Date,
): ConfirmationValidity {
  if (food && food.foodRevision !== confirmation.foodRevision) return 'STALE'
  return new Date(confirmation.expiresAt).getTime() <= now.getTime()
    ? 'EXPIRED'
    : 'VALID'
}

export function toggleDeclaration(
  {
    contains,
    mayContain,
  }: Pick<ConfirmProductValues, 'contains' | 'mayContain'>,
  code: AllergenCode,
  group: DeclarationGroupName,
) {
  const other = group === 'contains' ? mayContain : contains
  const toggled = toggleAllergen(
    group === 'contains' ? contains : mayContain,
    code,
  )
  const otherWithout = other.filter((otherCode) => otherCode !== code)
  return group === 'contains'
    ? { contains: toggled, mayContain: otherWithout }
    : { contains: otherWithout, mayContain: toggled }
}

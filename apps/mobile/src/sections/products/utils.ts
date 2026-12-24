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
import type {
  ConfirmationValidity,
  DeclarationGroupName,
  FoodCatalogState,
} from './types'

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
  { productName, ingredientsText, contains, mayContain }: ConfirmProductValues,
): ConfirmProductBody {
  return {
    foodKey,
    productName: productName === '' ? null : productName,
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
    ingredientsText: confirmation?.ingredientsText ?? '',
    contains: confirmation?.allergens ?? [],
    mayContain: confirmation?.mayContain ?? [],
    isLabelRead: false,
  }
}

export function searchConfirmableFoods(
  foods: readonly ConfirmableFood[],
  search: string,
  confirmedFoodKeys: ReadonlySet<string>,
): ConfirmableFood[] | null {
  const term = search.trim().toLocaleLowerCase('en-US')
  if (term === '') return null
  return foods.filter(
    ({ foodKey, name }) =>
      !confirmedFoodKeys.has(foodKey) &&
      name.toLocaleLowerCase('en-US').includes(term),
  )
}

export function findFood(
  { status, foods }: FoodCatalogState,
  foodKey: string,
): ConfirmableFood | undefined {
  if (status !== 'success') return undefined
  return foods?.find((food) => food.foodKey === foodKey)
}

export function getValidity(
  { foodKey, foodRevision, expiresAt }: ProductConfirmation,
  catalog: FoodCatalogState,
  now: Date,
): ConfirmationValidity {
  const food = findFood(catalog, foodKey)
  if (food && food.foodRevision !== foodRevision) return 'STALE'
  if (new Date(expiresAt).getTime() <= now.getTime()) return 'EXPIRED'
  if (catalog.status === 'pending') return 'CHECKING'
  return food ? 'CURRENT' : 'UNKNOWN'
}

export function findNextExpiry(
  confirmations: readonly ProductConfirmation[],
  now: Date,
): number | undefined {
  const upcoming = confirmations
    .map(({ expiresAt }) => new Date(expiresAt).getTime())
    .filter((moment) => moment > now.getTime())
  return upcoming.length > 0 ? Math.min(...upcoming) : undefined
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

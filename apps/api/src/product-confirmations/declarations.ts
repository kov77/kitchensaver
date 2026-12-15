import type { AllergenCode } from '../generated/prisma/client.js'
import type { DECLARATION_STATUSES } from './constants.js'

export function allergensWith(
  declarations: readonly {
    allergen: AllergenCode
    status: (typeof DECLARATION_STATUSES)[number]
  }[],
  wanted: (typeof DECLARATION_STATUSES)[number],
) {
  return declarations
    .filter(({ status }) => status === wanted)
    .map(({ allergen }) => allergen)
}

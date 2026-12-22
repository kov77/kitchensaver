import { ApiException } from '../common/api-exception.js'

export function foodNotConfirmable() {
  return new ApiException(
    422,
    'FOOD_NOT_CONFIRMABLE',
    'The allergen status of this food does not depend on the brand',
  )
}

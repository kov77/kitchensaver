import { ApiException } from '../common/api-exception.js'

export function foodNotFound() {
  return new ApiException(404, 'FOOD_NOT_FOUND', 'Food not found')
}

export function foodNotConfirmable() {
  return new ApiException(
    422,
    'FOOD_NOT_CONFIRMABLE',
    'The allergen status of this food does not depend on the brand',
  )
}

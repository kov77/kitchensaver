import { ApiException } from '../common/api-exception.js'

export function foodNotFound() {
  return new ApiException(404, 'FOOD_NOT_FOUND', 'Food not found')
}

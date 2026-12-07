import { ApiException } from '../common/api-exception.js'

export function recipeNotFound() {
  return new ApiException(404, 'RECIPE_NOT_FOUND', 'Recipe not found')
}

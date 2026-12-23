import { apiClient } from './apiClient'
import type { RecipeMarkValue } from './types'
import { assertResponseOk, unwrapResponse } from './unwrapResponse'

export async function addRecipeMark(mark: RecipeMarkValue, recipeId: string) {
  const body = { recipeId }
  return mark === 'FAVORITE'
    ? unwrapResponse(await apiClient.POST('/api/v1/favorites', { body }))
    : unwrapResponse(await apiClient.POST('/api/v1/disliked-recipes', { body }))
}

export async function removeRecipeMark(
  mark: RecipeMarkValue,
  recipeId: string,
) {
  const params = { path: { recipeId } }
  assertResponseOk(
    mark === 'FAVORITE'
      ? await apiClient.DELETE('/api/v1/favorites/{recipeId}', { params })
      : await apiClient.DELETE('/api/v1/disliked-recipes/{recipeId}', {
          params,
        }),
  )
}

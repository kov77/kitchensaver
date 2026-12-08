import { useInfiniteQuery } from '@tanstack/react-query'

import { apiClient } from '../apiClient'
import { getRecipeMarksKey } from '../queryKeys'
import type { RecipeMarkValue } from '../types'
import { unwrapResponse } from '../unwrapResponse'

const FIRST_PAGE_CURSOR: string | undefined = undefined

async function loadPage(mark: RecipeMarkValue, cursor: string | undefined) {
  const query = { cursor }
  return mark === 'FAVORITE'
    ? unwrapResponse(
        await apiClient.GET('/api/v1/favorites', { params: { query } }),
      )
    : unwrapResponse(
        await apiClient.GET('/api/v1/disliked-recipes', { params: { query } }),
      )
}

export function useRecipeMarks(mark: RecipeMarkValue) {
  return useInfiniteQuery({
    queryKey: getRecipeMarksKey(mark),
    meta: { skipGlobalError: true },
    initialPageParam: FIRST_PAGE_CURSOR,
    queryFn: ({ pageParam }) => loadPage(mark, pageParam),
    getNextPageParam: ({ nextCursor }) => nextCursor ?? undefined,
  })
}

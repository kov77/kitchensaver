import type { Server } from 'node:http'

import request from 'supertest'

export const RECIPE_MARK_PATHS = {
  favorite: '/api/v1/favorites',
  disliked: '/api/v1/disliked-recipes',
} as const

export function createRecipeMarksClient(
  server: Server,
  { authorization }: { authorization: string },
  basePath: string,
) {
  const send = (method: 'get' | 'post' | 'delete', path: string) =>
    request(server)
      [method](`${basePath}${path}`)
      .set('Authorization', authorization)
  return {
    add: (recipeId: string) => send('post', '').send({ recipeId }),
    remove: (recipeId: string) => send('delete', `/${recipeId}`),
    list: (query = '') => send('get', query),
    ids: () => send('get', '/ids'),
  }
}

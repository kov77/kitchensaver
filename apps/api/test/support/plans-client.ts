import type { Server } from 'node:http'

import { randomUUID } from 'node:crypto'

import request from 'supertest'

export function createPlansClient(
  server: Server,
  { authorization }: { authorization: string },
) {
  const send = (
    method: 'get' | 'post' | 'patch' | 'put' | 'delete',
    path: string,
  ) =>
    request(server)
      [method](`/api/v1/plans${path}`)
      .set('Authorization', authorization)
  return {
    create: (body: object, idempotencyKey = randomUUID()) =>
      send('post', '').set('Idempotency-Key', idempotencyKey).send(body),
    list: (query = '') => send('get', query),
    get: (id: string) => send('get', `/${id}`),
    patch: (id: string, body: object) => send('patch', `/${id}`).send(body),
    archive: (id: string) => send('post', `/${id}/archive`),
    discard: (id: string, body: object) =>
      send('post', `/${id}/discard`).send(body),
    meal: (id: string, mealId: string) => send('get', `/${id}/meals/${mealId}`),
    candidates: (id: string, query = '') =>
      send('get', `/${id}/candidates${query}`),
    selectCandidate: (id: string, body: object) =>
      send('post', `/${id}/select-candidate`).send(body),
    shoppingList: (id: string) => send('get', `/${id}/shopping-list`),
    putShoppingMark: (
      id: string,
      { foodKey, form }: { foodKey: string; form: string },
      body: object,
    ) => send('put', `/${id}/shopping-marks/${foodKey}/${form}`).send(body),
    putShoppingItem: (id: string, itemId: string, body: object) =>
      send('put', `/${id}/shopping-items/${itemId}`).send(body),
    deleteShoppingItem: (id: string, itemId: string, query = '') =>
      send('delete', `/${id}/shopping-items/${itemId}${query}`),
    deleteShoppingMark: (
      id: string,
      { foodKey, form }: { foodKey: string; form: string },
      query = '',
    ) => send('delete', `/${id}/shopping-marks/${foodKey}/${form}${query}`),
    menus: (id: string, query = '') => send('get', `/${id}/menus${query}`),
    selectMenu: (id: string, body: object) =>
      send('post', `/${id}/select-menu`).send(body),
    previewReplacements: (id: string, body: object) =>
      send('post', `/${id}/preview-replacements`).send(body),
  }
}

export type PlansClient = ReturnType<typeof createPlansClient>

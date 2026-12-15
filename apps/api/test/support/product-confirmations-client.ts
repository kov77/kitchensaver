import type { Server } from 'node:http'

import request from 'supertest'

import { AllergenCode } from '../../src/generated/prisma/client.js'

export const PRODUCT_CONFIRMATIONS_PATH = '/api/v1/product-confirmations'

type DeclarationStatus = 'CONTAINS' | 'MAY_CONTAIN' | 'ABSENT'

export function declarationsOf(
  answers: Partial<Record<AllergenCode, DeclarationStatus>> = {},
) {
  return Object.values(AllergenCode).map((allergen) => ({
    allergen,
    status: answers[allergen] ?? 'ABSENT',
  }))
}

export function confirmationBody(
  foodKey: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    foodKey,
    productName: 'Test bread',
    ingredientsText: 'Rice flour, water, yeast, salt',
    declarations: declarationsOf(),
    ...overrides,
  }
}

export function createProductConfirmationsClient(
  server: Server,
  { authorization }: { authorization: string },
) {
  const send = (method: 'get' | 'post' | 'delete', path = '') =>
    request(server)
      [method](`${PRODUCT_CONFIRMATIONS_PATH}${path}`)
      .set('Authorization', authorization)
  return {
    list: () => send('get'),
    foods: () => send('get', '/foods'),
    confirm: (body: unknown) => send('post').send(body as object),
    remove: (foodKey: string) => send('delete', `/${foodKey}`),
  }
}

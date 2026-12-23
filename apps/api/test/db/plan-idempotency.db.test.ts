import { randomUUID } from 'node:crypto'

import request from 'supertest'
import { describe, expect, test } from 'vitest'

import {
  createBarePerson,
  createReadyPerson,
  planDefaults,
  setup,
} from '../support/plan-api.js'
import { archivePlan } from '../support/plan-fixtures.js'

const CONCURRENT_REQUESTS = 5

const MS_PER_HOUR = 3_600_000

async function world() {
  const context = await setup()
  const personId = await createReadyPerson(context.peopleApi)
  const body = { ...planDefaults, participantIds: [personId] }
  return { ...context, personId, body, key: randomUUID() }
}

function countPlans(
  { prisma, user }: Awaited<ReturnType<typeof world>>,
  accountId = user.accountId,
) {
  return prisma.mealPlan.count({ where: { accountId } })
}

describe('POST /plans with an Idempotency-Key', () => {
  test('returns the first plan again when the same request is repeated', async () => {
    const context = await world()
    const { plansApi, body, key } = context

    const first = await plansApi.create(body, key)
    const repeated = await plansApi.create(body, key)

    expect([first.status, repeated.status]).toEqual([201, 201])
    expect(repeated.body.id).toBe(first.body.id)
    expect(repeated.body).toEqual(first.body)
    expect(await countPlans(context)).toBe(1)
  })

  test('creates a new plan for a new key', async () => {
    const context = await world()
    const { plansApi, body } = context

    const first = await plansApi.create(body, randomUUID())
    const second = await plansApi.create(body, randomUUID())

    expect(second.body.id).not.toBe(first.body.id)
    expect(await countPlans(context)).toBe(2)
  })

  test('answers a repeat with the plan as it is now', async () => {
    const { plansApi, body, key } = await world()
    const first = await plansApi.create(body, key)
    await plansApi.patch(first.body.id, { revision: 1, label: 'Changed' })

    const repeated = await plansApi.create(body, key)

    expect(repeated.status).toBe(201)
    expect(repeated.body).toMatchObject({
      id: first.body.id,
      label: 'Changed',
      revision: 2,
    })
  })

  test('still answers a repeat after the plan was archived or its person was archived', async () => {
    const { plansApi, peopleApi, prisma, personId, body, key } = await world()
    const first = await plansApi.create(body, key)
    await archivePlan(prisma, first.body.id)
    await peopleApi.archive(personId)

    const repeated = await plansApi.create(body, key)

    expect(repeated.status).toBe(201)
    expect(repeated.body).toMatchObject({
      id: first.body.id,
      status: 'ARCHIVED',
    })
  })

  test('refuses the same key with another request and changes nothing', async () => {
    const context = await world()
    const { plansApi, body, key } = context
    const first = await plansApi.create(body, key)

    const response = await plansApi.create({ ...body, days: 2 }, key)

    expect(response.status).toBe(409)
    expect(response.body.code).toBe('IDEMPOTENCY_KEY_REUSED')
    expect(await countPlans(context)).toBe(1)
    const stored = await plansApi.get(first.body.id)
    expect(stored.body).toMatchObject({ days: 3, revision: 1 })
  })

  test('treats the order of the properties of the body as irrelevant', async () => {
    const { plansApi, body, key } = await world()
    const first = await plansApi.create(body, key)
    const reordered = Object.fromEntries(Object.entries(body).reverse())

    const repeated = await plansApi.create(reordered, key)

    expect(repeated.status).toBe(201)
    expect(repeated.body.id).toBe(first.body.id)
  })

  test('creates one plan when the same request arrives at the same time', async () => {
    const context = await world()
    const { plansApi, body, key } = context

    const responses = await Promise.all(
      Array.from({ length: CONCURRENT_REQUESTS }, () =>
        plansApi.create(body, key),
      ),
    )

    expect(responses.map(({ status }) => status)).toEqual(
      Array(CONCURRENT_REQUESTS).fill(201),
    )
    expect(new Set(responses.map(({ body: plan }) => plan.id)).size).toBe(1)
    expect(await countPlans(context)).toBe(1)
  })

  test('lets one of two different requests with the same key win at the same time', async () => {
    const context = await world()
    const { plansApi, body, key } = context

    const responses = await Promise.all([
      plansApi.create(body, key),
      plansApi.create({ ...body, days: 2 }, key),
    ])

    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409])
    expect(await countPlans(context)).toBe(1)
  })

  test('keeps the keys of two accounts apart', async () => {
    const context = await world()
    const { plansApi, otherPlansApi, otherPeopleApi, body, key } = context
    const first = await plansApi.create(body, key)
    const otherPersonId = await createReadyPerson(otherPeopleApi)

    const foreign = await otherPlansApi.create(body, key)
    const own = await otherPlansApi.create(
      { ...planDefaults, participantIds: [otherPersonId] },
      key,
    )

    expect(foreign.status).toBe(404)
    expect(foreign.body.code).toBe('PERSON_NOT_FOUND')
    expect(own.status).toBe(201)
    expect(own.body.id).not.toBe(first.body.id)
    expect(await countPlans(context, context.otherUser.accountId)).toBe(1)
    expect(await countPlans(context)).toBe(1)
  })

  test('does not remember a request that failed validation', async () => {
    const { plansApi, peopleApi, body, key } = await world()
    const bareId = await createBarePerson(peopleApi)

    const refused = await plansApi.create(
      { ...body, participantIds: [bareId] },
      key,
    )
    const fixed = await plansApi.create(body, key)

    expect(refused.status).toBe(422)
    expect(refused.body.code).toBe('PERSON_NOT_READY')
    expect(fixed.status).toBe(201)
  })

  test('forgets a key after 24 hours and removes its row', async () => {
    const context = await world()
    const { plansApi, prisma, body, key, user } = context
    const first = await plansApi.create(body, key)
    await prisma.planCreateRequest.updateMany({
      where: { accountId: user.accountId },
      data: { createdAt: new Date(Date.now() - 25 * MS_PER_HOUR) },
    })

    const again = await plansApi.create(body, key)

    expect(again.status).toBe(201)
    expect(again.body.id).not.toBe(first.body.id)
    expect(await countPlans(context)).toBe(2)
    expect(
      await prisma.planCreateRequest.findMany({
        where: { accountId: user.accountId },
        select: { planId: true },
      }),
    ).toEqual([{ planId: again.body.id }])
  })

  test('keeps a key that is still inside the 24 hours', async () => {
    const context = await world()
    const { plansApi, prisma, body, key, user } = context
    const first = await plansApi.create(body, key)
    await prisma.planCreateRequest.updateMany({
      where: { accountId: user.accountId },
      data: { createdAt: new Date(Date.now() - 23 * MS_PER_HOUR) },
    })

    const again = await plansApi.create(body, key)

    expect(again.body.id).toBe(first.body.id)
  })

  test('removes the row together with the plan', async () => {
    const { plansApi, prisma, body, key } = await world()
    const first = await plansApi.create(body, key)

    await prisma.mealPlan.delete({ where: { id: first.body.id } })

    expect(
      await prisma.planCreateRequest.count({
        where: { planId: first.body.id },
      }),
    ).toBe(0)
  })

  test.each([
    ['is missing', undefined],
    ['is too short', 'short-key'],
    ['is too long', 'k'.repeat(65)],
    ['has characters that are not allowed', 'not a valid key 123456'],
  ])('refuses a key that %s and creates nothing', async (_name, value) => {
    const context = await world()
    const { server, user, body } = context
    const call = request(server)
      .post('/api/v1/plans')
      .set('Authorization', user.authorization)
    const response = await (
      value === undefined ? call : call.set('Idempotency-Key', value)
    ).send(body)

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('IDEMPOTENCY_KEY_INVALID')
    expect(await countPlans(context)).toBe(0)
  })
})

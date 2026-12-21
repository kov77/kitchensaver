import { randomUUID } from 'node:crypto'

import request from 'supertest'
import { describe, expect, test } from 'vitest'

import { PeopleService } from '../../src/people/people.service.js'
import { birthDateForAge } from '../support/dates.js'
import {
  createBarePerson,
  createPlan,
  createReadyPerson,
  manualGoal,
  planDefaults,
  setup,
} from '../support/plan-api.js'
import { publishPlanningRecipe } from '../support/planning-recipes.js'

describe('POST /plans', () => {
  test('creates a draft with snapshots and revision 1', async () => {
    const { peopleApi, plansApi, user, prisma } = await setup()
    const personId = await createReadyPerson(peopleApi)

    const response = await plansApi.create({
      ...planDefaults,
      label: 'Week 50',
      participantIds: [personId],
      modes: { maxCookingMinutes: 30, macroFit: true },
      extraPortions: 2,
    })

    expect(response.status).toBe(201)
    expect(response.body).toMatchObject({
      label: 'Week 50',
      status: 'DRAFT',
      revision: 1,
      periodStart: '2026-12-07',
      days: 3,
      timezone: 'Europe/Kyiv',
      mealTypes: ['DINNER'],
      extraPortions: 2,
      participantCount: 1,
      archivedAt: null,
      modes: {
        maxCookingMinutes: 30,
        budgetTier: null,
        pantryMode: null,
        macroFit: true,
        variety: false,
        prepAhead: false,
      },
    })
    expect(response.body.participants).toMatchObject([
      {
        personId,
        name: 'Anna',
        goal: { dailyKcal: 2000, proteinG: 100, goalType: 'CUSTOM' },
        restrictions: {
          allergyStatus: 'NONE',
          allergies: [],
          exclusions: [{ ingredientName: 'Cilantro' }],
        },
        preferences: [{ ingredientName: 'Broccoli', rating: 2 }],
        dailyKcalOverride: null,
        kcalWarningConfirmedFor: null,
        effectiveTargets: { dailyKcal: 2000, proteinG: 100 },
      },
    ])
    const stored = await prisma.mealPlan.findUniqueOrThrow({
      where: { id: response.body.id },
    })
    expect(stored.accountId).toBe(user.accountId)
  })

  test('allows no profile when there is an extra portion', async () => {
    const { plansApi } = await setup()

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [],
      extraPortions: 2,
    })

    expect(response.status).toBe(201)
    expect(response.body).toMatchObject({
      participantCount: 0,
      participants: [],
      extraPortions: 2,
    })
  })

  test('refuses a plan without any portion', async () => {
    const { plansApi, prisma, user } = await setup()

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [],
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('PLAN_HAS_NO_PORTIONS')
    expect(
      await prisma.mealPlan.count({ where: { accountId: user.accountId } }),
    ).toBe(0)
  })

  test('refuses macro fit when there is no profile with a goal', async () => {
    const { plansApi } = await setup()

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [],
      extraPortions: 3,
      modes: { macroFit: true },
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('PLAN_MODE_REQUIRES_PARTICIPANTS')
  })

  test('refuses a person who is not ready and says why', async () => {
    const { peopleApi, plansApi } = await setup()
    const personId = await createBarePerson(peopleApi)

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [personId],
    })

    expect(response.status).toBe(422)
    expect(response.body).toMatchObject({
      code: 'PERSON_NOT_READY',
      details: {
        personId,
        reasons: ['MISSING_GOAL', 'ALLERGY_STATUS_MISSING'],
      },
    })
  })

  test('refuses an archived person', async () => {
    const { peopleApi, plansApi } = await setup()
    const personId = await createReadyPerson(peopleApi)
    await peopleApi.archive(personId)

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [personId],
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('PERSON_ARCHIVED')
  })

  test('answers 404 for a person of another account and creates nothing', async () => {
    const { otherPeopleApi, plansApi, prisma, user } = await setup()
    const foreignPersonId = await createReadyPerson(otherPeopleApi)

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [foreignPersonId],
    })

    expect(response.status).toBe(404)
    expect(response.body.code).toBe('PERSON_NOT_FOUND')
    expect(
      await prisma.mealPlan.count({ where: { accountId: user.accountId } }),
    ).toBe(0)
  })

  test('creates nothing when one of several participants is refused', async () => {
    const { peopleApi, plansApi, prisma, user } = await setup()
    const ready = await createReadyPerson(peopleApi)
    const bare = await createBarePerson(peopleApi)

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [ready, bare],
    })

    expect(response.status).toBe(422)
    expect(
      await prisma.mealPlan.count({ where: { accountId: user.accountId } }),
    ).toBe(0)
    expect(
      await prisma.planParticipant.count({
        where: { accountId: user.accountId },
      }),
    ).toBe(0)
  })

  const someId = '0198f2a0-0000-7000-8000-000000000001'

  test.each([
    ['an offset instead of an IANA zone', { timezone: '+01:00' }],
    ['an unknown time zone', { timezone: 'Mars/Base' }],
    ['a date that does not exist', { periodStart: '2026-02-30' }],
    ['a date with a time', { periodStart: '2026-12-07T10:00:00Z' }],
    ['eight days', { days: 8 }],
    ['zero days', { days: 0 }],
    ['an empty list of meal types', { mealTypes: [] }],
    ['an unknown meal type', { mealTypes: ['BRUNCH'] }],
    ['an unknown mode', { modes: { turbo: true } }],
    ['a quick limit that is not offered', { modes: { maxCookingMinutes: 20 } }],
    ['21 extra portions', { extraPortions: 21 }],
    ['a negative extra portion count', { extraPortions: -1 }],
    ['duplicate participants', { participantIds: [someId, someId] }],
    [
      'thirteen participants',
      {
        participantIds: Array.from(
          { length: 13 },
          (_, index) =>
            `0198f2a0-0000-7000-8000-0000000002${String(index).padStart(2, '0')}`,
        ),
      },
    ],
    ['an empty label', { label: '   ' }],
    ['an unknown field', { status: 'ACTIVE' }],
  ])('rejects %s', async (_name, change) => {
    const { plansApi } = await setup()

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [],
      extraPortions: 1,
      ...change,
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('VALIDATION_FAILED')
  })
})

describe('snapshots', () => {
  test('are not changed by a later change of the profile', async () => {
    const { peopleApi, plansApi } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    await peopleApi.saveGoal(personId, { mode: 'MANUAL', dailyKcal: 1700 })
    await peopleApi.restrictions('exclusions').add(personId, {
      ingredientName: 'Mushrooms',
    })
    const response = await plansApi.get(plan.id)

    expect(response.body.participants[0]).toMatchObject({
      goal: { dailyKcal: 2000 },
      restrictions: { exclusions: [{ ingredientName: 'Cilantro' }] },
    })
  })

  test('are not renewed when the same plan is patched', async () => {
    const { peopleApi, plansApi } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])
    await peopleApi.saveGoal(personId, { mode: 'MANUAL', dailyKcal: 1700 })

    const response = await plansApi.patch(plan.id, {
      revision: 1,
      label: 'Renamed',
    })

    expect(response.status).toBe(200)
    expect(response.body.participants[0].goal.dailyKcal).toBe(2000)
  })

  test('cannot be changed by a participant that is already in the plan being added again', async () => {
    const { peopleApi, plansApi } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    const response = await plansApi.patch(plan.id, {
      revision: 1,
      addParticipantIds: [personId],
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('PLAN_PARTICIPANT_ALREADY_IN_PLAN')
  })
})

describe('calorie override', () => {
  async function setupPlan() {
    const context = await setup()
    const personId = await createReadyPerson(context.peopleApi)
    return { ...context, personId }
  }

  test('scales the macros in proportion and stores only the calories', async () => {
    const { plansApi, personId, prisma } = await setupPlan()

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [personId],
      kcalOverrides: [{ personId, dailyKcal: 1500 }],
    })

    expect(response.status).toBe(201)
    expect(response.body.participants[0]).toMatchObject({
      dailyKcalOverride: 1500,
      kcalWarningConfirmedFor: null,
      goal: { dailyKcal: 2000, proteinG: 100 },
      effectiveTargets: {
        dailyKcal: 1500,
        proteinG: 75,
        fatG: 53,
        carbsG: 182,
      },
    })
    const stored = await prisma.planParticipant.findFirstOrThrow({
      where: { personId },
    })
    expect(stored.goalSnapshot).toMatchObject({ dailyKcal: 2000 })
  })

  test('does not change the goal of the profile', async () => {
    const { plansApi, peopleApi, personId } = await setupPlan()

    await plansApi.create({
      ...planDefaults,
      participantIds: [personId],
      kcalOverrides: [{ personId, dailyKcal: 1500 }],
    })

    const goal = await peopleApi.getGoal(personId)
    expect(goal.body.dailyKcal).toBe(2000)
  })

  test('refuses a value below the hard minimum even when confirmed', async () => {
    const { plansApi, personId } = await setupPlan()

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [personId],
      kcalOverrides: [{ personId, dailyKcal: 700, warningConfirmedFor: 700 }],
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('GOAL_KCAL_BELOW_MINIMUM')
  })

  test('asks for a confirmation and names the person', async () => {
    const { plansApi, personId } = await setupPlan()

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [personId],
      kcalOverrides: [{ personId, dailyKcal: 3500 }],
    })

    expect(response.status).toBe(422)
    expect(response.body).toMatchObject({
      code: 'GOAL_KCAL_OUT_OF_RANGE',
      details: { personId, dailyKcal: 3500 },
    })
  })

  test('stores the confirmation bound to the exact value', async () => {
    const { plansApi, personId } = await setupPlan()

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [personId],
      kcalOverrides: [{ personId, dailyKcal: 3500, warningConfirmedFor: 3500 }],
    })

    expect(response.status).toBe(201)
    expect(response.body.participants[0]).toMatchObject({
      dailyKcalOverride: 3500,
      kcalWarningConfirmedFor: 3500,
    })
  })

  test('does not accept a confirmation given for another value', async () => {
    const { plansApi, personId } = await setupPlan()

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [personId],
      kcalOverrides: [{ personId, dailyKcal: 3600, warningConfirmedFor: 3500 }],
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('GOAL_KCAL_OUT_OF_RANGE')
  })

  test('asks again when the value changes and keeps the old row on refusal', async () => {
    const { plansApi, personId } = await setupPlan()
    const plan = await createPlan(plansApi, [personId], {
      kcalOverrides: [{ personId, dailyKcal: 3500, warningConfirmedFor: 3500 }],
    })

    const refused = await plansApi.patch(plan.id, {
      revision: 1,
      kcalOverrides: [{ personId, dailyKcal: 3600 }],
    })
    const current = await plansApi.get(plan.id)

    expect(refused.status).toBe(422)
    expect(refused.body.code).toBe('GOAL_KCAL_OUT_OF_RANGE')
    expect(current.body.revision).toBe(1)
    expect(current.body.participants[0]).toMatchObject({
      dailyKcalOverride: 3500,
      kcalWarningConfirmedFor: 3500,
    })
  })

  test('drops the confirmation when the new value needs none', async () => {
    const { plansApi, personId } = await setupPlan()
    const plan = await createPlan(plansApi, [personId], {
      kcalOverrides: [{ personId, dailyKcal: 3500, warningConfirmedFor: 3500 }],
    })

    const response = await plansApi.patch(plan.id, {
      revision: 1,
      kcalOverrides: [{ personId, dailyKcal: 2200 }],
    })

    expect(response.status).toBe(200)
    expect(response.body.participants[0]).toMatchObject({
      dailyKcalOverride: 2200,
      kcalWarningConfirmedFor: null,
    })
    expect(response.body.revision).toBe(2)
  })

  test('clears the override with null', async () => {
    const { plansApi, personId } = await setupPlan()
    const plan = await createPlan(plansApi, [personId], {
      kcalOverrides: [{ personId, dailyKcal: 1500 }],
    })

    const response = await plansApi.patch(plan.id, {
      revision: 1,
      kcalOverrides: [{ personId, dailyKcal: null }],
    })

    expect(response.body.participants[0]).toMatchObject({
      dailyKcalOverride: null,
      effectiveTargets: { dailyKcal: 2000, proteinG: 100 },
    })
  })

  test('refuses an override for a person who is not in the request', async () => {
    const { plansApi, personId } = await setupPlan()

    const response = await plansApi.create({
      ...planDefaults,
      participantIds: [],
      extraPortions: 1,
      kcalOverrides: [{ personId, dailyKcal: 1500 }],
    })

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('PLAN_PARTICIPANT_NOT_IN_PLAN')
  })
})

describe('authorization', () => {
  test('answers 401 without a token on every route', async () => {
    const { server } = await setup()
    const id = randomUUID()
    const anonymous = (method: 'get' | 'post' | 'patch', path: string) =>
      request(server)[method](`/api/v1/plans${path}`).send({})

    const statuses = await Promise.all([
      anonymous('post', ''),
      anonymous('get', ''),
      anonymous('get', `/${id}`),
      anonymous('patch', `/${id}`),
      anonymous('post', `/${id}/archive`),
      anonymous('post', `/${id}/discard`),
    ]).then((responses) => responses.map(({ status }) => status))

    expect(statuses).toEqual([401, 401, 401, 401, 401, 401])
  })

  test('answers 404 for the plan of another account on every route', async () => {
    const { peopleApi, plansApi, otherPlansApi, prisma } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    const responses = [
      await otherPlansApi.get(plan.id),
      await otherPlansApi.patch(plan.id, { revision: 1, label: 'Mine now' }),
      await otherPlansApi.archive(plan.id),
      await otherPlansApi.discard(plan.id, { revision: 1 }),
    ]

    expect(responses.map(({ status }) => status)).toEqual([404, 404, 404, 404])
    expect(responses.map(({ body }) => body.code)).toEqual([
      'PLAN_NOT_FOUND',
      'PLAN_NOT_FOUND',
      'PLAN_NOT_FOUND',
      'PLAN_NOT_FOUND',
    ])
    const stored = await prisma.mealPlan.findUniqueOrThrow({
      where: { id: plan.id },
    })
    expect(stored).toMatchObject({
      label: null,
      status: 'DRAFT',
      currentRevision: 1,
    })
  })

  test('answers 404 for an id that is not a UUID', async () => {
    const { plansApi } = await setup()

    const response = await plansApi.get('not-a-uuid')

    expect(response.status).toBe(404)
    expect(response.body.code).toBe('PLAN_NOT_FOUND')
  })

  test('lists only the plans of the caller and shows nothing of another account', async () => {
    const { peopleApi, plansApi, otherPlansApi } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    const own = await plansApi.list()
    const other = await otherPlansApi.list()

    expect(own.body.items.map(({ id }: { id: string }) => id)).toEqual([
      plan.id,
    ])
    expect(other.status).toBe(200)
    expect(other.body).toEqual({ items: [], nextCursor: null })
  })

  test('refuses to add a person of another account to a plan', async () => {
    const { plansApi, peopleApi, otherPeopleApi } = await setup()
    const own = await createReadyPerson(peopleApi)
    const foreign = await createReadyPerson(otherPeopleApi)
    const plan = await createPlan(plansApi, [own])

    const response = await plansApi.patch(plan.id, {
      revision: 1,
      addParticipantIds: [foreign],
    })

    expect(response.status).toBe(404)
    expect(response.body.code).toBe('PERSON_NOT_FOUND')
  })
})

describe('GET /plans', () => {
  async function createThreePlans() {
    const context = await setup()
    const ids: string[] = []
    for (const label of ['First', 'Second', 'Third']) {
      const response = await context.plansApi.create({
        ...planDefaults,
        participantIds: [],
        extraPortions: 1,
        label,
      })
      ids.push(response.body.id)
    }
    return { ...context, ids }
  }

  test('pages through plans in a stable order without repeats', async () => {
    const { plansApi, ids } = await createThreePlans()

    const firstPage = await plansApi.list('?limit=2')
    const secondPage = await plansApi.list(
      `?limit=2&cursor=${firstPage.body.nextCursor}`,
    )

    const seen = [...firstPage.body.items, ...secondPage.body.items].map(
      ({ id }: { id: string }) => id,
    )
    expect(firstPage.body.items).toHaveLength(2)
    expect(firstPage.body.nextCursor).toEqual(expect.any(String))
    expect(secondPage.body.items).toHaveLength(1)
    expect(secondPage.body.nextCursor).toBeNull()
    expect([...seen].sort()).toEqual([...ids].sort())
    expect(seen).toEqual([...seen].sort().reverse())
    expect((await plansApi.list('?limit=2')).body).toEqual(firstPage.body)
  })

  test('returns compact summaries without snapshots', async () => {
    const { peopleApi, plansApi } = await setup()
    const personId = await createReadyPerson(peopleApi)
    await createPlan(plansApi, [personId])

    const response = await plansApi.list()

    expect(response.body.items[0]).toEqual({
      id: expect.any(String),
      label: null,
      status: 'DRAFT',
      periodStart: '2026-12-07',
      days: 3,
      timezone: 'Europe/Kyiv',
      participantCount: 1,
      mealCount: 0,
      extraPortions: 0,
      revision: 1,
      archivedAt: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    })
  })

  test('counts the chosen meals of a plan and of no other plan', async () => {
    const { peopleApi, plansApi, prisma } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const recipe = await publishPlanningRecipe(prisma, {
      mealType: 'SNACK',
      kcalPerServing: 200,
      ingredients: [{ name: `rice ${randomUUID()}` }],
    })
    const plan = await createPlan(plansApi, [personId], {
      mealTypes: ['SNACK'],
    })
    const untouched = await createPlan(plansApi, [personId])
    await plansApi.selectCandidate(plan.id, {
      revision: 1,
      mealDate: '2026-12-07',
      mealType: 'SNACK',
      candidateId: recipe.id,
    })
    await plansApi.selectCandidate(plan.id, {
      revision: 2,
      mealDate: '2026-12-08',
      mealType: 'SNACK',
      candidateId: recipe.id,
    })

    const list = await plansApi.list('?status=all')
    const detail = await plansApi.get(plan.id)

    const countOf = (id: string) =>
      list.body.items.find((item: { id: string }) => item.id === id).mealCount
    expect([countOf(plan.id), countOf(untouched.id)]).toEqual([2, 0])
    expect(detail.body.mealCount).toBe(2)
  })

  test('hides archived plans by default and finds them with the filter', async () => {
    const { plansApi, ids } = await createThreePlans()
    await plansApi.archive(ids[0] as string)

    const open = await plansApi.list()
    const archived = await plansApi.list('?status=archived')
    const all = await plansApi.list('?status=all')

    expect(open.body.items).toHaveLength(2)
    expect(archived.body.items.map(({ id }: { id: string }) => id)).toEqual([
      ids[0],
    ])
    expect(all.body.items).toHaveLength(3)
  })

  test('lists saved and active plans apart from drafts', async () => {
    const { plansApi, ids } = await createThreePlans()
    const [draftId, savedId, activeId] = ids as [string, string, string]
    await plansApi.patch(savedId, { revision: 1, status: 'SAVED' })
    await plansApi.patch(activeId, { revision: 1, status: 'SAVED' })
    await plansApi.patch(activeId, { revision: 2, status: 'ACTIVE' })

    const saved = await plansApi.list('?status=saved')
    const drafts = await plansApi.list('?status=drafts')

    expect(saved.body.items.map(({ id }: { id: string }) => id)).toEqual([
      activeId,
      savedId,
    ])
    expect(drafts.body.items.map(({ id }: { id: string }) => id)).toEqual([
      draftId,
    ])
  })

  test.each([
    ['a limit of zero', '?limit=0'],
    ['a limit above 100', '?limit=101'],
    ['a cursor that is not a plan id', '?cursor=bm90LWEtdXVpZA'],
    ['an unknown filter', '?status=everything'],
  ])('rejects %s', async (_name, query) => {
    const { plansApi } = await setup()

    const response = await plansApi.list(query)

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('VALIDATION_FAILED')
  })

  test('accepts the largest allowed limit', async () => {
    const { plansApi } = await setup()

    const response = await plansApi.list('?limit=100')

    expect(response.status).toBe(200)
  })
})

describe('PATCH /plans/:id', () => {
  test('raises the revision by exactly one for several changes at once', async () => {
    const { peopleApi, plansApi } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    const response = await plansApi.patch(plan.id, {
      revision: 1,
      label: 'Updated',
      periodStart: '2026-12-14',
      days: 5,
      timezone: 'UTC',
      mealTypes: ['BREAKFAST', 'DINNER'],
      modes: { variety: true },
      extraPortions: 4,
      status: 'SAVED',
    })

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      revision: 2,
      label: 'Updated',
      periodStart: '2026-12-14',
      days: 5,
      timezone: 'UTC',
      mealTypes: ['BREAKFAST', 'DINNER'],
      modes: { variety: true },
      extraPortions: 4,
      status: 'SAVED',
    })
  })

  test('leaves the revision alone when nothing really changes', async () => {
    const { peopleApi, plansApi, prisma } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId], { label: 'Same' })
    const before = await prisma.mealPlan.findUniqueOrThrow({
      where: { id: plan.id },
    })

    const response = await plansApi.patch(plan.id, {
      revision: 1,
      label: 'Same',
      periodStart: '2026-12-07',
      days: 3,
      timezone: 'Europe/Kyiv',
      mealTypes: ['DINNER'],
      modes: {},
      extraPortions: 0,
      status: 'DRAFT',
      removeParticipantIds: [],
      kcalOverrides: [{ personId, dailyKcal: null }],
    })

    const after = await prisma.mealPlan.findUniqueOrThrow({
      where: { id: plan.id },
    })
    expect(response.status).toBe(200)
    expect(response.body.revision).toBe(1)
    expect(after.currentRevision).toBe(1)
    expect(after.updatedAt).toEqual(before.updatedAt)
  })

  test('refuses a stale revision and changes nothing', async () => {
    const { plansApi } = await setup()
    const plan = await createPlan(plansApi, [], { extraPortions: 1 })
    await plansApi.patch(plan.id, { revision: 1, label: 'First edit' })

    const response = await plansApi.patch(plan.id, {
      revision: 1,
      label: 'Second edit',
    })

    expect(response.status).toBe(409)
    expect(response.body).toMatchObject({
      code: 'PLAN_REVISION_CONFLICT',
      details: { currentRevision: 2 },
    })
    expect((await plansApi.get(plan.id)).body.label).toBe('First edit')
  })

  test('clears the label with null', async () => {
    const { plansApi } = await setup()
    const plan = await createPlan(plansApi, [], {
      extraPortions: 1,
      label: 'Temporary',
    })

    const response = await plansApi.patch(plan.id, {
      revision: 1,
      label: null,
    })

    expect(response.body).toMatchObject({ label: null, revision: 2 })
  })

  test.each([
    ['only the revision', { revision: 1 }],
    ['archiving through the status field', { revision: 1, status: 'ARCHIVED' }],
    ['an unknown field', { revision: 1, accountId: randomUUID() }],
    ['a missing revision', { label: 'No revision' }],
    ['a zero revision', { revision: 0, label: 'Zero' }],
  ])('rejects %s', async (_name, body) => {
    const { plansApi } = await setup()
    const plan = await createPlan(plansApi, [], { extraPortions: 1 })

    const response = await plansApi.patch(plan.id, body)

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('VALIDATION_FAILED')
  })

  describe('participants', () => {
    test('adds a person with fresh snapshots and raises the revision once', async () => {
      const { peopleApi, plansApi } = await setup()
      const first = await createReadyPerson(peopleApi, manualGoal, 'First')
      const second = await createReadyPerson(
        peopleApi,
        { mode: 'MANUAL', dailyKcal: 1800 },
        'Second',
      )
      const plan = await createPlan(plansApi, [first])

      const response = await plansApi.patch(plan.id, {
        revision: 1,
        addParticipantIds: [second],
        kcalOverrides: [{ personId: second, dailyKcal: 1600 }],
      })

      expect(response.status).toBe(200)
      expect(response.body.revision).toBe(2)
      expect(response.body.participantCount).toBe(2)
      expect(
        response.body.participants.find(
          ({ personId }: { personId: string }) => personId === second,
        ),
      ).toMatchObject({
        goal: { dailyKcal: 1800 },
        dailyKcalOverride: 1600,
      })
    })

    test('removes a person', async () => {
      const { peopleApi, plansApi } = await setup()
      const first = await createReadyPerson(peopleApi)
      const second = await createReadyPerson(peopleApi)
      const plan = await createPlan(plansApi, [first, second])

      const response = await plansApi.patch(plan.id, {
        revision: 1,
        removeParticipantIds: [second],
      })

      expect(response.body.revision).toBe(2)
      expect(
        response.body.participants.map(
          ({ personId }: { personId: string }) => personId,
        ),
      ).toEqual([first])
    })

    test('refuses to remove the last participant when no extra portion remains', async () => {
      const { peopleApi, plansApi } = await setup()
      const personId = await createReadyPerson(peopleApi)
      const plan = await createPlan(plansApi, [personId])

      const response = await plansApi.patch(plan.id, {
        revision: 1,
        removeParticipantIds: [personId],
      })

      expect(response.status).toBe(422)
      expect(response.body.code).toBe('PLAN_HAS_NO_PORTIONS')
      expect((await plansApi.get(plan.id)).body.participantCount).toBe(1)
    })

    test('allows removing the last participant when extra portions remain', async () => {
      const { peopleApi, plansApi } = await setup()
      const personId = await createReadyPerson(peopleApi)
      const plan = await createPlan(plansApi, [personId], {
        extraPortions: 1,
      })

      const response = await plansApi.patch(plan.id, {
        revision: 1,
        removeParticipantIds: [personId],
      })

      expect(response.status).toBe(200)
      expect(response.body.participantCount).toBe(0)
    })

    test('refuses macro fit without participants and the removal that would leave it so', async () => {
      const { peopleApi, plansApi } = await setup()
      const personId = await createReadyPerson(peopleApi)
      const empty = await createPlan(plansApi, [], { extraPortions: 1 })
      const fitted = await createPlan(plansApi, [personId], {
        extraPortions: 1,
        modes: { macroFit: true },
      })

      const enable = await plansApi.patch(empty.id, {
        revision: 1,
        modes: { macroFit: true },
      })
      const remove = await plansApi.patch(fitted.id, {
        revision: 1,
        removeParticipantIds: [personId],
      })

      expect(enable.body.code).toBe('PLAN_MODE_REQUIRES_PARTICIPANTS')
      expect(remove.body.code).toBe('PLAN_MODE_REQUIRES_PARTICIPANTS')
    })

    test('refuses a person who is not ready or archived', async () => {
      const { peopleApi, plansApi } = await setup()
      const plan = await createPlan(plansApi, [], { extraPortions: 1 })
      const bare = await createBarePerson(peopleApi)
      const archived = await createReadyPerson(peopleApi)
      await peopleApi.archive(archived)

      const notReady = await plansApi.patch(plan.id, {
        revision: 1,
        addParticipantIds: [bare],
      })
      const archivedPerson = await plansApi.patch(plan.id, {
        revision: 1,
        addParticipantIds: [archived],
      })

      expect(notReady.body.code).toBe('PERSON_NOT_READY')
      expect(archivedPerson.body.code).toBe('PERSON_ARCHIVED')
      expect((await plansApi.get(plan.id)).body.revision).toBe(1)
    })

    test('refuses a thirteenth participant', async () => {
      const { plansApi, prisma, user } = await setup()
      const ids: string[] = []
      for (let index = 0; index < 13; index += 1) {
        const person = await prisma.personProfile.create({
          data: {
            accountId: user.accountId,
            name: `P${index}`,
            dateOfBirth: new Date(birthDateForAge(30)),
            allergyStatus: 'NONE',
            allergyStatusAt: new Date(),
            goal: {
              create: {
                mode: 'MANUAL',
                goalType: 'CUSTOM',
                dailyKcal: 2000,
                confirmedAt: new Date(),
              },
            },
          },
        })
        ids.push(person.id)
      }
      const plan = await createPlan(plansApi, ids.slice(0, 12))

      const response = await plansApi.patch(plan.id, {
        revision: 1,
        addParticipantIds: [ids[12] as string],
      })

      expect(response.status).toBe(422)
      expect(response.body.code).toBe('PLAN_PARTICIPANT_LIMIT_REACHED')
    })

    test.each([
      ['add and remove of one person', 'PLAN_PARTICIPANT_OPERATIONS_CONFLICT'],
      ['remove of a person outside the plan', 'PLAN_PARTICIPANT_NOT_IN_PLAN'],
    ])('refuses %s', async (name, code) => {
      const { peopleApi, plansApi } = await setup()
      const inside = await createReadyPerson(peopleApi)
      const outside = await createReadyPerson(peopleApi)
      const plan = await createPlan(plansApi, [inside])
      const body =
        name === 'add and remove of one person'
          ? { addParticipantIds: [outside], removeParticipantIds: [outside] }
          : { removeParticipantIds: [outside] }

      const response = await plansApi.patch(plan.id, { revision: 1, ...body })

      expect(response.status).toBe(422)
      expect(response.body.code).toBe(code)
    })
  })

  describe('status', () => {
    test('moves forward and raises the revision each time', async () => {
      const { plansApi } = await setup()
      const plan = await createPlan(plansApi, [], { extraPortions: 1 })

      const saved = await plansApi.patch(plan.id, {
        revision: 1,
        status: 'SAVED',
      })
      const active = await plansApi.patch(plan.id, {
        revision: 2,
        status: 'ACTIVE',
      })

      expect(saved.body).toMatchObject({ status: 'SAVED', revision: 2 })
      expect(active.body).toMatchObject({ status: 'ACTIVE', revision: 3 })
    })

    test('refuses a move backward and a skip', async () => {
      const { plansApi } = await setup()
      const plan = await createPlan(plansApi, [], { extraPortions: 1 })

      const skip = await plansApi.patch(plan.id, {
        revision: 1,
        status: 'ACTIVE',
      })
      await plansApi.patch(plan.id, { revision: 1, status: 'SAVED' })
      const back = await plansApi.patch(plan.id, {
        revision: 2,
        status: 'DRAFT',
      })

      expect(skip.body.code).toBe('PLAN_STATUS_TRANSITION_INVALID')
      expect(back.body.code).toBe('PLAN_STATUS_TRANSITION_INVALID')
      expect(back.status).toBe(409)
    })

    test('does not limit the number of active plans', async () => {
      const { plansApi } = await setup()
      for (let index = 0; index < 3; index += 1) {
        const plan = await createPlan(plansApi, [], { extraPortions: 1 })
        await plansApi.patch(plan.id, { revision: 1, status: 'SAVED' })
        const active = await plansApi.patch(plan.id, {
          revision: 2,
          status: 'ACTIVE',
        })
        expect(active.status).toBe(200)
      }
    })

    test('accepts a date in the past', async () => {
      const { plansApi } = await setup()

      const response = await plansApi.create({
        ...planDefaults,
        periodStart: '2020-01-01',
        participantIds: [],
        extraPortions: 1,
      })

      expect(response.status).toBe(201)
    })
  })
})

describe('POST /plans/:id/archive', () => {
  test('archives, raises the revision once and is idempotent afterwards', async () => {
    const { plansApi } = await setup()
    const plan = await createPlan(plansApi, [], { extraPortions: 1 })

    const first = await plansApi.archive(plan.id)
    const second = await plansApi.archive(plan.id)

    expect(first.status).toBe(200)
    expect(first.body).toMatchObject({ status: 'ARCHIVED', revision: 2 })
    expect(first.body.archivedAt).toEqual(expect.any(String))
    expect(second.status).toBe(200)
    expect(second.body.revision).toBe(2)
    expect(second.body.archivedAt).toBe(first.body.archivedAt)
  })

  test('is terminal: an archived plan cannot be patched in any way', async () => {
    const { peopleApi, plansApi } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [], { extraPortions: 1 })
    await plansApi.archive(plan.id)

    const responses = [
      await plansApi.patch(plan.id, { revision: 2, label: 'Late' }),
      await plansApi.patch(plan.id, { revision: 2, status: 'ACTIVE' }),
      await plansApi.patch(plan.id, {
        revision: 2,
        addParticipantIds: [personId],
      }),
      await plansApi.patch(plan.id, { revision: 1, label: 'Stale' }),
    ]

    expect(responses.map(({ status }) => status)).toEqual([409, 409, 409, 409])
    expect(responses.map(({ body }) => body.code)).toEqual([
      'PLAN_ARCHIVED',
      'PLAN_ARCHIVED',
      'PLAN_ARCHIVED',
      'PLAN_ARCHIVED',
    ])
  })

  test('archives a plan that is already saved or active', async () => {
    const { plansApi } = await setup()
    const plan = await createPlan(plansApi, [], { extraPortions: 1 })
    await plansApi.patch(plan.id, { revision: 1, status: 'SAVED' })
    await plansApi.patch(plan.id, { revision: 2, status: 'ACTIVE' })

    const response = await plansApi.archive(plan.id)

    expect(response.body).toMatchObject({ status: 'ARCHIVED', revision: 4 })
  })
})

describe('POST /plans/:id/discard', () => {
  test('archives a draft at its revision', async () => {
    const { plansApi } = await setup()
    const plan = await createPlan(plansApi, [], { extraPortions: 1 })

    const response = await plansApi.discard(plan.id, { revision: 1 })

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ status: 'ARCHIVED', revision: 2 })
    expect(response.body.archivedAt).toEqual(expect.any(String))
  })

  test('keeps a draft that changed since it was read', async () => {
    const { plansApi } = await setup()
    const plan = await createPlan(plansApi, [], { extraPortions: 1 })
    await plansApi.patch(plan.id, { revision: 1, label: 'Changed' })

    const response = await plansApi.discard(plan.id, { revision: 1 })

    expect(response.status).toBe(409)
    expect(response.body).toMatchObject({
      code: 'PLAN_REVISION_CONFLICT',
      details: { currentRevision: 2 },
    })
    expect((await plansApi.get(plan.id)).body.status).toBe('DRAFT')
  })

  test('refuses a plan that is no longer a draft and leaves it as it is', async () => {
    const { plansApi } = await setup()
    const saved = await createPlan(plansApi, [], { extraPortions: 1 })
    await plansApi.patch(saved.id, { revision: 1, status: 'SAVED' })
    const archived = await createPlan(plansApi, [], { extraPortions: 1 })
    await plansApi.archive(archived.id)

    const responses = [
      await plansApi.discard(saved.id, { revision: 2 }),
      await plansApi.discard(archived.id, { revision: 2 }),
    ]

    expect(responses.map(({ status }) => status)).toEqual([409, 409])
    expect(responses.map(({ body }) => body.details)).toEqual([
      { status: 'SAVED' },
      { status: 'ARCHIVED' },
    ])
    expect(responses.map(({ body }) => body.code)).toEqual([
      'PLAN_NOT_DRAFT',
      'PLAN_NOT_DRAFT',
    ])
    expect((await plansApi.get(saved.id)).body).toMatchObject({
      status: 'SAVED',
      revision: 2,
    })
  })

  test.each([
    ['no revision', {}],
    ['a revision of zero', { revision: 0 }],
    ['an unknown field', { revision: 1, status: 'ARCHIVED' }],
  ])('rejects %s', async (_name, body) => {
    const { plansApi } = await setup()
    const plan = await createPlan(plansApi, [], { extraPortions: 1 })

    const response = await plansApi.discard(plan.id, body)

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('VALIDATION_FAILED')
  })
})

describe('DELETE /people/:id with plans', () => {
  test('is refused with the ids of the plans that are not archived', async () => {
    const { peopleApi, plansApi } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const draft = await createPlan(plansApi, [personId])
    const saved = await createPlan(plansApi, [personId])
    await plansApi.patch(saved.id, { revision: 1, status: 'SAVED' })
    const archived = await createPlan(plansApi, [personId])
    await plansApi.archive(archived.id)

    const response = await peopleApi.remove(personId)

    expect(response.status).toBe(409)
    expect(response.body.code).toBe('PERSON_IN_ACTIVE_PLANS')
    expect(response.body.details.planIds).toEqual([draft.id, saved.id].sort())
    expect((await peopleApi.get(personId)).status).toBe(200)
  })

  test('removes the person and the snapshots of archived plans only', async () => {
    const { peopleApi, plansApi, prisma } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId], { extraPortions: 1 })
    await plansApi.archive(plan.id)

    const response = await peopleApi.remove(personId)

    expect(response.status).toBe(204)
    expect(
      await prisma.planParticipant.count({ where: { planId: plan.id } }),
    ).toBe(0)
    const archived = await plansApi.get(plan.id)
    expect(archived.status).toBe(200)
    expect(archived.body).toMatchObject({
      status: 'ARCHIVED',
      participantCount: 0,
      revision: 2,
    })
  })

  test('is allowed again after the person is removed from the plan', async () => {
    const { peopleApi, plansApi } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId], { extraPortions: 1 })
    await plansApi.patch(plan.id, {
      revision: 1,
      removeParticipantIds: [personId],
    })

    const response = await peopleApi.remove(personId)

    expect(response.status).toBe(204)
  })

  test('still answers 404 for the person of another account', async () => {
    const { otherPeopleApi, peopleApi } = await setup()
    const foreign = await createReadyPerson(otherPeopleApi)

    const response = await peopleApi.remove(foreign)

    expect(response.status).toBe(404)
  })
})

describe('soft archive of a person', () => {
  test('does not block, keeps the snapshot and cannot join a new plan', async () => {
    const { peopleApi, plansApi } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId])

    const archive = await peopleApi.archive(personId)
    const stored = await plansApi.get(plan.id)
    const later = await plansApi.create({
      ...planDefaults,
      participantIds: [personId],
    })

    expect(archive.status).toBe(200)
    expect(stored.body.participants[0]).toMatchObject({
      personId,
      goal: { dailyKcal: 2000 },
    })
    expect(later.body.code).toBe('PERSON_ARCHIVED')
  })
})

describe('concurrency', () => {
  function holdAccountLock(people: PeopleService, accountId: string) {
    let release = () => {}
    let markEntered = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const entered = new Promise<void>((resolve) => {
      markEntered = resolve
    })
    const holder = people.withAccountLock(accountId, async () => {
      markEntered()
      await gate
    })
    return { entered, release, holder }
  }

  async function settled<T>(promise: Promise<T>, milliseconds: number) {
    const marker = Symbol('pending')
    const outcome = await Promise.race([
      promise,
      new Promise<symbol>((resolve) =>
        setTimeout(() => resolve(marker), milliseconds),
      ),
    ])
    return outcome !== marker
  }

  test('requests wait for the account lock instead of running beside it', async () => {
    const { people, peopleApi, plansApi, user } = await setup()
    const personId = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [personId], { extraPortions: 1 })
    const lock = holdAccountLock(people, user.accountId)
    await lock.entered

    const patch = plansApi
      .patch(plan.id, { revision: 1, label: 'Waits' })
      .then((response) => response)
    const remove = peopleApi.remove(personId).then((response) => response)
    const patchDone = await settled(patch, 400)
    const removeDone = await settled(remove, 100)
    lock.release()
    await lock.holder

    expect(patchDone).toBe(false)
    expect(removeDone).toBe(false)
    const responses = [await patch, await remove]
    expect(responses.map(({ status }) => status)).toEqual([200, 409])
  })

  test('adding a person and deleting that person never leave a dangling plan', async () => {
    const { people, peopleApi, plansApi, prisma, user } = await setup()
    const first = await createReadyPerson(peopleApi)
    const candidate = await createReadyPerson(peopleApi)
    const plan = await createPlan(plansApi, [first])
    const lock = holdAccountLock(people, user.accountId)
    await lock.entered

    const add = plansApi.patch(plan.id, {
      revision: 1,
      addParticipantIds: [candidate],
    })
    const remove = peopleApi.remove(candidate)
    const both = Promise.all([add.then((r) => r), remove.then((r) => r)])
    await new Promise((resolve) => setTimeout(resolve, 300))
    lock.release()
    await lock.holder
    const [added, removed] = await both

    const stillThere = await prisma.personProfile.count({
      where: { id: candidate },
    })
    const inPlan = await prisma.planParticipant.count({
      where: { planId: plan.id, personId: candidate },
    })
    expect([[added.status, removed.status, stillThere, inPlan]]).toSatisfy(
      ([outcome]) =>
        [
          [200, 409, 1, 1],
          [404, 204, 0, 0],
        ].some((allowed) => allowed.join() === outcome?.join()),
    )
  })

  test('two patches with the same revision: one wins, one gets 409', async () => {
    const { plansApi, prisma } = await setup()
    const plan = await createPlan(plansApi, [], { extraPortions: 1 })

    const [first, second] = await Promise.all([
      plansApi.patch(plan.id, { revision: 1, label: 'A' }),
      plansApi.patch(plan.id, { revision: 1, label: 'B' }),
    ])

    expect([first.status, second.status].sort()).toEqual([200, 409])
    const stored = await prisma.mealPlan.findUniqueOrThrow({
      where: { id: plan.id },
    })
    expect(stored.currentRevision).toBe(2)
    const winner = first.status === 200 ? 'A' : 'B'
    expect(stored.label).toBe(winner)
  })

  test('a patch and an archive never lose a revision', async () => {
    const { plansApi, prisma } = await setup()
    const plan = await createPlan(plansApi, [], { extraPortions: 1 })

    const [patched, archived] = await Promise.all([
      plansApi.patch(plan.id, { revision: 1, label: 'Racing' }),
      plansApi.archive(plan.id),
    ])

    const stored = await prisma.mealPlan.findUniqueOrThrow({
      where: { id: plan.id },
    })
    expect(archived.status).toBe(200)
    expect(stored.status).toBe('ARCHIVED')
    expect(
      [[patched.status, stored.currentRevision, stored.label]].map(String),
    ).toSatisfy(([outcome]) =>
      ['200,3,Racing', '409,2,'].includes(outcome as string),
    )
  })

  test('two archives raise the revision once', async () => {
    const { plansApi, prisma } = await setup()
    const plan = await createPlan(plansApi, [], { extraPortions: 1 })

    const responses = await Promise.all([
      plansApi.archive(plan.id),
      plansApi.archive(plan.id),
    ])

    expect(responses.map(({ status }) => status)).toEqual([200, 200])
    const stored = await prisma.mealPlan.findUniqueOrThrow({
      where: { id: plan.id },
    })
    expect(stored.currentRevision).toBe(2)
  })
})

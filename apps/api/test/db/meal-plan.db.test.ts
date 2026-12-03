import { randomUUID } from 'node:crypto'

import { describe, expect, test } from 'vitest'

import {
  Prisma,
  type PlanStatus,
  type PrismaClient,
} from '../../src/generated/prisma/client.js'
import {
  createCatalogClient,
  isStillWaiting,
  openTransaction,
} from '../support/catalog.js'

const VALID_CONFIG = {
  schemaVersion: 1,
  mealTypes: ['DINNER'],
  modes: { quickMinutes: 30 },
} satisfies Prisma.InputJsonObject

const GOAL_SNAPSHOT = {
  dailyKcal: 2000,
  proteinG: 120,
  fatG: 70,
  carbsG: 220,
  revision: 3,
} satisfies Prisma.InputJsonObject

const RESTRICTIONS_SNAPSHOT = {
  allergyStatus: 'HAS_ALLERGIES',
  allergies: [{ code: 'PEANUT' }],
  exclusions: [],
} satisfies Prisma.InputJsonObject

const PREFERENCES_SNAPSHOT = { items: [] } satisfies Prisma.InputJsonObject

async function createAccount(prisma: PrismaClient) {
  return prisma.account.create({
    data: { externalAuthSubject: `test-${randomUUID()}` },
  })
}

async function createPerson(prisma: PrismaClient, accountId: string) {
  return prisma.personProfile.create({
    data: {
      accountId,
      name: 'Test person',
      dateOfBirth: new Date('1990-01-01'),
    },
  })
}

async function createPlan(
  prisma: PrismaClient,
  accountId: string,
  overrides: Partial<Prisma.MealPlanUncheckedCreateInput> = {},
) {
  return prisma.mealPlan.create({
    data: {
      accountId,
      periodStartDate: new Date('2026-12-05'),
      periodDays: 3,
      timezone: 'Europe/Berlin',
      config: VALID_CONFIG,
      ...overrides,
    },
  })
}

async function addParticipant(
  prisma: PrismaClient,
  planId: string,
  personId: string,
  accountId: string,
  overrides: Partial<Prisma.PlanParticipantUncheckedCreateInput> = {},
) {
  return prisma.planParticipant.create({
    data: {
      planId,
      personId,
      accountId,
      goalSnapshot: GOAL_SNAPSHOT,
      restrictionsSnapshot: RESTRICTIONS_SNAPSHOT,
      preferencesSnapshot: PREFERENCES_SNAPSHOT,
      ...overrides,
    },
  })
}

async function world() {
  const prisma = createCatalogClient()
  const account = await createAccount(prisma)
  const person = await createPerson(prisma, account.id)
  const plan = await createPlan(prisma, account.id)
  return { prisma, account, person, plan }
}

const PATH_TO: Record<PlanStatus, PlanStatus[]> = {
  DRAFT: [],
  SAVED: ['SAVED'],
  ACTIVE: ['SAVED', 'ACTIVE'],
  ARCHIVED: ['ARCHIVED'],
}

async function moveTo(
  prisma: PrismaClient,
  planId: string,
  status: PlanStatus,
) {
  for (const step of PATH_TO[status]) {
    await prisma.mealPlan.update({
      where: { id: planId },
      data: {
        status: step,
        archivedAt: step === 'ARCHIVED' ? new Date() : null,
      },
    })
  }
}

describe('a meal plan', () => {
  test('is stored as a draft with defaults and a plain calendar date', async () => {
    const { prisma, plan } = await world()

    const stored = await prisma.mealPlan.findUniqueOrThrow({
      where: { id: plan.id },
    })

    expect(stored.status).toBe('DRAFT')
    expect(stored.extraPortions).toBe(0)
    expect(stored.currentRevision).toBe(1)
    expect(stored.archivedAt).toBeNull()
    expect(stored.periodStartDate.toISOString()).toBe(
      '2026-12-05T00:00:00.000Z',
    )
  })

  test.each([
    ['one day', { periodDays: 1 }],
    ['seven days', { periodDays: 7 }],
    ['no extra portions', { extraPortions: 0 }],
    ['twenty extra portions', { extraPortions: 20 }],
    ['a label of 80 characters', { label: 'a'.repeat(80) }],
    [
      'a configuration with a later schema version',
      { config: { schemaVersion: 2 } },
    ],
  ])('accepts %s', async (_name, overrides) => {
    const { prisma, account } = await world()

    const plan = await createPlan(prisma, account.id, overrides)

    expect(plan.id).toBeTruthy()
  })

  test.each<[string, Partial<Prisma.MealPlanUncheckedCreateInput>, string]>([
    ['zero days', { periodDays: 0 }, 'meal_plan_period_days_range'],
    ['eight days', { periodDays: 8 }, 'meal_plan_period_days_range'],
    [
      'a negative number of extra portions',
      { extraPortions: -1 },
      'meal_plan_extra_portions_range',
    ],
    [
      'twenty-one extra portions',
      { extraPortions: 21 },
      'meal_plan_extra_portions_range',
    ],
    ['an empty label', { label: '  ' }, 'meal_plan_label_length'],
    [
      'a label of 81 characters',
      { label: 'a'.repeat(81) },
      'meal_plan_label_length',
    ],
    ['an empty timezone', { timezone: ' ' }, 'meal_plan_timezone_not_empty'],
    ['revision zero', { currentRevision: 0 }, 'meal_plan_revision_positive'],
    [
      'a configuration without a schema version',
      { config: { mealTypes: [] } },
      'meal_plan_config_object',
    ],
    [
      'a configuration with schema version zero',
      { config: { schemaVersion: 0 } },
      'meal_plan_config_object',
    ],
    [
      'a configuration with a text schema version',
      { config: { schemaVersion: 'one' } },
      'meal_plan_config_object',
    ],
    [
      'a configuration that is a list',
      { config: [] },
      'meal_plan_config_object',
    ],
    [
      'a configuration with a schema version written as text',
      { config: { schemaVersion: '1' } },
      'meal_plan_config_object',
    ],
    [
      'a configuration with a huge schema version',
      { config: { schemaVersion: 1000000 } },
      'meal_plan_config_object',
    ],
    [
      'a label of tabs and newlines',
      { label: '\t\n' },
      'meal_plan_label_length',
    ],
    ['a timezone of tabs', { timezone: '\t' }, 'meal_plan_timezone_not_empty'],
    [
      'an archive date on a draft',
      { archivedAt: new Date() },
      'meal_plan_archived_at',
    ],
    [
      'an archived plan without an archive date',
      { status: 'ARCHIVED' },
      'meal_plan_archived_at',
    ],
  ])('refuses %s', async (_name, overrides, constraint) => {
    const { prisma, account } = await world()

    await expect(createPlan(prisma, account.id, overrides)).rejects.toThrow(
      new RegExp(constraint),
    )
  })

  test('refuses a change of its id or of its owner', async () => {
    const { prisma, account, plan } = await world()
    const other = await createAccount(prisma)

    await expect(
      prisma.mealPlan.update({
        where: { id: plan.id },
        data: { accountId: other.id },
      }),
    ).rejects.toThrow(/id and the owner of a meal plan cannot change/)
    await expect(
      prisma.mealPlan.update({
        where: { id: plan.id },
        data: { id: randomUUID() },
      }),
    ).rejects.toThrow(/id and the owner of a meal plan cannot change/)
    expect(
      (await prisma.mealPlan.findUniqueOrThrow({ where: { id: plan.id } }))
        .accountId,
    ).toBe(account.id)
  })

  test('has the indexes that the plan queries and the isolation keys need', async () => {
    const { prisma } = await world()

    const rows = await prisma.$queryRaw<
      { indexname: string; indexdef: string }[]
    >`
      SELECT indexname, indexdef FROM pg_indexes
      WHERE schemaname = current_schema()
        AND tablename IN ('meal_plan', 'plan_participant', 'person_profile')
    `
    const isUnique = (name: string) =>
      rows
        .find(({ indexname }) => indexname === name)
        ?.indexdef.startsWith('CREATE UNIQUE')

    expect(rows.map(({ indexname }) => indexname)).toEqual(
      expect.arrayContaining([
        'meal_plan_accountId_status_periodStartDate_idx',
        'plan_participant_personId_idx',
      ]),
    )
    expect(isUnique('meal_plan_id_accountId_key')).toBe(true)
    expect(isUnique('person_profile_id_accountId_key')).toBe(true)
  })
})

describe('the life of a meal plan', () => {
  test.each<[PlanStatus, PlanStatus]>([
    ['DRAFT', 'SAVED'],
    ['SAVED', 'ACTIVE'],
    ['ACTIVE', 'ARCHIVED'],
    ['DRAFT', 'ARCHIVED'],
    ['SAVED', 'ARCHIVED'],
  ])('moves from %s to %s', async (from, to) => {
    const { prisma, plan } = await world()
    await moveTo(prisma, plan.id, from)

    const moved = await prisma.mealPlan.update({
      where: { id: plan.id },
      data: { status: to, archivedAt: to === 'ARCHIVED' ? new Date() : null },
    })

    expect(moved.status).toBe(to)
  })

  test.each<[PlanStatus, PlanStatus]>([
    ['DRAFT', 'ACTIVE'],
    ['SAVED', 'DRAFT'],
    ['ACTIVE', 'SAVED'],
    ['ACTIVE', 'DRAFT'],
    ['ARCHIVED', 'DRAFT'],
    ['ARCHIVED', 'SAVED'],
    ['ARCHIVED', 'ACTIVE'],
  ])('refuses the move from %s to %s', async (from, to) => {
    const { prisma, plan } = await world()
    await moveTo(prisma, plan.id, from)

    await expect(
      prisma.mealPlan.update({
        where: { id: plan.id },
        data: { status: to, archivedAt: null },
      }),
    ).rejects.toThrow(/cannot move from/)
  })

  test('allows more than one active plan for an account', async () => {
    const { prisma, account, plan } = await world()
    const second = await createPlan(prisma, account.id)

    await moveTo(prisma, plan.id, 'ACTIVE')
    await moveTo(prisma, second.id, 'ACTIVE')

    expect(
      await prisma.mealPlan.count({
        where: { accountId: account.id, status: 'ACTIVE' },
      }),
    ).toBe(2)
  })
})

describe('a plan participant', () => {
  test('keeps the snapshots it was created with', async () => {
    const { prisma, account, person, plan } = await world()

    const participant = await addParticipant(
      prisma,
      plan.id,
      person.id,
      account.id,
    )

    expect(participant.goalSnapshot).toEqual(GOAL_SNAPSHOT)
    expect(participant.restrictionsSnapshot).toEqual(RESTRICTIONS_SNAPSHOT)
    expect(participant.snapshotSchemaVersion).toBe(1)
    expect(participant.dailyKcalOverride).toBeNull()
  })

  test('cannot be added twice to one plan', async () => {
    const { prisma, account, person, plan } = await world()
    await addParticipant(prisma, plan.id, person.id, account.id)

    await expect(
      addParticipant(prisma, plan.id, person.id, account.id),
    ).rejects.toMatchObject({ code: 'P2002' })
  })

  test('cannot be a person of another account', async () => {
    const { prisma, account, plan } = await world()
    const other = await createAccount(prisma)
    const stranger = await createPerson(prisma, other.id)

    await expect(
      addParticipant(prisma, plan.id, stranger.id, account.id),
    ).rejects.toMatchObject({ code: 'P2003' })
    await expect(
      addParticipant(prisma, plan.id, stranger.id, other.id),
    ).rejects.toMatchObject({ code: 'P2003' })
  })

  test('cannot join a plan of another account', async () => {
    const { prisma, account, person } = await world()
    const other = await createAccount(prisma)
    const foreignPlan = await createPlan(prisma, other.id)

    await expect(
      addParticipant(prisma, foreignPlan.id, person.id, account.id),
    ).rejects.toMatchObject({ code: 'P2003' })
  })

  test.each<
    [string, Partial<Prisma.PlanParticipantUncheckedCreateInput>, string]
  >([
    [
      'snapshot version zero',
      { snapshotSchemaVersion: 0 },
      'plan_participant_snapshot_version_positive',
    ],
    [
      'a goal snapshot that is a list',
      { goalSnapshot: [] },
      'plan_participant_snapshots_are_objects',
    ],
    [
      'a restrictions snapshot that is text',
      { restrictionsSnapshot: 'none' },
      'plan_participant_snapshots_are_objects',
    ],
    [
      'a preferences snapshot that is a number',
      { preferencesSnapshot: 1 },
      'plan_participant_snapshots_are_objects',
    ],
    [
      'an override of 799 kcal',
      { dailyKcalOverride: 799 },
      'plan_participant_override_minimum',
    ],
    [
      'an override of zero',
      { dailyKcalOverride: 0 },
      'plan_participant_override_minimum',
    ],
    [
      'a confirmation for another value',
      { dailyKcalOverride: 3500, kcalWarningConfirmedFor: 3400 },
      'plan_participant_override_confirmation',
    ],
    [
      'a confirmation without an override',
      { kcalWarningConfirmedFor: 3500 },
      'plan_participant_override_confirmation',
    ],
  ])('refuses %s', async (_name, overrides, constraint) => {
    const { prisma, account, person, plan } = await world()

    await expect(
      addParticipant(prisma, plan.id, person.id, account.id, overrides),
    ).rejects.toThrow(new RegExp(constraint))
  })

  test.each([
    ['the lowest override', { dailyKcalOverride: 800 }],
    ['a high override that has no upper bound', { dailyKcalOverride: 9000 }],
    [
      'a confirmed override',
      { dailyKcalOverride: 3500, kcalWarningConfirmedFor: 3500 },
    ],
  ])('accepts %s', async (_name, overrides) => {
    const { prisma, account, person, plan } = await world()

    const participant = await addParticipant(
      prisma,
      plan.id,
      person.id,
      account.id,
      overrides,
    )

    expect(participant.dailyKcalOverride).toBe(overrides.dailyKcalOverride)
  })

  test('can change its calorie override and the confirmation', async () => {
    const { prisma, account, person, plan } = await world()
    await addParticipant(prisma, plan.id, person.id, account.id, {
      dailyKcalOverride: 3500,
      kcalWarningConfirmedFor: 3500,
    })

    const updated = await prisma.planParticipant.update({
      where: { planId_personId: { planId: plan.id, personId: person.id } },
      data: { dailyKcalOverride: 2400, kcalWarningConfirmedFor: null },
    })

    expect(updated.dailyKcalOverride).toBe(2400)
  })

  test.each<[string, Prisma.PlanParticipantUncheckedUpdateInput]>([
    ['the goal snapshot', { goalSnapshot: { dailyKcal: 1500 } }],
    ['the restrictions snapshot', { restrictionsSnapshot: { allergies: [] } }],
    ['the preferences snapshot', { preferencesSnapshot: { items: [1] } }],
    ['the snapshot version', { snapshotSchemaVersion: 2 }],
    ['the selection time', { selectedAt: new Date('2020-01-01') }],
  ])('keeps %s unchangeable', async (_name, data) => {
    const { prisma, account, person, plan } = await world()
    await addParticipant(prisma, plan.id, person.id, account.id)

    await expect(
      prisma.planParticipant.update({
        where: { planId_personId: { planId: plan.id, personId: person.id } },
        data,
      }),
    ).rejects.toThrow(
      /identity and the snapshots of a plan participant cannot change/,
    )
  })

  test('cannot be moved to another person or plan', async () => {
    const { prisma, account, person, plan } = await world()
    const second = await createPerson(prisma, account.id)
    const secondPlan = await createPlan(prisma, account.id)
    await addParticipant(prisma, plan.id, person.id, account.id)

    await expect(
      prisma.planParticipant.update({
        where: { planId_personId: { planId: plan.id, personId: person.id } },
        data: { personId: second.id },
      }),
    ).rejects.toThrow(/cannot change/)
    await expect(
      prisma.planParticipant.update({
        where: { planId_personId: { planId: plan.id, personId: person.id } },
        data: { planId: secondPlan.id },
      }),
    ).rejects.toThrow(/cannot change/)
  })

  test('cannot be added to or changed in an archived plan, and stays readable', async () => {
    const { prisma, account, person, plan } = await world()
    const second = await createPerson(prisma, account.id)
    await addParticipant(prisma, plan.id, person.id, account.id)
    await moveTo(prisma, plan.id, 'ARCHIVED')

    await expect(
      addParticipant(prisma, plan.id, second.id, account.id),
    ).rejects.toThrow(/archived meal plan/)
    await expect(
      prisma.planParticipant.update({
        where: { planId_personId: { planId: plan.id, personId: person.id } },
        data: { dailyKcalOverride: 2000 },
      }),
    ).rejects.toThrow(/archived meal plan/)
    expect(
      await prisma.planParticipant.count({ where: { planId: plan.id } }),
    ).toBe(1)
  })
})

describe('deleting data that a plan refers to', () => {
  test('deleting a person removes the participant rows and leaves the plan, even an archived one', async () => {
    const { prisma, account, person, plan } = await world()
    const archived = await createPlan(prisma, account.id)
    await addParticipant(prisma, plan.id, person.id, account.id)
    await addParticipant(prisma, archived.id, person.id, account.id)
    await moveTo(prisma, archived.id, 'ARCHIVED')

    await prisma.personProfile.delete({ where: { id: person.id } })

    expect(
      await prisma.planParticipant.count({ where: { personId: person.id } }),
    ).toBe(0)
    expect(
      await prisma.mealPlan.count({
        where: { id: { in: [plan.id, archived.id] } },
      }),
    ).toBe(2)
  })

  test('deleting a plan removes its participants and keeps the person', async () => {
    const { prisma, account, person, plan } = await world()
    await addParticipant(prisma, plan.id, person.id, account.id)

    await prisma.mealPlan.delete({ where: { id: plan.id } })

    expect(
      await prisma.planParticipant.count({ where: { planId: plan.id } }),
    ).toBe(0)
    expect(await prisma.personProfile.count({ where: { id: person.id } })).toBe(
      1,
    )
  })

  test('deleting an account removes its plans and participants', async () => {
    const { prisma, account, person, plan } = await world()
    await addParticipant(prisma, plan.id, person.id, account.id)

    await prisma.account.delete({ where: { id: account.id } })

    expect(
      await prisma.mealPlan.count({ where: { accountId: account.id } }),
    ).toBe(0)
    expect(
      await prisma.planParticipant.count({ where: { accountId: account.id } }),
    ).toBe(0)
  })

  test('the plans of one account are not touched by deleting another account', async () => {
    const { prisma, account, plan } = await world()
    const other = await createAccount(prisma)
    await createPlan(prisma, other.id)

    await prisma.account.delete({ where: { id: other.id } })

    expect(
      await prisma.mealPlan.count({
        where: { id: plan.id, accountId: account.id },
      }),
    ).toBe(1)
  })
})

describe('an archived meal plan', () => {
  test('cannot change any field, but a save that changes nothing is accepted', async () => {
    const { prisma, plan } = await world()
    await moveTo(prisma, plan.id, 'ARCHIVED')

    await expect(
      prisma.mealPlan.update({
        where: { id: plan.id },
        data: { label: 'renamed' },
      }),
    ).rejects.toThrow(/archived meal plan cannot change/)
    await expect(
      prisma.mealPlan.update({
        where: { id: plan.id },
        data: { archivedAt: new Date('2030-01-01') },
      }),
    ).rejects.toThrow(/archived meal plan cannot change/)
    await expect(
      prisma.mealPlan.update({ where: { id: plan.id }, data: {} }),
    ).resolves.toMatchObject({ status: 'ARCHIVED' })
  })

  test('lets a participant row be deleted but not replaced', async () => {
    const { prisma, account, person, plan } = await world()
    await addParticipant(prisma, plan.id, person.id, account.id)
    await moveTo(prisma, plan.id, 'ARCHIVED')

    await prisma.planParticipant.delete({
      where: { planId_personId: { planId: plan.id, personId: person.id } },
    })
    await expect(
      addParticipant(prisma, plan.id, person.id, account.id),
    ).rejects.toThrow(/archived meal plan/)
  })
})

describe('a participant without a plan', () => {
  test('is refused by the foreign key', async () => {
    const { prisma, account, person } = await world()

    await expect(
      addParticipant(prisma, randomUUID(), person.id, account.id),
    ).rejects.toMatchObject({ code: 'P2003' })
  })
})

describe('two sessions working on one plan', () => {
  test('a participant cannot be added while another session archives the plan', async () => {
    const { prisma, account, person, plan } = await world()
    const otherSession = createCatalogClient()
    const archiving = openTransaction(otherSession, (transaction) =>
      transaction.mealPlan.update({
        where: { id: plan.id },
        data: { status: 'ARCHIVED', archivedAt: new Date() },
      }),
    )
    await archiving.ready
    const adding = addParticipant(prisma, plan.id, person.id, account.id)

    expect(await isStillWaiting(adding)).toBe(true)
    archiving.release()
    await archiving.finished

    await expect(adding).rejects.toThrow(/archived meal plan/)
    expect(
      await prisma.planParticipant.count({ where: { planId: plan.id } }),
    ).toBe(0)
  })

  test('a plan cannot be archived while another session adds a participant', async () => {
    const { prisma, account, person, plan } = await world()
    const otherSession = createCatalogClient()
    const adding = openTransaction(otherSession, (transaction) =>
      transaction.planParticipant.create({
        data: {
          planId: plan.id,
          personId: person.id,
          accountId: account.id,
          goalSnapshot: GOAL_SNAPSHOT,
          restrictionsSnapshot: RESTRICTIONS_SNAPSHOT,
          preferencesSnapshot: PREFERENCES_SNAPSHOT,
        },
      }),
    )
    await adding.ready
    const archiving = prisma.mealPlan.update({
      where: { id: plan.id },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    })

    expect(await isStillWaiting(archiving)).toBe(true)
    adding.release()
    await adding.finished

    await expect(archiving).resolves.toMatchObject({ status: 'ARCHIVED' })
    expect(
      await prisma.planParticipant.count({ where: { planId: plan.id } }),
    ).toBe(1)
  })

  test('two sessions that edit different participants and raise the revision take turns without a deadlock', async () => {
    const { prisma, account, person, plan } = await world()
    const second = await createPerson(prisma, account.id)
    await addParticipant(prisma, plan.id, person.id, account.id)
    await addParticipant(prisma, plan.id, second.id, account.id)
    const otherSession = createCatalogClient()
    const first = openTransaction(otherSession, async (transaction) => {
      await transaction.planParticipant.update({
        where: { planId_personId: { planId: plan.id, personId: person.id } },
        data: { dailyKcalOverride: 2100 },
      })
      await transaction.mealPlan.update({
        where: { id: plan.id },
        data: { currentRevision: { increment: 1 } },
      })
    })
    await first.ready
    const later = prisma.$transaction(async (transaction) => {
      await transaction.planParticipant.update({
        where: { planId_personId: { planId: plan.id, personId: second.id } },
        data: { dailyKcalOverride: 2200 },
      })
      await transaction.mealPlan.update({
        where: { id: plan.id },
        data: { currentRevision: { increment: 1 } },
      })
    })

    expect(await isStillWaiting(later)).toBe(true)
    first.release()
    await first.finished
    await later

    const stored = await prisma.mealPlan.findUniqueOrThrow({
      where: { id: plan.id },
    })
    expect(stored.currentRevision).toBe(3)
  })
})

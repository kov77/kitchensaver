import { describe, expect, test } from 'vitest'

import type { Prisma, PrismaClient } from '../../src/generated/prisma/client.js'
import {
  createCatalogClient,
  createDraftVersionWithContent,
  isStillWaiting,
  openTransaction,
  reviewRecipeVersion,
} from '../support/catalog.js'
import {
  addParticipant,
  createAccount,
  createPerson,
  createPlan,
  MEAL_TOTALS,
  moveTo,
  publishedRecipeVersion,
} from '../support/plan-fixtures.js'

const FIRST_DAY = new Date('2026-12-05')
const LAST_DAY = new Date('2026-12-07')

async function addMeal(
  prisma: PrismaClient,
  planId: string,
  accountId: string,
  recipeVersionId: string,
  overrides: Partial<Prisma.PlanMealUncheckedCreateInput> = {},
) {
  return prisma.planMeal.create({
    data: {
      planId,
      accountId,
      recipeVersionId,
      mealDate: FIRST_DAY,
      mealType: 'DINNER',
      ...overrides,
    },
  })
}

async function addPortion(
  prisma: PrismaClient,
  planMealId: string,
  planId: string,
  personId: string,
  overrides: Partial<Prisma.MealParticipantPortionUncheckedCreateInput> = {},
) {
  return prisma.mealParticipantPortion.create({
    data: {
      planMealId,
      planId,
      personId,
      factor: 1,
      nutritionTotals: MEAL_TOTALS,
      ...overrides,
    },
  })
}

async function world() {
  const prisma = createCatalogClient()
  const account = await createAccount(prisma)
  const person = await createPerson(prisma, account.id)
  const plan = await createPlan(prisma, account.id)
  await addParticipant(prisma, plan.id, person.id, account.id)
  const version = await publishedRecipeVersion(prisma)
  return { prisma, account, person, plan, version }
}

async function worldWithMeal() {
  const context = await world()
  const { prisma, account, person, plan, version } = context
  const meal = await addMeal(prisma, plan.id, account.id, version.id)
  const portion = await addPortion(prisma, meal.id, plan.id, person.id)
  return { ...context, meal, portion }
}

describe('a plan meal', () => {
  test('is stored as planned with a plain calendar date', async () => {
    const { prisma, account, plan, version } = await world()

    const meal = await addMeal(prisma, plan.id, account.id, version.id)

    expect(meal).toMatchObject({
      status: 'PLANNED',
      mealType: 'DINNER',
      planId: plan.id,
      accountId: account.id,
      recipeVersionId: version.id,
    })
    expect(meal.mealDate.toISOString()).toBe('2026-12-05T00:00:00.000Z')
  })

  test('takes one slot per day and meal type, but other slots are free', async () => {
    const { prisma, account, plan, version } = await world()
    const lunchVersion = await publishedRecipeVersion(prisma, {
      mealType: 'LUNCH',
    })
    await addMeal(prisma, plan.id, account.id, version.id)

    await expect(
      addMeal(prisma, plan.id, account.id, version.id),
    ).rejects.toMatchObject({ code: 'P2002' })
    await expect(
      addMeal(prisma, plan.id, account.id, version.id, {
        mealDate: new Date('2026-12-06'),
      }),
    ).resolves.toBeDefined()
    await expect(
      addMeal(prisma, plan.id, account.id, lunchVersion.id, {
        mealType: 'LUNCH',
      }),
    ).resolves.toBeDefined()
  })

  test.each([
    ['the day before the plan starts', new Date('2026-12-04')],
    ['the day after the plan ends', new Date('2026-12-08')],
  ])('cannot be planned for %s', async (_name, mealDate) => {
    const { prisma, account, plan, version } = await world()

    await expect(
      addMeal(prisma, plan.id, account.id, version.id, { mealDate }),
    ).rejects.toThrow(/inside the period of its plan/)
  })

  test.each([
    ['the first day', FIRST_DAY],
    ['the last day', LAST_DAY],
  ])('can be planned for %s', async (_name, mealDate) => {
    const { prisma, account, plan, version } = await world()

    const meal = await addMeal(prisma, plan.id, account.id, version.id, {
      mealDate,
    })

    expect(meal.mealDate).toEqual(mealDate)
  })

  test('cannot be moved outside the period of its plan', async () => {
    const { prisma, meal } = await worldWithMeal()

    await expect(
      prisma.planMeal.update({
        where: { id: meal.id },
        data: { mealDate: new Date('2026-12-20') },
      }),
    ).rejects.toThrow(/inside the period of its plan/)
  })

  test.each([
    ['a draft', false],
    ['a reviewed version that is not published yet', true],
  ])('needs a published recipe version, not %s', async (_name, isReviewed) => {
    const { prisma, account, plan } = await world()
    const { version } = await createDraftVersionWithContent(prisma)
    if (isReviewed) await reviewRecipeVersion(prisma, version.id)

    await expect(
      addMeal(prisma, plan.id, account.id, version.id),
    ).rejects.toThrow(/published recipe version/)
  })

  test('does not accept a retired recipe version, but keeps a meal that was planned before', async () => {
    const { prisma, account, plan, version, meal } = await worldWithMeal()
    await prisma.recipeVersion.update({
      where: { id: version.id },
      data: {
        status: 'RETIRED',
        retiredAt: new Date(),
        retiredReason: 'SAFETY_DEFECT',
      },
    })

    await expect(
      addMeal(prisma, plan.id, account.id, version.id, {
        mealDate: new Date('2026-12-06'),
      }),
    ).rejects.toThrow(/published recipe version/)
    await expect(
      prisma.planMeal.findUniqueOrThrow({ where: { id: meal.id } }),
    ).resolves.toMatchObject({ recipeVersionId: version.id })
  })

  test('must have the meal type of its recipe version', async () => {
    const { prisma, account, plan, version } = await world()

    await expect(
      addMeal(prisma, plan.id, account.id, version.id, {
        mealType: 'BREAKFAST',
      }),
    ).rejects.toThrow(/meal type of a plan meal must match/)
  })

  test('cannot belong to the plan of another account', async () => {
    const { prisma, plan, version } = await world()
    const stranger = await createAccount(prisma)

    await expect(
      addMeal(prisma, plan.id, stranger.id, version.id),
    ).rejects.toMatchObject({ code: 'P2003' })
  })

  test('keeps its identity, but its status can move', async () => {
    const { prisma, account, meal } = await worldWithMeal()
    const otherPlan = await createPlan(prisma, account.id)

    await expect(
      prisma.planMeal.update({
        where: { id: meal.id },
        data: { planId: otherPlan.id },
      }),
    ).rejects.toThrow(/identity of a plan meal cannot change/)
    await expect(
      prisma.planMeal.update({
        where: { id: meal.id },
        data: { status: 'ADJUSTED' },
      }),
    ).resolves.toMatchObject({ status: 'ADJUSTED' })
  })

  test.each([
    ['a draft', false],
    ['a reviewed version that is not published yet', true],
  ])('cannot be switched to %s', async (_name, isReviewed) => {
    const { prisma, meal } = await worldWithMeal()
    const { version: other } = await createDraftVersionWithContent(prisma)
    if (isReviewed) await reviewRecipeVersion(prisma, other.id)

    await expect(
      prisma.planMeal.update({
        where: { id: meal.id },
        data: { recipeVersionId: other.id },
      }),
    ).rejects.toThrow(/published recipe version/)
  })

  test('cannot be switched to a retired recipe version', async () => {
    const { prisma, meal } = await worldWithMeal()
    const retired = await publishedRecipeVersion(prisma)
    await prisma.recipeVersion.update({
      where: { id: retired.id },
      data: {
        status: 'RETIRED',
        retiredAt: new Date(),
        retiredReason: 'SAFETY_DEFECT',
      },
    })

    await expect(
      prisma.planMeal.update({
        where: { id: meal.id },
        data: { recipeVersionId: retired.id },
      }),
    ).rejects.toThrow(/published recipe version/)
  })

  test('cannot be switched to a recipe of another meal type, nor given another meal type', async () => {
    const { prisma, meal } = await worldWithMeal()
    const breakfast = await publishedRecipeVersion(prisma, {
      mealType: 'BREAKFAST',
    })

    await expect(
      prisma.planMeal.update({
        where: { id: meal.id },
        data: { recipeVersionId: breakfast.id },
      }),
    ).rejects.toThrow(/meal type of a plan meal must match/)
    await expect(
      prisma.planMeal.update({
        where: { id: meal.id },
        data: { mealType: 'LUNCH' },
      }),
    ).rejects.toThrow(/meal type of a plan meal must match/)
  })

  test('can be switched to another published recipe version of the same meal type', async () => {
    const { prisma, meal } = await worldWithMeal()
    const other = await publishedRecipeVersion(prisma)

    const switched = await prisma.planMeal.update({
      where: { id: meal.id },
      data: { recipeVersionId: other.id },
    })

    expect(switched.recipeVersionId).toBe(other.id)
  })

  test('cannot be added to or changed in an archived plan, and stays readable', async () => {
    const { prisma, account, plan, version, meal } = await worldWithMeal()
    await moveTo(prisma, plan.id, 'ARCHIVED')

    await expect(
      addMeal(prisma, plan.id, account.id, version.id, {
        mealDate: new Date('2026-12-06'),
      }),
    ).rejects.toThrow(/archived meal plan/)
    await expect(
      prisma.planMeal.update({
        where: { id: meal.id },
        data: { status: 'ADJUSTED' },
      }),
    ).rejects.toThrow(/archived meal plan/)
    await expect(
      prisma.planMeal.findUniqueOrThrow({ where: { id: meal.id } }),
    ).resolves.toMatchObject({ status: 'PLANNED' })
  })

  test('keeps its recipe version from being deleted', async () => {
    const { prisma, version } = await worldWithMeal()

    await expect(
      prisma.recipeVersion.delete({ where: { id: version.id } }),
    ).rejects.toThrow()
    expect(
      await prisma.recipeVersion.count({ where: { id: version.id } }),
    ).toBe(1)
  })
})

describe('the portion of a participant', () => {
  test('stores the factor and the nutrition snapshot with the engine version', async () => {
    const { portion } = await worldWithMeal()

    expect(portion.factor.toNumber()).toBe(1)
    expect(portion.nutritionTotals).toEqual({
      kcal: 500,
      targetKcal: 540,
      deviationRatio: -0.074,
      bound: null,
    })
    expect(portion.engineVersion).toBe(1)
  })

  test.each([0.5, 0.75, 1, 1.25, 1.75, 2])(
    'accepts the factor %s',
    async (factor) => {
      const { prisma, account, person, plan, version } = await world()
      const meal = await addMeal(prisma, plan.id, account.id, version.id)

      const portion = await addPortion(prisma, meal.id, plan.id, person.id, {
        factor,
      })

      expect(portion.factor.toNumber()).toBe(factor)
    },
  )

  test.each([0, 0.25, 0.4, 0.6, 1.1, 2.25, 3, -1])(
    'refuses the factor %s',
    async (factor) => {
      const { prisma, account, person, plan, version } = await world()
      const meal = await addMeal(prisma, plan.id, account.id, version.id)

      await expect(
        addPortion(prisma, meal.id, plan.id, person.id, { factor }),
      ).rejects.toThrow(/meal_participant_portion_factor_range/)
    },
  )

  test.each([
    ['a list', []],
    ['a number', 5],
    ['a text', 'text'],
  ])('refuses nutrition totals that are %s', async (_name, nutritionTotals) => {
    const { prisma, account, person, plan, version } = await world()
    const meal = await addMeal(prisma, plan.id, account.id, version.id)

    await expect(
      addPortion(prisma, meal.id, plan.id, person.id, { nutritionTotals }),
    ).rejects.toThrow(/meal_participant_portion_totals_object/)
  })

  test('refuses an engine version below one', async () => {
    const { prisma, account, person, plan, version } = await world()
    const meal = await addMeal(prisma, plan.id, account.id, version.id)

    await expect(
      addPortion(prisma, meal.id, plan.id, person.id, { engineVersion: 0 }),
    ).rejects.toThrow(/meal_participant_portion_engine_version_positive/)
  })

  test('belongs to a participant of the same plan', async () => {
    const { prisma, account, plan, version } = await world()
    const outsider = await createPerson(prisma, account.id)
    const stranger = await createPerson(
      prisma,
      (await createAccount(prisma)).id,
    )
    const meal = await addMeal(prisma, plan.id, account.id, version.id)

    await expect(
      addPortion(prisma, meal.id, plan.id, outsider.id),
    ).rejects.toMatchObject({ code: 'P2003' })
    await expect(
      addPortion(prisma, meal.id, plan.id, stranger.id),
    ).rejects.toMatchObject({ code: 'P2003' })
  })

  test('belongs to a meal of the same plan', async () => {
    const { prisma, account, person, plan, version } = await world()
    const otherPlan = await createPlan(prisma, account.id)
    await addParticipant(prisma, otherPlan.id, person.id, account.id)
    const meal = await addMeal(prisma, plan.id, account.id, version.id)

    await expect(
      addPortion(prisma, meal.id, otherPlan.id, person.id),
    ).rejects.toMatchObject({ code: 'P2003' })
  })

  test('is given once per person and meal', async () => {
    const { prisma, person, meal, plan } = await worldWithMeal()

    await expect(
      addPortion(prisma, meal.id, plan.id, person.id),
    ).rejects.toMatchObject({ code: 'P2002' })
  })

  test('keeps its identity, but the factor can change', async () => {
    const { prisma, account, person, plan, meal, portion } =
      await worldWithMeal()
    const otherPerson = await createPerson(prisma, account.id)
    await addParticipant(prisma, plan.id, otherPerson.id, account.id)

    await expect(
      prisma.mealParticipantPortion.update({
        where: {
          planMealId_personId: { planMealId: meal.id, personId: person.id },
        },
        data: { personId: otherPerson.id },
      }),
    ).rejects.toThrow(/identity of a meal portion cannot change/)
    const updated = await prisma.mealParticipantPortion.update({
      where: {
        planMealId_personId: {
          planMealId: portion.planMealId,
          personId: person.id,
        },
      },
      data: { factor: 1.5 },
    })
    expect(updated.factor.toNumber()).toBe(1.5)
  })

  test('cannot be added to or changed in an archived plan, and stays readable', async () => {
    const { prisma, account, plan, person, meal } = await worldWithMeal()
    const other = await createPerson(prisma, account.id)
    await addParticipant(prisma, plan.id, other.id, account.id)
    await moveTo(prisma, plan.id, 'ARCHIVED')

    await expect(
      addPortion(prisma, meal.id, plan.id, other.id),
    ).rejects.toThrow(/archived meal plan/)
    await expect(
      prisma.mealParticipantPortion.update({
        where: {
          planMealId_personId: { planMealId: meal.id, personId: person.id },
        },
        data: { factor: 2 },
      }),
    ).rejects.toThrow(/archived meal plan/)
    expect(
      await prisma.mealParticipantPortion.count({
        where: { planMealId: meal.id },
      }),
    ).toBe(1)
  })
})

describe('deleting data that meals refer to', () => {
  test('removing a participant removes the portions of that person only', async () => {
    const { prisma, account, person, plan, meal } = await worldWithMeal()
    const other = await createPerson(prisma, account.id)
    await addParticipant(prisma, plan.id, other.id, account.id)
    await addPortion(prisma, meal.id, plan.id, other.id)

    await prisma.planParticipant.delete({
      where: { planId_personId: { planId: plan.id, personId: person.id } },
    })

    const left = await prisma.mealParticipantPortion.findMany({
      where: { planMealId: meal.id },
    })
    expect(left.map(({ personId }) => personId)).toEqual([other.id])
    expect(await prisma.planMeal.count({ where: { id: meal.id } })).toBe(1)
  })

  test('deleting a person removes the portions and leaves the meal and the plan', async () => {
    const { prisma, person, plan, meal } = await worldWithMeal()

    await prisma.personProfile.delete({ where: { id: person.id } })

    expect(
      await prisma.mealParticipantPortion.count({
        where: { planMealId: meal.id },
      }),
    ).toBe(0)
    expect(await prisma.planMeal.count({ where: { id: meal.id } })).toBe(1)
    expect(await prisma.mealPlan.count({ where: { id: plan.id } })).toBe(1)
  })

  test('deleting a person also clears the portions of an archived plan', async () => {
    const { prisma, person, plan, meal } = await worldWithMeal()
    await moveTo(prisma, plan.id, 'ARCHIVED')

    await prisma.personProfile.delete({ where: { id: person.id } })

    expect(
      await prisma.mealParticipantPortion.count({
        where: { planMealId: meal.id },
      }),
    ).toBe(0)
    expect(await prisma.planMeal.count({ where: { id: meal.id } })).toBe(1)
  })

  test('deleting a plan removes its meals and portions and keeps the recipe', async () => {
    const { prisma, plan, meal, version, person } = await worldWithMeal()

    await prisma.mealPlan.delete({ where: { id: plan.id } })

    expect(await prisma.planMeal.count({ where: { id: meal.id } })).toBe(0)
    expect(
      await prisma.mealParticipantPortion.count({
        where: { personId: person.id },
      }),
    ).toBe(0)
    expect(
      await prisma.recipeVersion.count({ where: { id: version.id } }),
    ).toBe(1)
  })

  test('deleting an archived plan removes its meals and portions', async () => {
    const { prisma, plan, meal, person } = await worldWithMeal()
    await moveTo(prisma, plan.id, 'ARCHIVED')

    await prisma.mealPlan.delete({ where: { id: plan.id } })

    expect(await prisma.planMeal.count({ where: { id: meal.id } })).toBe(0)
    expect(
      await prisma.mealParticipantPortion.count({
        where: { personId: person.id },
      }),
    ).toBe(0)
  })

  test('deleting an account that owns an archived plan removes everything of it', async () => {
    const { prisma, account, plan, meal } = await worldWithMeal()
    await moveTo(prisma, plan.id, 'ARCHIVED')

    await prisma.account.delete({ where: { id: account.id } })

    expect(await prisma.planMeal.count({ where: { id: meal.id } })).toBe(0)
    expect(
      await prisma.mealParticipantPortion.count({
        where: { planMealId: meal.id },
      }),
    ).toBe(0)
  })

  test('deleting an account removes plans, meals and portions of that account only', async () => {
    const { prisma, account, meal, version } = await worldWithMeal()
    const other = await createAccount(prisma)
    const otherPerson = await createPerson(prisma, other.id)
    const otherPlan = await createPlan(prisma, other.id)
    await addParticipant(prisma, otherPlan.id, otherPerson.id, other.id)
    const otherMeal = await addMeal(prisma, otherPlan.id, other.id, version.id)
    await addPortion(prisma, otherMeal.id, otherPlan.id, otherPerson.id)

    await prisma.account.delete({ where: { id: account.id } })

    expect(await prisma.planMeal.count({ where: { id: meal.id } })).toBe(0)
    expect(await prisma.planMeal.count({ where: { id: otherMeal.id } })).toBe(1)
    expect(
      await prisma.mealParticipantPortion.count({
        where: { planMealId: otherMeal.id },
      }),
    ).toBe(1)
  })
})

describe('the period of a plan that has meals', () => {
  test.each([
    [
      'the start moves past a meal',
      { periodStartDate: new Date('2026-12-06') },
    ],
    [
      'the plan gets shorter than the day of the meal',
      { periodDays: 1, periodStartDate: new Date('2026-12-04') },
    ],
  ])('refuses a change where %s', async (_name, change) => {
    const { prisma, plan } = await worldWithMeal()

    await expect(
      prisma.mealPlan.update({ where: { id: plan.id }, data: change }),
    ).rejects.toThrow(/cannot leave a meal outside it/)
  })

  test('accepts a change that keeps every meal inside', async () => {
    const { prisma, plan } = await worldWithMeal()

    const longer = await prisma.mealPlan.update({
      where: { id: plan.id },
      data: { periodDays: 7 },
    })
    const earlier = await prisma.mealPlan.update({
      where: { id: plan.id },
      data: { periodStartDate: new Date('2026-12-01'), periodDays: 7 },
    })

    expect(longer.periodDays).toBe(7)
    expect(earlier.periodStartDate).toEqual(new Date('2026-12-01'))
  })

  test('is free while the plan has no meal', async () => {
    const { prisma, plan } = await world()

    const moved = await prisma.mealPlan.update({
      where: { id: plan.id },
      data: { periodStartDate: new Date('2027-01-10'), periodDays: 2 },
    })

    expect(moved.periodDays).toBe(2)
  })

  test('is not blocked by saving the plan without changing the period', async () => {
    const { prisma, plan } = await worldWithMeal()

    const saved = await prisma.mealPlan.update({
      where: { id: plan.id },
      data: { label: 'Dinner for two', currentRevision: { increment: 1 } },
    })

    expect(saved.label).toBe('Dinner for two')
  })
})

describe('two sessions working on the meals of one plan', () => {
  test('a meal cannot be added while another session archives the plan', async () => {
    const { prisma, account, plan, version } = await world()
    const otherSession = createCatalogClient()
    const archiving = openTransaction(otherSession, (transaction) =>
      transaction.mealPlan.update({
        where: { id: plan.id },
        data: { status: 'ARCHIVED', archivedAt: new Date() },
      }),
    )
    await archiving.ready
    const adding = addMeal(prisma, plan.id, account.id, version.id)

    expect(await isStillWaiting(adding)).toBe(true)
    archiving.release()
    await archiving.finished

    await expect(adding).rejects.toThrow(/archived meal plan/)
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(0)
  })

  test('a plan cannot be archived while another session adds a meal', async () => {
    const { prisma, account, plan, version } = await world()
    const otherSession = createCatalogClient()
    const adding = openTransaction(otherSession, (transaction) =>
      transaction.planMeal.create({
        data: {
          planId: plan.id,
          accountId: account.id,
          recipeVersionId: version.id,
          mealDate: FIRST_DAY,
          mealType: 'DINNER',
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
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(1)
  })

  test('the period cannot move away from a meal that another session is adding', async () => {
    const { prisma, account, plan, version } = await world()
    const otherSession = createCatalogClient()
    const adding = openTransaction(otherSession, (transaction) =>
      transaction.planMeal.create({
        data: {
          planId: plan.id,
          accountId: account.id,
          recipeVersionId: version.id,
          mealDate: FIRST_DAY,
          mealType: 'DINNER',
        },
      }),
    )
    await adding.ready
    const moving = prisma.mealPlan.update({
      where: { id: plan.id },
      data: { periodStartDate: new Date('2026-12-20') },
    })

    expect(await isStillWaiting(moving)).toBe(true)
    adding.release()
    await adding.finished

    await expect(moving).rejects.toThrow(/cannot leave a meal outside it/)
    expect(await prisma.planMeal.count({ where: { planId: plan.id } })).toBe(1)
  })

  test('a meal cannot be added outside a period that another session is moving', async () => {
    const { prisma, account, plan, version } = await world()
    const otherSession = createCatalogClient()
    const moving = openTransaction(otherSession, (transaction) =>
      transaction.mealPlan.update({
        where: { id: plan.id },
        data: { periodStartDate: new Date('2026-12-20') },
      }),
    )
    await moving.ready
    const adding = addMeal(prisma, plan.id, account.id, version.id)

    expect(await isStillWaiting(adding)).toBe(true)
    moving.release()
    await moving.finished

    await expect(adding).rejects.toThrow(/inside the period of its plan/)
  })

  test('a transaction that holds a portion and the plan makes another one wait instead of failing', async () => {
    const { prisma, plan, person, meal } = await worldWithMeal()
    const other = createCatalogClient()
    const first = openTransaction(other, async (transaction) => {
      await transaction.mealParticipantPortion.update({
        where: {
          planMealId_personId: { planMealId: meal.id, personId: person.id },
        },
        data: { factor: 1.5 },
      })
      await transaction.mealPlan.update({
        where: { id: plan.id },
        data: { currentRevision: { increment: 1 } },
      })
    })
    await first.ready
    const second = prisma.$transaction(async (transaction) => {
      await transaction.mealPlan.update({
        where: { id: plan.id },
        data: { currentRevision: { increment: 1 } },
      })
      await transaction.mealParticipantPortion.update({
        where: {
          planMealId_personId: { planMealId: meal.id, personId: person.id },
        },
        data: { factor: 1.75 },
      })
    })

    expect(await isStillWaiting(second)).toBe(true)
    first.release()
    await first.finished
    await second

    const stored = await prisma.mealPlan.findUniqueOrThrow({
      where: { id: plan.id },
    })
    expect(stored.currentRevision).toBe(3)
  })
})

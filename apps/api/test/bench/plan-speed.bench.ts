import { performance } from 'node:perf_hooks'

import pg from 'pg'
import { expect, test } from 'vitest'

import { PrismaService } from '../../src/prisma/prisma.service.js'
import { createConsentedActor } from '../support/factories.js'
import { createPeopleClient } from '../support/people-client.js'
import { createReadyPerson } from '../support/plan-api.js'
import { publishPlanningRecipe } from '../support/planning-recipes.js'
import { createPlansClient, type PlansClient } from '../support/plans-client.js'
import { createTestApp } from '../support/test-app.js'
import { createTestTokenVerifier } from '../support/test-auth.js'

const RUNS = 20

const PLAN_LENGTHS = [1, 3, 7]

const MEAL_TYPES = ['BREAKFAST', 'LUNCH', 'DINNER'] as const

const RECIPES_PER_MEAL_TYPE = 12

const UNLIMITED = 1_000_000

const STEPS = [
  'create',
  'menus',
  'select-menu',
  'save',
  'detail',
  'shopping',
] as const

type Step = (typeof STEPS)[number]

type Sample = { ms: number; sql: number }

type RunSamples = Record<Step, Sample>

const COMBINED_STEPS: Record<string, readonly Step[]> = {
  'create + menus': ['create', 'menus'],
  'select + save': ['select-menu', 'save'],
  'select + save + detail': ['select-menu', 'save', 'detail'],
}

let sqlStatements = 0

function countSqlStatements() {
  const { prototype } = pg.Client
  const { query: originalQuery } = prototype
  Object.assign(prototype, {
    query(this: pg.Client, ...args: unknown[]) {
      sqlStatements += 1
      return Reflect.apply(originalQuery, this, args)
    },
  })
  return () => Object.assign(prototype, { query: originalQuery })
}

async function measure<Result>(run: () => Promise<Result>) {
  const sqlBefore = sqlStatements
  const startedAt = performance.now()
  const result = await run()
  return {
    result,
    sample: {
      ms: performance.now() - startedAt,
      sql: sqlStatements - sqlBefore,
    },
  }
}

function percentile(values: readonly number[], fraction: number) {
  const sorted = [...values].sort((first, second) => first - second)
  const rank = Math.max(Math.ceil(fraction * sorted.length), 1)
  return sorted[rank - 1] ?? 0
}

function describeSamples(samples: readonly Sample[]) {
  const durations = samples.map(({ ms }) => ms)
  const statements = samples.map(({ sql }) => sql)
  return `${percentile(durations, 0.5).toFixed(1)} / ${percentile(durations, 0.95).toFixed(1)} ms, sql ${percentile(statements, 0.5)}`
}

function toSlots(slots: readonly Record<string, string>[]) {
  return slots.flatMap(({ status, mealDate, mealType, candidateId }) =>
    status === 'FILLED' ? [{ mealDate, mealType, candidateId }] : [],
  )
}

async function runPlan(
  plansApi: PlansClient,
  participantIds: string[],
  days: number,
): Promise<RunSamples> {
  const { result: created, sample: create } = await measure(() =>
    plansApi.create({
      participantIds,
      periodStart: '2026-12-07',
      days,
      timezone: 'Europe/Kyiv',
      mealTypes: MEAL_TYPES,
    }),
  )
  expect(created.status).toBe(201)
  const planId: string = created.body.id
  const { result: menus, sample: menusSample } = await measure(() =>
    plansApi.menus(planId),
  )
  expect(menus.status).toBe(200)
  const meals = toSlots(menus.body.variants[0].slots)
  expect(meals).toHaveLength(days * MEAL_TYPES.length)
  const { result: selected, sample: select } = await measure(() =>
    plansApi.selectMenu(planId, { revision: menus.body.revision, meals }),
  )
  expect(selected.status).toBe(200)
  const { result: saved, sample: save } = await measure(() =>
    plansApi.patch(planId, {
      revision: selected.body.revision,
      status: 'SAVED',
    }),
  )
  expect(saved.status).toBe(200)
  const { sample: detail } = await measure(() => plansApi.get(planId))
  const { sample: shopping } = await measure(() =>
    plansApi.shoppingList(planId),
  )
  const removed = await plansApi.remove(
    planId,
    `?revision=${saved.body.revision}`,
  )
  expect(removed.status).toBe(204)
  return {
    create,
    menus: menusSample,
    'select-menu': select,
    save,
    detail,
    shopping,
  }
}

function report(days: number, runs: readonly RunSamples[]) {
  const stepLines = STEPS.map(
    (step) => `  ${step}: ${describeSamples(runs.map((run) => run[step]))}`,
  )
  const combinedLines = Object.entries(COMBINED_STEPS).map(
    ([name, steps]) =>
      `  ${name}: ${describeSamples(
        runs.map((run) => ({
          ms: steps.reduce((total, step) => total + run[step].ms, 0),
          sql: steps.reduce((total, step) => total + run[step].sql, 0),
        })),
      )}`,
  )
  return [
    `${days} day(s), ${days * MEAL_TYPES.length} meals, p50 / p95 of ${runs.length} runs:`,
    ...stepLines,
    ...combinedLines,
  ].join('\n')
}

test(
  'measures the plan path for 3, 9 and 21 meals',
  { timeout: 600_000 },
  async () => {
    const app = await createTestApp('test', createTestTokenVerifier(), {
      requestsPerMinute: UNLIMITED,
      strictRequestsPerMinute: UNLIMITED,
    })
    const prisma = app.get(PrismaService)
    const user = await createConsentedActor(prisma)
    const server = app.getHttpServer()
    const peopleApi = createPeopleClient(server, user)
    const plansApi = createPlansClient(server, user)
    for (const mealType of MEAL_TYPES) {
      for (let index = 0; index < RECIPES_PER_MEAL_TYPE; index += 1) {
        await publishPlanningRecipe(prisma, {
          mealType,
          ingredients: [
            { name: `${mealType} main ${index}`, grams: 150 },
            { name: `${mealType} side ${index}`, grams: 80 },
            { name: `${mealType} sauce ${index}`, grams: 20 },
          ],
        })
      }
    }
    const participantIds = [
      await createReadyPerson(peopleApi, undefined, 'Anna'),
      await createReadyPerson(peopleApi, undefined, 'Ben'),
    ]

    const restoreQuery = countSqlStatements()
    const reports: string[] = []
    try {
      for (const days of PLAN_LENGTHS) {
        await runPlan(plansApi, participantIds, days)
        const runs: RunSamples[] = []
        for (let run = 0; run < RUNS; run += 1) {
          runs.push(await runPlan(plansApi, participantIds, days))
        }
        reports.push(report(days, runs))
      }
    } finally {
      restoreQuery()
    }
    expect(sqlStatements).toBeGreaterThan(0)
    console.info(reports.join('\n\n'))
  },
)

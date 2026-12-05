import { randomUUID } from 'node:crypto'

import { expect } from 'vitest'

import { PeopleService } from '../../src/people/people.service.js'
import { PrismaService } from '../../src/prisma/prisma.service.js'
import { birthDateForAge } from './dates.js'
import { createConsentedActor } from './factories.js'
import { createPeopleClient, type PeopleClient } from './people-client.js'
import { createPlansClient, type PlansClient } from './plans-client.js'
import { createTestApp } from './test-app.js'

export const noAllergies = {
  status: 'NONE',
  warningAcknowledged: true,
} as const

export const manualGoal = {
  mode: 'MANUAL',
  goalType: 'CUSTOM',
  dailyKcal: 2000,
  proteinG: 100,
  fatG: 70,
  carbsG: 243,
} as const

export const planDefaults = {
  periodStart: '2026-12-07',
  days: 3,
  timezone: 'Europe/Kyiv',
  mealTypes: ['DINNER'],
} as const

export async function setup() {
  const app = await createTestApp()
  const prisma = app.get(PrismaService)
  const people = app.get(PeopleService)
  const user = await createConsentedActor(prisma)
  const otherUser = await createConsentedActor(prisma)
  const server = app.getHttpServer()
  return {
    prisma,
    people,
    server,
    user,
    otherUser,
    peopleApi: createPeopleClient(server, user),
    otherPeopleApi: createPeopleClient(server, otherUser),
    plansApi: createPlansClient(server, user),
    otherPlansApi: createPlansClient(server, otherUser),
  }
}

export async function createReadyPerson(
  peopleApi: PeopleClient,
  goal: object = manualGoal,
  name = 'Anna',
  allergies: object = noAllergies,
  exclusions: object[] = [{ ingredientName: 'Cilantro' }],
) {
  const response = await peopleApi.onboard(
    {
      name,
      dateOfBirth: birthDateForAge(30),
      goal,
      allergies,
      exclusions,
      preferences: [{ ingredientName: 'Broccoli', rating: 2 }],
    },
    randomUUID(),
  )
  expect(response.status).toBe(201)
  return response.body.person.id as string
}

export async function createBarePerson(peopleApi: PeopleClient) {
  const response = await peopleApi.create({
    name: 'Bare',
    dateOfBirth: birthDateForAge(30),
  })
  expect(response.status).toBe(201)
  return response.body.id as string
}

export async function createPlan(
  plansApi: PlansClient,
  participantIds: string[],
  extra: object = {},
) {
  const response = await plansApi.create({
    ...planDefaults,
    participantIds,
    ...extra,
  })
  expect(response.status).toBe(201)
  return response.body as { id: string; revision: number }
}

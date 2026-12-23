import { randomUUID } from 'node:crypto'

import type {
  Prisma,
  PlanStatus,
  PrismaClient,
} from '../../src/generated/prisma/client.js'
import {
  createDraftVersionWithContent,
  reviewRecipeVersion,
} from './catalog.js'

export const VALID_CONFIG = {
  schemaVersion: 1,
  mealTypes: ['DINNER'],
  modes: { quickMinutes: 30 },
} satisfies Prisma.InputJsonObject

export const GOAL_SNAPSHOT = {
  dailyKcal: 2000,
  proteinG: 120,
  fatG: 70,
  carbsG: 220,
  revision: 3,
} satisfies Prisma.InputJsonObject

export const RESTRICTIONS_SNAPSHOT = {
  allergyStatus: 'HAS_ALLERGIES',
  allergies: [{ code: 'PEANUT' }],
  exclusions: [],
} satisfies Prisma.InputJsonObject

export const PREFERENCES_SNAPSHOT = {
  items: [],
} satisfies Prisma.InputJsonObject

export async function createAccount(prisma: PrismaClient) {
  return prisma.account.create({
    data: { externalAuthSubject: `test-${randomUUID()}` },
  })
}

export async function createPerson(prisma: PrismaClient, accountId: string) {
  return prisma.personProfile.create({
    data: {
      accountId,
      name: 'Test person',
      dateOfBirth: new Date('1990-01-01'),
    },
  })
}

export async function createPlan(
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

export async function addParticipant(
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

export const PATH_TO: Record<PlanStatus, PlanStatus[]> = {
  DRAFT: [],
  SAVED: ['SAVED'],
  ACTIVE: ['SAVED', 'ACTIVE'],
  ARCHIVED: ['ARCHIVED'],
}

export async function moveTo(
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

export function archivePlan(prisma: PrismaClient, planId: string) {
  return prisma.mealPlan.update({
    where: { id: planId },
    data: {
      status: 'ARCHIVED',
      archivedAt: new Date(),
      currentRevision: { increment: 1 },
    },
  })
}

export async function publishedRecipeVersion(
  prisma: PrismaClient,
  overrides: Partial<Prisma.RecipeVersionUncheckedCreateInput> = {},
) {
  const { version } = await createDraftVersionWithContent(prisma, overrides)
  await reviewRecipeVersion(prisma, version.id)
  return prisma.recipeVersion.update({
    where: { id: version.id },
    data: { status: 'PUBLISHED' },
  })
}

export const MEAL_TOTALS = {
  kcal: 500,
  targetKcal: 540,
  deviationRatio: -0.074,
  bound: null,
} satisfies Prisma.InputJsonObject

import type { PrismaClient } from '../generated/prisma/client.js'

const ARCHIVED_PLANS = { status: 'ARCHIVED' } as const

export function countArchivedPlans({ mealPlan }: PrismaClient) {
  return mealPlan.count({ where: ARCHIVED_PLANS })
}

export async function deleteArchivedPlans({ mealPlan }: PrismaClient) {
  const { count } = await mealPlan.deleteMany({ where: ARCHIVED_PLANS })
  return count
}

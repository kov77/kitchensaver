import type { Prisma } from '../generated/prisma/client.js'
import { PARTICIPANT_ORDER } from './constants.js'
import { planNotFound, planRevisionConflict } from './plans.errors.js'

export async function lockPlan(
  tx: Prisma.TransactionClient,
  accountId: string,
  id: string,
) {
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM meal_plan
    WHERE id = ${id}::uuid AND "accountId" = ${accountId}::uuid
    FOR NO KEY UPDATE`
  if (locked.length === 0) throw planNotFound()
  return tx.mealPlan.findFirstOrThrow({
    where: { id, accountId },
    include: { participants: { orderBy: PARTICIPANT_ORDER } },
  })
}

export async function raiseRevision(
  tx: Prisma.TransactionClient,
  accountId: string,
  id: string,
  expectedRevision: number,
  fields: Prisma.MealPlanUpdateManyMutationInput = {},
) {
  const { count } = await tx.mealPlan.updateMany({
    where: { id, accountId, currentRevision: expectedRevision },
    data: { ...fields, currentRevision: { increment: 1 } },
  })
  if (count === 0) throw planRevisionConflict(expectedRevision)
}

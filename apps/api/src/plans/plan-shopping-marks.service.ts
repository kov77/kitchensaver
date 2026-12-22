import {
  type FoodState,
  OUTPUT_DECIMALS,
  roundTo,
} from '@kitchensaver/nutrition'
import { Injectable } from '@nestjs/common'

import { foodNotFound } from '../catalog/catalog.errors.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { lockPlan } from './plan-locks.js'
import type {
  DeleteShoppingMarkQuery,
  PutShoppingMarkRequest,
} from './plan-shopping-marks.dto.js'
import { toShoppingMark } from './plan-shopping-presenter.js'
import { planArchived, shoppingMarkConflict } from './plans.errors.js'

interface MarkKey {
  planId: string
  foodKey: string
  form: FoodState
}

@Injectable()
export class PlanShoppingMarksService {
  constructor(private readonly prisma: PrismaService) {}

  put(
    accountId: string,
    { planId, foodKey, form }: MarkKey,
    { state, requiredG, optionalG, revision }: PutShoppingMarkRequest,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const plan = await lockPlan(tx, accountId, planId)
      if (plan.status === 'ARCHIVED') throw planArchived()
      const { food, shoppingMark } = tx
      const known = await food.findUnique({ where: { key: foodKey } })
      if (!known) throw foodNotFound()
      const where = { planId_foodKey_form: { planId, foodKey, form } }
      const current = await shoppingMark.findUnique({ where })
      if ((current?.revision ?? null) !== revision) {
        throw shoppingMarkConflict(current ? toShoppingMark(current) : null)
      }
      const amounts = {
        state,
        requiredG: roundTo(requiredG, OUTPUT_DECIMALS.grams),
        optionalG: roundTo(optionalG, OUTPUT_DECIMALS.grams),
      }
      const stored = current
        ? await shoppingMark.update({
            where,
            data: {
              ...amounts,
              revision: { increment: 1 },
              markedAt: new Date(),
            },
          })
        : await shoppingMark.create({
            data: { planId, accountId, foodKey, form, ...amounts },
          })
      return toShoppingMark(stored)
    })
  }

  remove(
    accountId: string,
    { planId, foodKey, form }: MarkKey,
    { revision }: DeleteShoppingMarkQuery,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const plan = await lockPlan(tx, accountId, planId)
      if (plan.status === 'ARCHIVED') throw planArchived()
      const { shoppingMark } = tx
      const where = { planId_foodKey_form: { planId, foodKey, form } }
      const current = await shoppingMark.findUnique({ where })
      if (!current) return
      if (current.revision !== revision) {
        throw shoppingMarkConflict(toShoppingMark(current))
      }
      await shoppingMark.delete({ where })
    })
  }
}

import { Injectable } from '@nestjs/common'

import { PrismaService } from '../prisma/prisma.service.js'
import { SHOPPING_ITEM_LIMITS } from './constants.js'
import { lockPlan } from './plan-locks.js'
import type {
  DeleteShoppingItemQuery,
  PutShoppingItemRequest,
} from './plan-shopping-items.dto.js'
import { toShoppingManualItem } from './plan-shopping-presenter.js'
import {
  planArchived,
  shoppingItemConflict,
  shoppingItemLimitReached,
} from './plans.errors.js'

interface ItemKey {
  planId: string
  itemId: string
}

@Injectable()
export class PlanShoppingItemsService {
  constructor(private readonly prisma: PrismaService) {}

  put(
    accountId: string,
    { planId, itemId }: ItemKey,
    { name, quantity, collected, revision }: PutShoppingItemRequest,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const plan = await lockPlan(tx, accountId, planId)
      if (plan.status === 'ARCHIVED') throw planArchived()
      const { shoppingManualItem } = tx
      const where = { planId_id: { planId, id: itemId } }
      const current = await shoppingManualItem.findUnique({ where })
      if ((current?.revision ?? null) !== revision) {
        throw shoppingItemConflict(
          current ? toShoppingManualItem(current) : null,
        )
      }
      const collectedAt = collected
        ? (current?.collectedAt ?? new Date())
        : null
      if (current) {
        const updated = await shoppingManualItem.update({
          where,
          data: { name, quantity, collectedAt, revision: { increment: 1 } },
        })
        return toShoppingManualItem(updated)
      }
      const stored = await shoppingManualItem.count({ where: { planId } })
      if (stored >= SHOPPING_ITEM_LIMITS.perPlan) {
        throw shoppingItemLimitReached(SHOPPING_ITEM_LIMITS.perPlan)
      }
      const created = await shoppingManualItem.create({
        data: { planId, id: itemId, accountId, name, quantity, collectedAt },
      })
      return toShoppingManualItem(created)
    })
  }

  remove(
    accountId: string,
    { planId, itemId }: ItemKey,
    { revision }: DeleteShoppingItemQuery,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const plan = await lockPlan(tx, accountId, planId)
      if (plan.status === 'ARCHIVED') throw planArchived()
      const { shoppingManualItem } = tx
      const where = { planId_id: { planId, id: itemId } }
      const current = await shoppingManualItem.findUnique({ where })
      if (!current) return
      if (current.revision !== revision) {
        throw shoppingItemConflict(toShoppingManualItem(current))
      }
      await shoppingManualItem.delete({ where })
    })
  }
}

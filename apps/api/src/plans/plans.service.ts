import { Injectable } from '@nestjs/common'

import type { Prisma } from '../generated/prisma/client.js'
import { CatalogService } from '../catalog/catalog.service.js'
import {
  hashRequest,
  idempotencyKeyReused,
  idempotencyWindowStart,
} from '../common/idempotency.js'
import { encodeCursor } from '../common/pagination.js'
import { PeopleService } from '../people/people.service.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { PLAN_DETAIL_INCLUDE, PLAN_SUMMARY_SELECT } from './constants.js'
import {
  assertConsistentParticipantOperations,
  assertPlanComposition,
  changedPlanFields,
  nextConfig,
} from './plan-changes.js'
import { buildStoredConfig, storedPlanConfigSchema } from './plan-config.js'
import {
  type KcalOverrideFields,
  type KcalOverrideInput,
  resolveKcalOverride,
} from './plan-kcal.js'
import { buildParticipantRows } from './plan-participants.js'
import {
  type PlanDetailRow,
  toPlanDetail,
  toPlanSummary,
} from './plan-presenter.js'
import { goalSnapshotSchema } from './plan-snapshots.js'
import type {
  CreatePlanRequest,
  DiscardPlanRequest,
  ListPlansQuery,
  UpdatePlanRequest,
} from './plans.dto.js'
import {
  planArchived,
  participantNotInPlan,
  planNotDraft,
  planNotFound,
  planRevisionConflict,
} from './plans.errors.js'
import { lockPlan, raiseRevision } from './plan-locks.js'
import { toDbDate } from '../common/dates.js'

const LIST_FILTERS = {
  open: { status: { not: 'ARCHIVED' } },
  saved: { status: { in: ['SAVED', 'ACTIVE'] } },
  drafts: { status: 'DRAFT' },
  archived: { status: 'ARCHIVED' },
  all: {},
} satisfies Record<ListPlansQuery['status'], Prisma.MealPlanWhereInput>

const NO_OVERRIDE: KcalOverrideFields = {
  dailyKcalOverride: null,
  kcalWarningConfirmedFor: null,
}

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly people: PeopleService,
    private readonly catalog: CatalogService,
  ) {}

  async list(accountId: string, { status, limit, cursor }: ListPlansQuery) {
    const rows = await this.prisma.mealPlan.findMany({
      where: {
        accountId,
        ...LIST_FILTERS[status],
        ...(cursor === undefined ? {} : { id: { lt: cursor } }),
      },
      select: PLAN_SUMMARY_SELECT,
      orderBy: { id: 'desc' },
      take: limit + 1,
    })
    const page = rows.slice(0, limit)
    const lastItem = page.at(-1)
    return {
      items: page.map(toPlanSummary),
      nextCursor:
        rows.length > limit && lastItem ? encodeCursor(lastItem.id) : null,
    }
  }

  async get(accountId: string, id: string) {
    const plan = await this.prisma.mealPlan.findFirst({
      where: { id, accountId },
      include: PLAN_DETAIL_INCLUDE,
    })
    if (!plan) throw planNotFound()
    return this.present(plan)
  }

  async create(
    accountId: string,
    idempotencyKey: string,
    request: CreatePlanRequest,
  ) {
    const {
      label,
      participantIds,
      kcalOverrides,
      periodStart,
      days,
      timezone,
      mealTypes,
      modes,
      extraPortions,
    } = request
    assertPlanComposition(participantIds.length, extraPortions, modes.macroFit)
    const requestHash = hashRequest(request)
    const plan = await this.people.withAccountLock(accountId, async (tx) => {
      await tx.planCreateRequest.deleteMany({
        where: {
          accountId,
          createdAt: { lt: idempotencyWindowStart(new Date()) },
        },
      })
      const earlier = await tx.planCreateRequest.findUnique({
        where: { accountId_idempotencyKey: { accountId, idempotencyKey } },
        select: { requestHash: true, planId: true },
      })
      if (earlier) {
        if (earlier.requestHash !== requestHash) throw idempotencyKeyReused()
        return this.findDetail(tx, accountId, earlier.planId)
      }
      const overrides = new Map<string, KcalOverrideInput>()
      for (const override of kcalOverrides) {
        if (!participantIds.includes(override.personId)) {
          throw participantNotInPlan(override.personId)
        }
        overrides.set(override.personId, override)
      }
      const rows = await this.buildRows(
        tx,
        accountId,
        participantIds,
        overrides,
      )
      const { id } = await tx.mealPlan.create({
        data: {
          accountId,
          label,
          periodStartDate: toDbDate(periodStart),
          periodDays: days,
          timezone,
          config: buildStoredConfig(mealTypes, modes),
          extraPortions,
        },
        select: { id: true },
      })
      await tx.planParticipant.createMany({
        data: rows.map((row) => ({ planId: id, accountId, ...row })),
      })
      await tx.planCreateRequest.create({
        data: { accountId, idempotencyKey, requestHash, planId: id },
      })
      return this.findDetail(tx, accountId, id)
    })
    return this.present(plan)
  }

  async update(accountId: string, id: string, request: UpdatePlanRequest) {
    const plan = await this.people.withAccountLock(accountId, async (tx) => {
      const current = await lockPlan(tx, accountId, id)
      if (current.status === 'ARCHIVED') throw planArchived()
      if (current.currentRevision !== request.revision) {
        throw planRevisionConflict(current.currentRevision)
      }
      const { participants } = current
      const { addParticipantIds = [], removeParticipantIds = [] } = request
      const participantCount = assertConsistentParticipantOperations(
        request,
        participants.map(({ personId }) => personId),
      )
      const currentConfig = storedPlanConfigSchema.parse(current.config)
      const upcomingConfig = nextConfig(currentConfig, request)
      assertPlanComposition(
        participantCount,
        request.extraPortions ?? current.extraPortions,
        upcomingConfig.modes.macroFit,
      )
      const fields = changedPlanFields(
        current,
        currentConfig,
        upcomingConfig,
        request,
      )

      const overridesByPerson = new Map(
        (request.kcalOverrides ?? []).map((override) => [
          override.personId,
          override,
        ]),
      )
      const addedOverrides = new Map<string, KcalOverrideInput>()
      for (const personId of addParticipantIds) {
        const override = overridesByPerson.get(personId)
        if (override && override.dailyKcal !== null) {
          addedOverrides.set(personId, {
            dailyKcal: override.dailyKcal,
            warningConfirmedFor: override.warningConfirmedFor,
          })
        }
      }
      const newRows = await this.buildRows(
        tx,
        accountId,
        addParticipantIds,
        addedOverrides,
      )

      const overrideChanges = participants.flatMap((participant) => {
        const override = overridesByPerson.get(participant.personId)
        if (!override) return []
        const next = this.nextOverride(participant, override)
        const isChanged =
          next.dailyKcalOverride !== participant.dailyKcalOverride ||
          next.kcalWarningConfirmedFor !== participant.kcalWarningConfirmedFor
        return isChanged ? [{ personId: participant.personId, ...next }] : []
      })

      const hasChange =
        Object.keys(fields).length > 0 ||
        removeParticipantIds.length > 0 ||
        newRows.length > 0 ||
        overrideChanges.length > 0
      if (!hasChange) return this.findDetail(tx, accountId, id)

      const changesWhatMealsDependOn =
        removeParticipantIds.length > 0 ||
        newRows.length > 0 ||
        overrideChanges.length > 0 ||
        fields.periodStartDate !== undefined ||
        fields.periodDays !== undefined ||
        fields.extraPortions !== undefined ||
        [...upcomingConfig.mealTypes].sort().join() !==
          [...currentConfig.mealTypes].sort().join()
      if (changesWhatMealsDependOn) {
        await tx.planMeal.deleteMany({ where: { planId: id, accountId } })
      }

      if (removeParticipantIds.length > 0) {
        await tx.planParticipant.deleteMany({
          where: {
            planId: id,
            accountId,
            personId: { in: removeParticipantIds },
          },
        })
      }
      if (newRows.length > 0) {
        await tx.planParticipant.createMany({
          data: newRows.map((row) => ({ planId: id, accountId, ...row })),
        })
      }
      for (const { personId, ...override } of overrideChanges) {
        await tx.planParticipant.updateMany({
          where: { planId: id, accountId, personId },
          data: override,
        })
      }
      await raiseRevision(tx, accountId, id, request.revision, fields)
      return this.findDetail(tx, accountId, id)
    })
    return this.present(plan)
  }

  async discard(
    accountId: string,
    id: string,
    { revision }: DiscardPlanRequest,
  ) {
    const plan = await this.people.withAccountLock(accountId, async (tx) => {
      const current = await lockPlan(tx, accountId, id)
      if (current.status !== 'DRAFT') throw planNotDraft(current.status)
      if (current.currentRevision !== revision) {
        throw planRevisionConflict(current.currentRevision)
      }
      await raiseRevision(tx, accountId, id, revision, {
        status: 'ARCHIVED',
        archivedAt: new Date(),
      })
      return this.findDetail(tx, accountId, id)
    })
    return this.present(plan)
  }

  async archive(accountId: string, id: string) {
    const plan = await this.people.withAccountLock(accountId, async (tx) => {
      const current = await lockPlan(tx, accountId, id)
      if (current.status !== 'ARCHIVED') {
        await raiseRevision(tx, accountId, id, current.currentRevision, {
          status: 'ARCHIVED',
          archivedAt: new Date(),
        })
      }
      return this.findDetail(tx, accountId, id)
    })
    return this.present(plan)
  }

  private async buildRows(
    tx: Prisma.TransactionClient,
    accountId: string,
    personIds: string[],
    overrides: Map<string, KcalOverrideInput>,
  ) {
    if (personIds.length === 0) return []
    const people = await this.people.loadForPlanning(tx, accountId, personIds)
    return buildParticipantRows(people, personIds, overrides)
  }

  private nextOverride(
    {
      dailyKcalOverride,
      kcalWarningConfirmedFor,
      goalSnapshot,
      personId,
    }: {
      personId: string
      goalSnapshot: Prisma.JsonValue
    } & KcalOverrideFields,
    {
      dailyKcal,
      warningConfirmedFor,
    }: {
      dailyKcal: number | null
      warningConfirmedFor?: number | undefined
    },
  ): KcalOverrideFields {
    if (dailyKcal === null) return NO_OVERRIDE
    if (dailyKcal === dailyKcalOverride) {
      return { dailyKcalOverride, kcalWarningConfirmedFor }
    }
    const { maintenanceKcal } = goalSnapshotSchema.parse(goalSnapshot)
    return resolveKcalOverride(
      personId,
      { dailyKcal, warningConfirmedFor },
      maintenanceKcal,
    )
  }

  async present(plan: PlanDetailRow) {
    const recipes = await this.catalog.describeVersions(
      plan.meals.map(({ recipeVersionId }) => recipeVersionId),
    )
    return toPlanDetail(plan, recipes)
  }

  findDetail(tx: Prisma.TransactionClient, accountId: string, id: string) {
    return tx.mealPlan.findFirstOrThrow({
      where: { id, accountId },
      include: PLAN_DETAIL_INCLUDE,
    })
  }
}

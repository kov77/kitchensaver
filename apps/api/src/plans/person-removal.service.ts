import { Injectable } from '@nestjs/common'

import { toIsoDate } from '../common/dates.js'
import type { Prisma } from '../generated/prisma/client.js'
import { personNotFound } from '../people/people.errors.js'
import { PeopleService } from '../people/people.service.js'
import { PrismaService } from '../prisma/prisma.service.js'
import type {
  PersonRemovalPlanDto,
  PersonRemovalPreviewDto,
  RemovePersonRequest,
} from './person-removal.dto.js'
import { storedPlanConfigSchema } from './plan-config.js'
import { lockPlan, raiseRevision } from './plan-locks.js'
import { personRemovalChanged } from './plans.errors.js'

type AffectedPlan = {
  id: string
  label: string | null
  periodStartDate: Date
  periodDays: number
  status: PersonRemovalPlanDto['status']
  currentRevision: number
  extraPortions: number
  config: Prisma.JsonValue
  _count: { participants: number; meals: number }
}

function toRemovalPlan({
  id,
  label,
  periodStartDate,
  periodDays,
  status,
  currentRevision,
  extraPortions,
  config,
  _count: { participants, meals },
}: AffectedPlan): PersonRemovalPlanDto {
  const { macroFit } = storedPlanConfigSchema.parse(config).modes
  const hasOtherParticipants = participants > 1
  const keepsMeals = hasOtherParticipants || (extraPortions > 0 && !macroFit)
  return {
    planId: id,
    label,
    periodStart: toIsoDate(periodStartDate),
    days: periodDays,
    status,
    revision: currentRevision,
    mealCount: meals,
    outcome: keepsMeals ? 'KEEPS_MEALS' : 'ARCHIVES_PLAN',
  }
}

function matchesPreview(
  previewPlans: readonly PersonRemovalPlanDto[],
  requested: RemovePersonRequest['plans'],
) {
  if (previewPlans.length !== requested.length) return false
  const revisions = new Map(
    requested.map(({ planId, revision }) => [planId, revision]),
  )
  return previewPlans.every(
    ({ planId, revision }) => revisions.get(planId) === revision,
  )
}

async function loadPreview(
  { personProfile }: Prisma.TransactionClient,
  accountId: string,
  personId: string,
): Promise<PersonRemovalPreviewDto> {
  const person = await personProfile.findFirst({
    where: { id: personId, accountId },
    select: {
      name: true,
      planParticipations: {
        where: { plan: { status: { not: 'ARCHIVED' } } },
        orderBy: { planId: 'asc' },
        select: {
          plan: {
            select: {
              id: true,
              label: true,
              periodStartDate: true,
              periodDays: true,
              status: true,
              currentRevision: true,
              extraPortions: true,
              config: true,
              _count: { select: { participants: true, meals: true } },
            },
          },
        },
      },
    },
  })
  if (!person) throw personNotFound()
  const otherProfiles = await personProfile.count({
    where: { accountId, id: { not: personId } },
  })
  return {
    personId,
    name: person.name,
    isLastProfile: otherProfiles === 0,
    plans: person.planParticipations.map(({ plan }) => toRemovalPlan(plan)),
  }
}

@Injectable()
export class PersonRemovalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly people: PeopleService,
  ) {}

  preview(accountId: string, personId: string) {
    return this.prisma.$transaction((tx) =>
      loadPreview(tx, accountId, personId),
    )
  }

  async remove(
    accountId: string,
    personId: string,
    { plans }: RemovePersonRequest,
  ) {
    await this.people.withAccountLock(accountId, async (tx) => {
      const preview = await loadPreview(tx, accountId, personId)
      if (!matchesPreview(preview.plans, plans)) {
        throw personRemovalChanged(preview)
      }
      for (const { planId, revision, outcome } of preview.plans) {
        await lockPlan(tx, accountId, planId)
        await raiseRevision(
          tx,
          accountId,
          planId,
          revision,
          outcome === 'ARCHIVES_PLAN'
            ? { status: 'ARCHIVED', archivedAt: new Date() }
            : {},
        )
      }
      await tx.personProfile.deleteMany({ where: { id: personId, accountId } })
    })
  }
}

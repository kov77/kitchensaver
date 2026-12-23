import { ApiProperty } from '@nestjs/swagger'
import * as zod from 'zod'

import { hasUniqueValues } from '../common/collections.js'
import { PlanStatus } from '../generated/prisma/client.js'
import { MAX_REMOVAL_PLANS, REMOVAL_OUTCOMES } from './constants.js'

export const removePersonSchema = zod.strictObject({
  plans: zod
    .array(
      zod.strictObject({
        planId: zod.uuid(),
        revision: zod.number().int().min(1),
      }),
    )
    .max(MAX_REMOVAL_PLANS)
    .refine((plans) => hasUniqueValues(plans.map(({ planId }) => planId)), {
      message: 'Plans must be unique',
    }),
})

export type RemovePersonRequest = zod.infer<typeof removePersonSchema>

export type RemovalOutcome = (typeof REMOVAL_OUTCOMES)[number]

export class PersonRemovalPlanDto {
  @ApiProperty({ format: 'uuid' }) planId: string
  @ApiProperty({ type: String, nullable: true }) label: string | null
  @ApiProperty({ type: String, format: 'date' }) periodStart: string
  @ApiProperty() days: number
  @ApiProperty({ enum: PlanStatus }) status: PlanStatus
  @ApiProperty() revision: number
  @ApiProperty({ description: 'Number of chosen meals' }) mealCount: number
  @ApiProperty({
    enum: REMOVAL_OUTCOMES,
    description:
      'KEEPS_MEALS: others remain, or extra portions remain in a plan without macro fit, and the meals stay; DELETES_PLAN: otherwise the plan is deleted for good with its meals and shopping list',
  })
  outcome: RemovalOutcome
}

export class PersonRemovalPreviewDto {
  @ApiProperty({ format: 'uuid' }) personId: string
  @ApiProperty() name: string
  @ApiProperty({
    description: 'True when no other profile of the account would remain',
  })
  isLastProfile: boolean
  @ApiProperty({ type: PersonRemovalPlanDto, isArray: true })
  plans: PersonRemovalPlanDto[]
}

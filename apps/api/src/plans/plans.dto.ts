import { MEAL_TYPES } from '@kitchensaver/nutrition'
import { ApiProperty } from '@nestjs/swagger'
import * as zod from 'zod'

import { CatalogImageDto } from '../catalog-images/catalog-images.dto.js'
import { nameSchema } from '../common/name.schema.js'
import { pageQueryShape } from '../common/constants.js'
import {
  AllergenCode,
  AllergyStatus,
  GoalMode,
  GoalType,
  PlanMealStatus,
  PlanStatus,
} from '../generated/prisma/client.js'
import {
  BUDGET_TIERS,
  MAX_EXTRA_PORTIONS,
  MAX_PLAN_DAYS,
  MAX_PLAN_PARTICIPANTS,
  PANTRY_MODES,
  PLAN_LIST_FILTERS,
  QUICK_MINUTES,
} from './constants.js'
import {
  mealTypesSchema,
  planModesSchema,
  timezoneSchema,
} from './plan-config.js'

const MAX_DAILY_KCAL = 10_000

const personIdsSchema = (maxLength: number) =>
  zod
    .array(zod.uuid())
    .max(maxLength)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'Person ids must be unique',
    })

const createOverrideSchema = zod.strictObject({
  personId: zod.uuid(),
  dailyKcal: zod.number().int().positive().max(MAX_DAILY_KCAL),
  warningConfirmedFor: zod.number().int().optional(),
})

const updateOverrideSchema = zod.strictObject({
  personId: zod.uuid(),
  dailyKcal: zod.number().int().positive().max(MAX_DAILY_KCAL).nullable(),
  warningConfirmedFor: zod.number().int().optional(),
})

function hasUniquePersonIds(overrides: { personId: string }[]) {
  return (
    new Set(overrides.map(({ personId }) => personId)).size === overrides.length
  )
}

const periodStartSchema = zod.iso.date()

const daysSchema = zod.number().int().min(1).max(MAX_PLAN_DAYS)

const extraPortionsSchema = zod.number().int().min(0).max(MAX_EXTRA_PORTIONS)

export const createPlanSchema = zod.strictObject({
  label: nameSchema.optional(),
  participantIds: personIdsSchema(MAX_PLAN_PARTICIPANTS),
  kcalOverrides: zod
    .array(createOverrideSchema)
    .max(MAX_PLAN_PARTICIPANTS)
    .refine(hasUniquePersonIds, { message: 'Person ids must be unique' })
    .default([]),
  periodStart: periodStartSchema,
  days: daysSchema,
  timezone: timezoneSchema,
  mealTypes: mealTypesSchema,
  modes: planModesSchema.prefault({}),
  extraPortions: extraPortionsSchema.default(0),
})

export const updatePlanSchema = zod
  .strictObject({
    revision: zod.number().int().min(1),
    label: nameSchema.nullable().optional(),
    status: zod.enum(['DRAFT', 'SAVED', 'ACTIVE']).optional(),
    periodStart: periodStartSchema.optional(),
    days: daysSchema.optional(),
    timezone: timezoneSchema.optional(),
    mealTypes: mealTypesSchema.optional(),
    modes: planModesSchema.optional(),
    extraPortions: extraPortionsSchema.optional(),
    addParticipantIds: personIdsSchema(MAX_PLAN_PARTICIPANTS).optional(),
    removeParticipantIds: personIdsSchema(MAX_PLAN_PARTICIPANTS).optional(),
    kcalOverrides: zod
      .array(updateOverrideSchema)
      .max(MAX_PLAN_PARTICIPANTS)
      .refine(hasUniquePersonIds, { message: 'Person ids must be unique' })
      .optional(),
  })
  .refine(
    ({ revision: _revision, ...changes }) =>
      Object.values(changes).some((value) => value !== undefined),
    { message: 'Provide at least one field to change' },
  )

export const deletePlanQuerySchema = zod.strictObject({
  revision: zod.coerce.number().int().min(1),
})

export const listPlansQuerySchema = zod.object({
  status: zod.enum(PLAN_LIST_FILTERS).default('open'),
  ...pageQueryShape,
})

export type CreatePlanRequest = zod.infer<typeof createPlanSchema>
export type UpdatePlanRequest = zod.infer<typeof updatePlanSchema>
export type ListPlansQuery = zod.infer<typeof listPlansQuerySchema>
export type DeletePlanQuery = zod.infer<typeof deletePlanQuerySchema>

export class PlanModesDto {
  @ApiProperty({ enum: QUICK_MINUTES, nullable: true, type: Number })
  maxCookingMinutes: number | null
  @ApiProperty({ enum: BUDGET_TIERS, nullable: true, type: String })
  budgetTier: string | null
  @ApiProperty({ enum: PANTRY_MODES, nullable: true, type: String })
  pantryMode: string | null
  @ApiProperty() macroFit: boolean
  @ApiProperty() variety: boolean
  @ApiProperty() prepAhead: boolean
}

export class PlanSummaryDto {
  @ApiProperty({ format: 'uuid' }) id: string
  @ApiProperty({ type: String, nullable: true }) label: string | null
  @ApiProperty({ enum: PlanStatus }) status: PlanStatus
  @ApiProperty({ format: 'date' }) periodStart: string
  @ApiProperty() days: number
  @ApiProperty() timezone: string
  @ApiProperty() participantCount: number
  @ApiProperty({
    description:
      'Number of chosen meals; 0 for a draft that nothing was chosen for',
  })
  mealCount: number
  @ApiProperty() extraPortions: number
  @ApiProperty({ description: 'Raised by 1 on every real change' })
  revision: number
  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt: string | null
  @ApiProperty({ format: 'date-time' }) createdAt: string
  @ApiProperty({ format: 'date-time' }) updatedAt: string
}

export class PlanListDto {
  @ApiProperty({ type: PlanSummaryDto, isArray: true })
  items: PlanSummaryDto[]
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Pass as cursor to get the next page; null on the last page',
  })
  nextCursor: string | null
}

export class PlanGoalSnapshotDto {
  @ApiProperty({ enum: GoalMode }) mode: GoalMode
  @ApiProperty({ enum: GoalType }) goalType: GoalType
  @ApiProperty() dailyKcal: number
  @ApiProperty({ type: Number, nullable: true }) proteinG: number | null
  @ApiProperty({ type: Number, nullable: true }) fatG: number | null
  @ApiProperty({ type: Number, nullable: true }) carbsG: number | null
  @ApiProperty({ type: Number, nullable: true }) maintenanceKcal: number | null
  @ApiProperty() goalRevision: number
}

export class PlanAllergySnapshotDto {
  @ApiProperty({ enum: AllergenCode }) allergenCode: AllergenCode
  @ApiProperty({ type: String, nullable: true }) customLabel: string | null
  @ApiProperty() normalizedLabel: string
}

export class PlanExclusionSnapshotDto {
  @ApiProperty() ingredientName: string
  @ApiProperty() normalizedName: string
}

export class PlanRestrictionsSnapshotDto {
  @ApiProperty({ enum: AllergyStatus }) allergyStatus: AllergyStatus
  @ApiProperty({ type: PlanAllergySnapshotDto, isArray: true })
  allergies: PlanAllergySnapshotDto[]
  @ApiProperty({ type: PlanExclusionSnapshotDto, isArray: true })
  exclusions: PlanExclusionSnapshotDto[]
}

export class PlanPreferenceSnapshotDto {
  @ApiProperty() ingredientName: string
  @ApiProperty() normalizedName: string
  @ApiProperty() rating: number
}

export class PlanEffectiveTargetsDto {
  @ApiProperty() dailyKcal: number
  @ApiProperty({ type: Number, nullable: true }) proteinG: number | null
  @ApiProperty({ type: Number, nullable: true }) fatG: number | null
  @ApiProperty({ type: Number, nullable: true }) carbsG: number | null
}

export class PlanParticipantDto {
  @ApiProperty({ format: 'uuid' }) personId: string
  @ApiProperty() name: string
  @ApiProperty({ format: 'date-time' }) selectedAt: string
  @ApiProperty({ type: PlanGoalSnapshotDto }) goal: PlanGoalSnapshotDto
  @ApiProperty({ type: PlanRestrictionsSnapshotDto })
  restrictions: PlanRestrictionsSnapshotDto
  @ApiProperty({ type: PlanPreferenceSnapshotDto, isArray: true })
  preferences: PlanPreferenceSnapshotDto[]
  @ApiProperty({ type: Number, nullable: true })
  dailyKcalOverride: number | null
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'The override value whose warning was confirmed',
  })
  kcalWarningConfirmedFor: number | null
  @ApiProperty({
    type: PlanEffectiveTargetsDto,
    description:
      'Targets used for this plan; macros are the goal macros scaled to the override, never stored',
  })
  effectiveTargets: PlanEffectiveTargetsDto
}

export class PlanMealRecipeDto {
  @ApiProperty({
    format: 'uuid',
    description: 'The stable recipe, as used by favorites and Not For Me',
  })
  recipeId: string
  @ApiProperty({ format: 'uuid' }) recipeVersionId: string
  @ApiProperty() slug: string
  @ApiProperty() version: number
  @ApiProperty({ description: 'English title; translations come later' })
  title: string
  @ApiProperty() cuisine: string
  @ApiProperty() totalMinutes: number
  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Energy of one standard serving; null when the recipe has no complete values',
  })
  kcalPerServing: number | null
  @ApiProperty({
    type: CatalogImageDto,
    isArray: true,
    description:
      'Pictures of this exact recipe version, smallest first; empty when there is none',
  })
  images: CatalogImageDto[]
}

export class PlanMealPortionDto {
  @ApiProperty({ format: 'uuid' }) personId: string
  @ApiProperty({
    description: 'Servings of the recipe, 0.5 to 2 on a step of 0.25',
  })
  factor: number
  @ApiProperty() kcal: number
  @ApiProperty() targetKcal: number
  @ApiProperty({
    description: 'Signed, measured on the portion that is served',
  })
  deviationRatio: number
  @ApiProperty({ enum: ['MIN', 'MAX'], nullable: true, type: String })
  bound: string | null
}

export class PlanMealDto {
  @ApiProperty({ format: 'uuid' }) id: string
  @ApiProperty({ format: 'date' }) mealDate: string
  @ApiProperty({ enum: MEAL_TYPES }) mealType: string
  @ApiProperty({ enum: PlanMealStatus }) status: PlanMealStatus
  @ApiProperty({ type: PlanMealRecipeDto }) recipe: PlanMealRecipeDto
  @ApiProperty({ description: 'Sum of the portions plus the extra portions' })
  servingsNeeded: number
  @ApiProperty({ type: PlanMealPortionDto, isArray: true })
  portions: PlanMealPortionDto[]
}

export class PlanDetailDto extends PlanSummaryDto {
  @ApiProperty({ enum: MEAL_TYPES, isArray: true }) mealTypes: string[]
  @ApiProperty({ type: PlanModesDto }) modes: PlanModesDto
  @ApiProperty({ type: PlanParticipantDto, isArray: true })
  participants: PlanParticipantDto[]
  @ApiProperty({ type: PlanMealDto, isArray: true }) meals: PlanMealDto[]
}

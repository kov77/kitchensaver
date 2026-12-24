import {
  MEAL_TYPES,
  MENU_EMPHASES,
  MENU_LIMITS,
  MENU_UNFILLED_REASONS,
} from '@kitchensaver/nutrition'
import {
  ApiExtraModels,
  ApiProperty,
  type ApiPropertyOptions,
  getSchemaPath,
} from '@nestjs/swagger'
import * as zod from 'zod'

import {
  MAX_EXCLUDED_CANDIDATES_PER_SLOT,
  MIN_MENU_VARIANTS,
} from './constants.js'
import {
  CandidateExclusionCountDto,
  CandidatePortionDto,
  CandidateWarningDto,
  mealDateSchema,
  mealTypeSchema,
} from './plan-candidates.dto.js'
import { PlanMealRecipeDto } from './plans.dto.js'

const FILLED_STATUS = 'FILLED'

const UNFILLED_STATUS = 'UNFILLED'

const MENU_WARNING_CODES = ['REPEATED_RECIPE'] as const

export const listMenusQuerySchema = zod.object({
  variants: zod.coerce
    .number()
    .int()
    .min(MIN_MENU_VARIANTS)
    .max(MENU_LIMITS.maxVariants)
    .default(MENU_LIMITS.maxVariants),
  keepMeals: zod
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
})

const selectedMenuMealSchema = zod.strictObject({
  mealDate: mealDateSchema,
  mealType: mealTypeSchema,
  candidateId: zod.uuid(),
})

function hasUniqueSlots(
  meals: readonly { mealDate: string; mealType: string }[],
) {
  return (
    new Set(meals.map(({ mealDate, mealType }) => `${mealDate}|${mealType}`))
      .size === meals.length
  )
}

export const selectMenuSchema = zod.strictObject({
  revision: zod.number().int().min(1),
  meals: zod
    .array(selectedMenuMealSchema)
    .min(1)
    .max(MENU_LIMITS.maxSlots)
    .refine(hasUniqueSlots, { message: 'Each meal slot can appear only once' }),
  status: zod.literal('SAVED').optional(),
})

const replacementSlotSchema = zod.strictObject({
  mealDate: mealDateSchema,
  mealType: mealTypeSchema,
  excludedCandidateIds: zod
    .array(zod.uuid())
    .max(MAX_EXCLUDED_CANDIDATES_PER_SLOT)
    .default([]),
})

export const previewReplacementsSchema = zod.strictObject({
  revision: zod.number().int().min(1),
  targetSlots: zod
    .array(replacementSlotSchema)
    .min(1)
    .max(MENU_LIMITS.maxSlots)
    .refine(hasUniqueSlots, { message: 'Each meal slot can appear only once' }),
})

export type ListMenusQuery = zod.infer<typeof listMenusQuerySchema>
export type PreviewReplacementsRequest = zod.infer<
  typeof previewReplacementsSchema
>
export type SelectMenuRequest = zod.infer<typeof selectMenuSchema>

export class MenuSlotRefDto {
  @ApiProperty({ format: 'date' }) mealDate: string
  @ApiProperty({ enum: MEAL_TYPES }) mealType: string
}

export class FilledMenuSlotDto extends MenuSlotRefDto {
  @ApiProperty({ enum: [FILLED_STATUS] }) status: typeof FILLED_STATUS
  @ApiProperty({
    description: 'True when the meal is the one already stored in the plan',
  })
  locked: boolean
  @ApiProperty({
    format: 'uuid',
    description: 'The id of the recipe version, one of the shared recipes',
  })
  candidateId: string
  @ApiProperty() servingsNeeded: number
  @ApiProperty({ type: CandidatePortionDto, isArray: true })
  portions: CandidatePortionDto[]
  @ApiProperty({ type: CandidateWarningDto, isArray: true })
  warnings: CandidateWarningDto[]
}

export class UnfilledMenuSlotDto extends MenuSlotRefDto {
  @ApiProperty({ enum: [UNFILLED_STATUS] }) status: typeof UNFILLED_STATUS
  @ApiProperty({ enum: MENU_UNFILLED_REASONS }) reason: string
}

export type MenuSlotDto = FilledMenuSlotDto | UnfilledMenuSlotDto

export class MenuWarningDto {
  @ApiProperty({ enum: MENU_WARNING_CODES }) code: string
  @ApiProperty({ format: 'uuid' }) recipeId: string
  @ApiProperty({ type: MenuSlotRefDto, isArray: true })
  slots: MenuSlotRefDto[]
}

const MENU_SLOTS_PROPERTY: ApiPropertyOptions = {
  type: 'array',
  items: {
    oneOf: [
      { $ref: getSchemaPath(FilledMenuSlotDto) },
      { $ref: getSchemaPath(UnfilledMenuSlotDto) },
    ],
    discriminator: {
      propertyName: 'status',
      mapping: {
        [FILLED_STATUS]: getSchemaPath(FilledMenuSlotDto),
        [UNFILLED_STATUS]: getSchemaPath(UnfilledMenuSlotDto),
      },
    },
  },
}

@ApiExtraModels(FilledMenuSlotDto, UnfilledMenuSlotDto)
export class MenuVariantDto {
  @ApiProperty({ enum: MENU_EMPHASES }) emphasis: string
  @ApiProperty(MENU_SLOTS_PROPERTY)
  slots: MenuSlotDto[]
  @ApiProperty({ type: MenuWarningDto, isArray: true })
  warnings: MenuWarningDto[]
}

export class MenuPoolDto {
  @ApiProperty({ enum: MEAL_TYPES }) mealType: string
  @ApiProperty({ description: 'Recipes of this meal type that were examined' })
  consideredCount: number
  @ApiProperty({ description: 'Recipes that fit these people' })
  eligibleCount: number
  @ApiProperty({ type: CandidateExclusionCountDto, isArray: true })
  excluded: CandidateExclusionCountDto[]
}

export class PlanMenusDto {
  @ApiProperty({
    description: 'The plan revision this proposal was computed against',
  })
  revision: number
  @ApiProperty({ type: MenuVariantDto, isArray: true })
  variants: MenuVariantDto[]
  @ApiProperty({
    type: PlanMealRecipeDto,
    isArray: true,
    description: 'Every recipe the variants refer to, once',
  })
  recipes: PlanMealRecipeDto[]
  @ApiProperty({ type: MenuPoolDto, isArray: true }) pools: MenuPoolDto[]
}

@ApiExtraModels(FilledMenuSlotDto, UnfilledMenuSlotDto)
export class PlanReplacementsDto {
  @ApiProperty({
    description: 'The plan revision this preview was computed against',
  })
  revision: number
  @ApiProperty({
    ...MENU_SLOTS_PROPERTY,
    description:
      'A new dish for each target slot, or the reason it has none; nothing is stored',
  })
  slots: MenuSlotDto[]
  @ApiProperty({
    type: PlanMealRecipeDto,
    isArray: true,
    description: 'Every recipe the slots refer to, once',
  })
  recipes: PlanMealRecipeDto[]
}

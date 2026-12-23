import {
  CANDIDATE_EXCLUSION_REASONS,
  CANDIDATE_WARNING_CODES,
  CHECK_VERDICTS,
  MEAL_TYPES,
} from '@kitchensaver/nutrition'
import { ApiProperty } from '@nestjs/swagger'
import * as zod from 'zod'

import { MAX_EXCLUDED_CANDIDATES_PER_SLOT } from './constants.js'
import { PlanMealRecipeDto } from './plans.dto.js'

export const mealDateSchema = zod.iso.date()

export const mealTypeSchema = zod.enum(MEAL_TYPES)

const excludedCandidateIdsSchema = zod
  .union([zod.uuid(), zod.array(zod.uuid())])
  .optional()
  .transform((value) => (value === undefined ? [] : [value].flat()))
  .pipe(zod.array(zod.uuid()).max(MAX_EXCLUDED_CANDIDATES_PER_SLOT))

export const listCandidatesQuerySchema = zod.object({
  mealDate: mealDateSchema,
  mealType: mealTypeSchema,
  excludedCandidateIds: excludedCandidateIdsSchema,
})

export const selectCandidateSchema = zod.strictObject({
  revision: zod.number().int().min(1),
  mealDate: mealDateSchema,
  mealType: mealTypeSchema,
  candidateId: zod.uuid(),
})

export type ListCandidatesQuery = zod.infer<typeof listCandidatesQuerySchema>
export type SelectCandidateRequest = zod.infer<typeof selectCandidateSchema>

export class CandidateAllergenBadgeDto {
  @ApiProperty({ type: String, isArray: true }) allergens: string[]
  @ApiProperty({ type: String, isArray: true }) mayContainAllergens: string[]
  @ApiProperty({ type: String, isArray: true }) possibleAllergens: string[]
  @ApiProperty({
    type: String,
    isArray: true,
    description: 'Ingredients whose allergen data is not verified',
  })
  unverifiedIngredientIds: string[]
}

export class CandidatePortionDto {
  @ApiProperty({ format: 'uuid' }) personId: string
  @ApiProperty() name: string
  @ApiProperty({ description: 'Servings, 0.5 to 2 on a step of 0.25' })
  factor: number
  @ApiProperty() kcal: number
  @ApiProperty() targetKcal: number
  @ApiProperty({
    description: 'Signed, measured on the portion that is served',
  })
  deviationRatio: number
  @ApiProperty({ enum: ['MIN', 'MAX'], nullable: true, type: String })
  bound: string | null
  @ApiProperty({
    enum: CHECK_VERDICTS,
    description:
      'Always NO_KNOWN_CONFLICT for a candidate; it is not a guarantee of safety',
  })
  verdict: string
  @ApiProperty({ type: CandidateAllergenBadgeDto })
  badge: CandidateAllergenBadgeDto
}

export class CandidateWarningDto {
  @ApiProperty({ enum: CANDIDATE_WARNING_CODES }) code: string
  @ApiProperty({ format: 'uuid', required: false }) personId?: string
}

export class CandidateDto {
  @ApiProperty({
    format: 'uuid',
    description: 'The id of the published recipe version',
  })
  candidateId: string
  @ApiProperty({ type: PlanMealRecipeDto }) recipe: PlanMealRecipeDto
  @ApiProperty() servingsNeeded: number
  @ApiProperty() extraPortions: number
  @ApiProperty({ type: CandidatePortionDto, isArray: true })
  portions: CandidatePortionDto[]
  @ApiProperty({ type: CandidateWarningDto, isArray: true })
  warnings: CandidateWarningDto[]
}

export class CandidateExclusionCountDto {
  @ApiProperty({ enum: CANDIDATE_EXCLUSION_REASONS }) reason: string
  @ApiProperty() count: number
}

export class PlanCandidatesDto {
  @ApiProperty({ format: 'date' }) mealDate: string
  @ApiProperty({ enum: MEAL_TYPES }) mealType: string
  @ApiProperty({ type: CandidateDto, isArray: true })
  candidates: CandidateDto[]
  @ApiProperty({
    description:
      'Recipes of this meal type that were examined, without the excludedCandidateIds of the request',
  })
  consideredCount: number
  @ApiProperty({ type: CandidateExclusionCountDto, isArray: true })
  excluded: CandidateExclusionCountDto[]
}

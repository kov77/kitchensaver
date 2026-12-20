import { ApiProperty } from '@nestjs/swagger'
import * as zod from 'zod'

import { AllergyStatus } from '../generated/prisma/client.js'
import {
  BodyParametersDto,
  bodyParametersSchema,
  NutritionGoalDto,
  saveGoalSchema,
} from '../nutrition-goals/nutrition-goals.dto.js'
import { createPersonSchema, PersonDetailDto } from '../people/people.dto.js'
import { hasUniqueValues } from '../common/collections.js'
import {
  MAX_EXCLUSIONS,
  MAX_PREFERENCES,
} from '../restrictions/restriction-limits.js'
import {
  exclusionRow,
  preferenceRow,
} from '../restrictions/restriction-rows.js'
import {
  addExclusionSchema,
  addPreferenceSchema,
  AllergyDto,
  allergyListSchema,
  ExclusionDto,
  PreferenceDto,
} from '../restrictions/restrictions.dto.js'

export const onboardingSchema = createPersonSchema.extend({
  bodyParameters: bodyParametersSchema.optional(),
  goal: saveGoalSchema.optional(),
  allergies: zod.discriminatedUnion('status', [
    zod.strictObject({
      status: zod.literal(AllergyStatus.HAS_ALLERGIES),
      items: allergyListSchema,
    }),
    zod.strictObject({
      status: zod.enum(AllergyStatus).exclude([AllergyStatus.HAS_ALLERGIES]),
      warningAcknowledged: zod.literal(true),
    }),
  ]),
  exclusions: zod
    .array(addExclusionSchema)
    .max(MAX_EXCLUSIONS)
    .refine((exclusions) =>
      hasUniqueValues(
        exclusions
          .map(exclusionRow)
          .map(({ normalizedName }) => normalizedName),
      ),
    )
    .default([]),
  preferences: zod
    .array(addPreferenceSchema)
    .max(MAX_PREFERENCES)
    .refine((preferences) =>
      hasUniqueValues(
        preferences
          .map(preferenceRow)
          .map(({ normalizedName }) => normalizedName),
      ),
    )
    .default([]),
})

export type OnboardingRequest = zod.infer<typeof onboardingSchema>

export class OnboardingDto {
  @ApiProperty({ type: PersonDetailDto }) person: PersonDetailDto
  @ApiProperty({ type: NutritionGoalDto, nullable: true })
  goal: NutritionGoalDto | null
  @ApiProperty({ type: BodyParametersDto, nullable: true })
  bodyParameters: BodyParametersDto | null
  @ApiProperty({ type: AllergyDto, isArray: true }) allergies: AllergyDto[]
  @ApiProperty({ type: ExclusionDto, isArray: true })
  exclusions: ExclusionDto[]
  @ApiProperty({ type: PreferenceDto, isArray: true })
  preferences: PreferenceDto[]
}

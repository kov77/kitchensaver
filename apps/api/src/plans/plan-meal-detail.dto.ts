import { CHECK_VERDICTS, MEAL_TYPES } from '@kitchensaver/nutrition'
import { ApiProperty } from '@nestjs/swagger'

import { CandidateAllergenBadgeDto } from './plan-candidates.dto.js'
import { PlanMealStatus, PlanStatus } from '../generated/prisma/client.js'
import { RECIPE_MARK_VALUES } from '../recipe-marks/constants.js'
import type { RecipeMark } from '../recipe-marks/types.js'
import {
  MEAL_CHECK_STATUSES,
  MEAL_REVIEW_REASON_CODES,
  MEAL_WARNING_CODES,
} from './constants.js'
import type {
  MealCheckStatus,
  MealReviewReasonCode,
  MealWarningCode,
} from './types.js'
import { CatalogImageDto } from '../catalog-images/catalog-images.dto.js'

export class PlanMealCheckDto {
  @ApiProperty({
    enum: MEAL_CHECK_STATUSES,
    description: 'NOT_CHECKED when the profile of the person cannot be read',
  })
  status: MealCheckStatus
  @ApiProperty({
    enum: CHECK_VERDICTS,
    nullable: true,
    type: String,
    description: 'NO_KNOWN_CONFLICT is not a guarantee of safety',
  })
  verdict: string | null
  @ApiProperty({ type: CandidateAllergenBadgeDto, nullable: true })
  badge: CandidateAllergenBadgeDto | null
}

export class PlanMealReviewReasonDto {
  @ApiProperty({ enum: MEAL_REVIEW_REASON_CODES }) code: MealReviewReasonCode
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  personId: string | null
}

export class PlanMealReviewDto {
  @ApiProperty({
    description:
      'True when the meal must not be cooked before the reasons are resolved',
  })
  required: boolean
  @ApiProperty({ type: PlanMealReviewReasonDto, isArray: true })
  reasons: PlanMealReviewReasonDto[]
  @ApiProperty({ enum: MEAL_WARNING_CODES, isArray: true })
  warnings: MealWarningCode[]
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description:
      'When the restrictions were read from the live profiles; null when they were not checked',
  })
  checkedAt: string | null
}

export class PlanMealDetailPortionDto {
  @ApiProperty({ format: 'uuid' }) personId: string
  @ApiProperty() name: string
  @ApiProperty() factor: number
  @ApiProperty() kcal: number
  @ApiProperty() targetKcal: number
  @ApiProperty() deviationRatio: number
  @ApiProperty({ enum: ['MIN', 'MAX'], nullable: true, type: String })
  bound: string | null
  @ApiProperty({ type: Number, nullable: true }) proteinG: number | null
  @ApiProperty({ type: Number, nullable: true }) fatG: number | null
  @ApiProperty({ type: Number, nullable: true }) carbsG: number | null
  @ApiProperty({ type: PlanMealCheckDto }) check: PlanMealCheckDto
}

export class MealIngredientSourceDto {
  @ApiProperty({ enum: ['USDA_FDC', 'LABEL', 'DERIVED'] }) kind: string
  @ApiProperty() description: string
  @ApiProperty({ format: 'date' }) retrievedOn: string
  @ApiProperty({ type: String, nullable: true }) url: string | null
  @ApiProperty() isEstimate: boolean
}

export class MealIngredientSafetyDto {
  @ApiProperty() productClass: string
  @ApiProperty() minInternalTempF: number
  @ApiProperty() restMinutes: number
  @ApiProperty() sourceName: string
}

export class MealIngredientDto {
  @ApiProperty() localId: string
  @ApiProperty({
    type: CatalogImageDto,
    isArray: true,
    description: 'Pictures of this exact food revision, smallest first',
  })
  images: CatalogImageDto[]
  @ApiProperty() foodKey: string
  @ApiProperty() foodRevision: number
  @ApiProperty() name: string
  @ApiProperty({
    enum: ['MAIN', 'SIDE', 'SAUCE', 'SEASONING', 'FAT', 'GARNISH'],
  })
  role: string
  @ApiProperty() required: boolean
  @ApiProperty({ description: 'RAW, COOKED or READY as stored for the food' })
  form: string
  @ApiProperty({ description: 'Grams for the whole cooking, all servings' })
  totalGrams: number
  @ApiProperty({ type: Number, nullable: true }) displayAmount: number | null
  @ApiProperty({ type: String, nullable: true }) displayUnit: string | null
  @ApiProperty({ type: MealIngredientSourceDto })
  source: MealIngredientSourceDto
  @ApiProperty({ type: MealIngredientSafetyDto, nullable: true })
  safety: MealIngredientSafetyDto | null
}

export class MealStepDto {
  @ApiProperty({
    type: CatalogImageDto,
    isArray: true,
    description:
      'Illustrative pictures of this exact step: a technique or stage picture, or the picture of the finished dish for serving steps; empty when none is reviewed for it',
  })
  images: CatalogImageDto[]
  @ApiProperty() n: number
  @ApiProperty({ enum: ['PREP', 'COOK', 'REST', 'SERVE'] }) phase: string
  @ApiProperty() attended: boolean
  @ApiProperty() durationMinutes: number
  @ApiProperty() text: string
  @ApiProperty({ type: String, isArray: true }) ingredientIds: string[]
}

export class MealRecipeDetailDto {
  @ApiProperty({ format: 'uuid' }) recipeId: string
  @ApiProperty({ format: 'uuid' }) recipeVersionId: string
  @ApiProperty() slug: string
  @ApiProperty() version: number
  @ApiProperty({ enum: ['DRAFT', 'REVIEWED', 'PUBLISHED', 'RETIRED'] })
  status: string
  @ApiProperty() title: string
  @ApiProperty() summary: string
  @ApiProperty() cuisine: string
  @ApiProperty() difficulty: number
  @ApiProperty({ description: 'Servings of the recipe as written' })
  servings: number
  @ApiProperty() activeMinutes: number
  @ApiProperty() unattendedMinutes: number
  @ApiProperty() totalMinutes: number
  @ApiProperty() isVegetarian: boolean
  @ApiProperty() isVegan: boolean
  @ApiProperty({
    type: CatalogImageDto,
    isArray: true,
    description: 'Pictures of this exact recipe version, smallest first',
  })
  images: CatalogImageDto[]
}

export class PerServingNutritionDto {
  @ApiProperty({ type: Number, nullable: true }) kcal: number | null
  @ApiProperty({ type: Number, nullable: true }) proteinG: number | null
  @ApiProperty({ type: Number, nullable: true }) fatG: number | null
  @ApiProperty({ type: Number, nullable: true }) carbsG: number | null
}

export class NutritionProvenanceDto {
  @ApiProperty({ enum: ['RECIPE_COMPUTED', 'UNAVAILABLE'] }) method: string
  @ApiProperty({ type: Number, nullable: true })
  missingValueCount: number | null
  @ApiProperty({ type: Number, nullable: true })
  energyDifferenceRatio: number | null
  @ApiProperty({
    type: String,
    isArray: true,
    description:
      'Ingredients whose food data is an estimate from a similar product',
  })
  estimatedIngredientIds: string[]
  @ApiProperty({ type: Number, nullable: true }) portionEngineVersion:
    number | null
}

export class MealNutritionDto {
  @ApiProperty({ type: PerServingNutritionDto, nullable: true })
  perServing: PerServingNutritionDto | null
  @ApiProperty({ type: NutritionProvenanceDto })
  provenance: NutritionProvenanceDto
}

export class PlanMealDetailDto {
  @ApiProperty({ format: 'uuid' }) id: string
  @ApiProperty({ format: 'uuid' }) planId: string
  @ApiProperty({ enum: PlanStatus }) planStatus: PlanStatus
  @ApiProperty() planRevision: number
  @ApiProperty({ format: 'date' }) mealDate: string
  @ApiProperty({ enum: MEAL_TYPES }) mealType: string
  @ApiProperty({ enum: PlanMealStatus }) status: PlanMealStatus
  @ApiProperty({ type: MealRecipeDetailDto }) recipe: MealRecipeDetailDto
  @ApiProperty({
    enum: RECIPE_MARK_VALUES,
    nullable: true,
    type: String,
    description:
      'Whether the account marked the recipe as a favorite or Not For Me',
  })
  recipeMark: RecipeMark | null
  @ApiProperty({ description: 'Sum of the portions plus the extra portions' })
  servingsNeeded: number
  @ApiProperty() extraPortions: number
  @ApiProperty({ description: 'servingsNeeded divided by the recipe servings' })
  scale: number
  @ApiProperty({ type: PlanMealDetailPortionDto, isArray: true })
  portions: PlanMealDetailPortionDto[]
  @ApiProperty({ type: MealIngredientDto, isArray: true })
  ingredients: MealIngredientDto[]
  @ApiProperty({
    description:
      'True when the steps are withheld because the recipe was retired for a safety defect',
  })
  instructionsWithheld: boolean
  @ApiProperty({ type: MealStepDto, isArray: true }) steps: MealStepDto[]
  @ApiProperty({ type: MealNutritionDto }) nutrition: MealNutritionDto
  @ApiProperty({ type: PlanMealReviewDto }) review: PlanMealReviewDto
}

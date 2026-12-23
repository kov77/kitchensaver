import { ApiProperty } from '@nestjs/swagger'

import {
  MealIngredientDto,
  MealRecipeDetailDto,
  MealStepDto,
} from './plan-meal-detail.dto.js'

export class RecipePreviewDto {
  @ApiProperty({ type: MealRecipeDetailDto }) recipe: MealRecipeDetailDto
  @ApiProperty({
    type: MealIngredientDto,
    isArray: true,
    description: 'Amounts for the servings of the recipe as written',
  })
  ingredients: MealIngredientDto[]
  @ApiProperty({ type: MealStepDto, isArray: true }) steps: MealStepDto[]
}

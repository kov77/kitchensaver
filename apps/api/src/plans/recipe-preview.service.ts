import { Injectable } from '@nestjs/common'

import { CatalogService } from '../catalog/catalog.service.js'
import { recipeNotFound } from '../recipe-marks/recipe-marks.errors.js'
import { toMealIngredients, toMealRecipeDetail } from './plan-meal-presenter.js'
import type { RecipePreviewDto } from './recipe-preview.dto.js'

const RECIPE_AS_WRITTEN = 1

@Injectable()
export class RecipePreviewService {
  constructor(private readonly catalog: CatalogService) {}

  async get(recipeVersionId: string): Promise<RecipePreviewDto> {
    const recipe = await this.catalog.findMealRecipe(recipeVersionId)
    if (recipe?.status !== 'PUBLISHED') throw recipeNotFound()
    return {
      recipe: toMealRecipeDetail(recipe),
      ingredients: toMealIngredients(recipe, RECIPE_AS_WRITTEN),
      steps: recipe.steps,
    }
  }
}

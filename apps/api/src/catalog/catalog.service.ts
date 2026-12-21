import { Injectable } from '@nestjs/common'

import type { MealType } from '../generated/prisma/client.js'
import { PrismaService } from '../prisma/prisma.service.js'
import {
  MEAL_RECIPE_ARGS,
  PLANNING_LANGUAGE,
  PLANNING_RECIPE_ARGS,
} from './constants.js'
import { type MealRecipe, toMealRecipe } from './meal-recipe.js'
import {
  type PlanningRecipe,
  type RecipeSummary,
  kcalPerServingOf,
  toPlanningRecipe,
} from './planning-recipes.js'

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async findPlanningRecipes(mealType: MealType): Promise<PlanningRecipe[]> {
    const versions = await this.prisma.recipeVersion.findMany({
      where: { status: 'PUBLISHED', mealType, recipe: { kind: 'DISH' } },
      ...PLANNING_RECIPE_ARGS,
      orderBy: { id: 'asc' },
    })
    return versions.map(toPlanningRecipe)
  }

  async findPlanningRecipe(
    recipeVersionId: string,
    mealType: MealType,
  ): Promise<PlanningRecipe | null> {
    const version = await this.prisma.recipeVersion.findFirst({
      where: {
        id: recipeVersionId,
        status: 'PUBLISHED',
        mealType,
        recipe: { kind: 'DISH' },
      },
      ...PLANNING_RECIPE_ARGS,
    })
    return version ? toPlanningRecipe(version) : null
  }

  async findPlanningRecipesByIds(
    recipeVersionIds: readonly string[],
  ): Promise<PlanningRecipe[]> {
    const versions = await this.prisma.recipeVersion.findMany({
      where: {
        id: { in: [...recipeVersionIds] },
        status: 'PUBLISHED',
        recipe: { kind: 'DISH' },
      },
      ...PLANNING_RECIPE_ARGS,
      orderBy: { id: 'asc' },
    })
    return versions.map(toPlanningRecipe)
  }

  async findMealRecipe(recipeVersionId: string): Promise<MealRecipe | null> {
    const version = await this.prisma.recipeVersion.findUnique({
      where: { id: recipeVersionId },
      ...MEAL_RECIPE_ARGS,
    })
    return version ? toMealRecipe(version) : null
  }

  async findMealRecipes(
    recipeVersionIds: readonly string[],
  ): Promise<Map<string, MealRecipe>> {
    const versions = await this.prisma.recipeVersion.findMany({
      where: { id: { in: [...recipeVersionIds] } },
      ...MEAL_RECIPE_ARGS,
    })
    return new Map(
      versions.map((version) => [version.id, toMealRecipe(version)]),
    )
  }

  async describeVersions(
    recipeVersionIds: readonly string[],
  ): Promise<Map<string, RecipeSummary>> {
    const versions = await this.prisma.recipeVersion.findMany({
      where: { id: { in: [...recipeVersionIds] } },
      select: {
        id: true,
        version: true,
        cuisine: true,
        totalMinutes: true,
        computed: true,
        recipe: { select: { id: true, slug: true } },
        translations: { where: { language: PLANNING_LANGUAGE } },
      },
    })
    return new Map(
      versions.map(
        ({
          id,
          version,
          cuisine,
          totalMinutes,
          computed,
          recipe,
          translations,
        }) => [
          id,
          {
            recipeId: recipe.id,
            recipeVersionId: id,
            slug: recipe.slug,
            version,
            title: translations[0]?.title ?? recipe.slug,
            cuisine,
            totalMinutes,
            kcalPerServing: kcalPerServingOf(computed),
          },
        ],
      ),
    )
  }
}

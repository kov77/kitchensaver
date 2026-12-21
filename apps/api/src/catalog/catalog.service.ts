import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { toCatalogImages } from '../catalog-images/image-urls.js'
import type { Env } from '../config/env.js'
import type { MealType } from '../generated/prisma/client.js'
import { CATALOG_IMAGE_SELECT } from '../catalog-images/constants.js'
import type { Prisma } from '../generated/prisma/client.js'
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

type PlanningVersion = Prisma.RecipeVersionGetPayload<
  typeof PLANNING_RECIPE_ARGS
>

@Injectable()
export class CatalogService {
  private readonly imageBaseUrl: string | undefined

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    this.imageBaseUrl = config.get('CATALOG_IMAGE_BASE_URL', { infer: true })
  }

  private toPlanning(version: PlanningVersion) {
    return toPlanningRecipe(
      version,
      toCatalogImages(version.images, this.imageBaseUrl),
    )
  }

  async findPlanningRecipes(mealType: MealType): Promise<PlanningRecipe[]> {
    const versions = await this.prisma.recipeVersion.findMany({
      where: { status: 'PUBLISHED', mealType, recipe: { kind: 'DISH' } },
      ...PLANNING_RECIPE_ARGS,
      orderBy: { id: 'asc' },
    })
    return versions.map((version) => this.toPlanning(version))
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
    return version ? this.toPlanning(version) : null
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
    return versions.map((version) => this.toPlanning(version))
  }

  async findMealRecipe(recipeVersionId: string): Promise<MealRecipe | null> {
    const version = await this.prisma.recipeVersion.findUnique({
      where: { id: recipeVersionId },
      ...MEAL_RECIPE_ARGS,
    })
    return version ? toMealRecipe(version, this.imageBaseUrl) : null
  }

  async findMealRecipes(
    recipeVersionIds: readonly string[],
  ): Promise<Map<string, MealRecipe>> {
    const versions = await this.prisma.recipeVersion.findMany({
      where: { id: { in: [...recipeVersionIds] } },
      ...MEAL_RECIPE_ARGS,
    })
    return new Map(
      versions.map((version) => [
        version.id,
        toMealRecipe(version, this.imageBaseUrl),
      ]),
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
        images: CATALOG_IMAGE_SELECT,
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
          images,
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
            images: toCatalogImages(images, this.imageBaseUrl),
          },
        ],
      ),
    )
  }
}

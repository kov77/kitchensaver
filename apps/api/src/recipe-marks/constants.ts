import { PLANNING_LANGUAGE } from '../catalog/constants.js'
import { CATALOG_IMAGE_SELECT } from '../catalog-images/constants.js'

export const RECIPE_MARK_SELECT = {
  id: true,
  createdAt: true,
  recipe: {
    select: {
      id: true,
      slug: true,
      versions: {
        where: { status: 'PUBLISHED' },
        orderBy: { version: 'desc' },
        take: 1,
        select: {
          id: true,
          images: CATALOG_IMAGE_SELECT,
          mealType: true,
          cuisine: true,
          difficulty: true,
          totalMinutes: true,
          activeMinutes: true,
          isVegetarian: true,
          isVegan: true,
          translations: { where: { language: PLANNING_LANGUAGE } },
        },
      },
    },
  },
} as const

export const RECIPE_MARK_VALUES = ['FAVORITE', 'NOT_FOR_ME'] as const

export const MARKABLE_RECIPE_WHERE = {
  kind: 'DISH',
  versions: { some: { status: 'PUBLISHED' } },
} as const

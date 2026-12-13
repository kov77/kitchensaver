import type { Prisma } from '../generated/prisma/client.js'

export const RECIPE_TECHNIQUES = [
  'NO_COOK',
  'SKILLET',
  'PAN_SEAR',
  'STIR_FRY',
  'SIMMER',
  'BOIL',
  'BRAISE',
  'ROAST',
  'BAKE',
  'SLOW_COOK',
  'BLEND',
] as const

export const RECIPE_STRUCTURES = [
  'EGG_DISH',
  'PUDDING_OR_OATS',
  'BATTER',
  'TOAST',
  'ONE_PAN',
  'WRAP',
  'SANDWICH',
  'SOUP',
  'SALAD',
  'BOWL',
  'RICE_DISH',
  'CURRY',
  'TACO',
  'PATTY',
  'SHEET_PAN',
  'PASTA',
  'CASSEROLE',
  'PLATE',
  'PORRIDGE',
  'DRINK',
  'NOODLE_DISH',
  'STEW',
] as const

export const CLASSIFICATION_SCHEMA_VERSION = 1

export const LEFTOVERS_SCHEMA_VERSION = 1

export const LEFTOVERS_MIN_REHEAT_TEMPERATURE_F = 165

export const LEFTOVERS_MAX_REHEAT_TEMPERATURE_F = 212

export const LEFTOVER_SOURCES = {
  FSIS_LEFTOVERS: {
    name: 'USDA FSIS, Leftovers and Food Safety (last updated 2020-07-31)',
    url: 'https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/leftovers-and-food-safety',
    retrievedOn: '2026-11-29',
  },
  FOODSAFETY_COLD_STORAGE: {
    name: 'FoodSafety.gov, Cold Food Storage Chart (date last reviewed 2023-09-19)',
    url: 'https://www.foodsafety.gov/food-safety-charts/cold-food-storage-charts',
    retrievedOn: '2026-11-29',
  },
} as const

export const LEFTOVER_CATEGORIES = {
  GENERAL_LEFTOVERS: {
    fridgeDaysMax: 4,
    freezerMonthsMax: 4,
    source: 'FSIS_LEFTOVERS',
    statement:
      'Leftovers can be kept in the refrigerator for 3 to 4 days or frozen for 3 to 4 months',
  },
  COOKED_MEAT_POULTRY: {
    fridgeDaysMax: 4,
    freezerMonthsMax: 6,
    source: 'FOODSAFETY_COLD_STORAGE',
    statement: 'Leftovers, cooked meat or poultry: 3 to 4 days; 2 to 6 months',
  },
  SOUP_STEW: {
    fridgeDaysMax: 4,
    freezerMonthsMax: 3,
    source: 'FOODSAFETY_COLD_STORAGE',
    statement:
      'Soups and stews, vegetable or meat added: 3 to 4 days; 2 to 3 months',
  },
  EGG_CASSEROLE: {
    fridgeDaysMax: 4,
    freezerMonthsMax: 3,
    source: 'FOODSAFETY_COLD_STORAGE',
    statement: 'Casseroles with eggs, after baking: 3 to 4 days; 2 to 3 months',
  },
  QUICHE: {
    fridgeDaysMax: 5,
    freezerMonthsMax: 3,
    source: 'FOODSAFETY_COLD_STORAGE',
    statement: 'Quiche with filling, after baking: 3 to 5 days; 2 to 3 months',
  },
  COOKED_SALAD: {
    fridgeDaysMax: 4,
    freezerMonthsMax: null,
    source: 'FOODSAFETY_COLD_STORAGE',
    statement:
      'Egg, chicken, ham, tuna and macaroni salads: 3 to 4 days; does not freeze well',
  },
  HARD_COOKED_EGGS: {
    fridgeDaysMax: 7,
    freezerMonthsMax: null,
    source: 'FOODSAFETY_COLD_STORAGE',
    statement: 'Hard-cooked eggs: 1 week; do not freeze',
  },
  PIZZA: {
    fridgeDaysMax: 4,
    freezerMonthsMax: 2,
    source: 'FOODSAFETY_COLD_STORAGE',
    statement: 'Pizza: 3 to 4 days; 1 to 2 months',
  },
  CHICKEN_NUGGETS_PATTIES: {
    fridgeDaysMax: 4,
    freezerMonthsMax: 3,
    source: 'FOODSAFETY_COLD_STORAGE',
    statement: 'Chicken nuggets or patties: 3 to 4 days; 1 to 3 months',
  },
} as const

export type LeftoverCategory = keyof typeof LEFTOVER_CATEGORIES

export const SAFETY_CLASSES = {
  POULTRY: {
    minInternalTempF: 165,
    restMinutes: 0,
    statement: 'All poultry: 165 F',
  },
  GROUND_POULTRY: {
    minInternalTempF: 165,
    restMinutes: 0,
    statement: 'Ground poultry: 165 F',
  },
  GROUND_MEAT: {
    minInternalTempF: 160,
    restMinutes: 0,
    statement: 'Ground beef, pork, lamb and veal: 160 F',
  },
  WHOLE_CUT_RED_MEAT: {
    minInternalTempF: 145,
    restMinutes: 3,
    statement:
      'Beef, pork, veal and lamb steaks, chops and roasts: 145 F and a 3 minute rest',
  },
  FISH_SEAFOOD: {
    minInternalTempF: 145,
    restMinutes: 0,
    statement: 'Fish and shellfish: 145 F',
  },
  EGGS: {
    minInternalTempF: 160,
    restMinutes: 0,
    statement: 'Egg dishes: 160 F',
  },
} as const

export const SAFETY_CLASS_NAMES = Object.keys(SAFETY_CLASSES) as [
  keyof typeof SAFETY_CLASSES,
  ...(keyof typeof SAFETY_CLASSES)[],
]

export type SafetyClass = keyof typeof SAFETY_CLASSES

export const SAFETY_SOURCE = {
  name: 'USDA FSIS, Safe Minimum Internal Temperature Chart (page updated 2025-04-14)',
  url: 'https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/safe-temperature-chart',
  retrievedOn: '2026-11-28',
} as const

export const ESTIMATE_SOURCE_PREFIX = 'Estimate from a similar product'

export const PLANNING_LANGUAGE = 'en'

export const PLANNING_RECIPE_ARGS = {
  include: {
    recipe: { select: { id: true, slug: true } },
    translations: { where: { language: PLANNING_LANGUAGE } },
    ingredients: {
      orderBy: { position: 'asc' },
      include: {
        foodItem: {
          include: {
            food: { include: { aliases: { select: { term: true } } } },
          },
        },
      },
    },
  },
} satisfies Prisma.RecipeVersionDefaultArgs

export const FOOD_ITEM_WITH_NAME = {
  include: {
    food: {
      include: {
        aliases: {
          where: { language: PLANNING_LANGUAGE },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { term: true },
        },
      },
    },
  },
} satisfies Prisma.FoodItemDefaultArgs

export const SHOPPING_RECIPE_ARGS = {
  select: {
    id: true,
    servings: true,
    ingredients: {
      orderBy: { position: 'asc' },
      select: {
        localId: true,
        foodKey: true,
        foodRevision: true,
        form: true,
        grams: true,
        required: true,
        foodItem: FOOD_ITEM_WITH_NAME,
      },
    },
  },
} satisfies Prisma.RecipeVersionDefaultArgs

export const MEAL_RECIPE_ARGS = {
  include: {
    recipe: { select: { id: true, slug: true } },
    translations: { where: { language: PLANNING_LANGUAGE } },
    ingredients: {
      orderBy: { position: 'asc' },
      include: {
        safetyRules: true,
        foodItem: FOOD_ITEM_WITH_NAME,
      },
    },
    steps: {
      orderBy: { n: 'asc' },
      include: { translations: { where: { language: PLANNING_LANGUAGE } } },
    },
  },
} satisfies Prisma.RecipeVersionDefaultArgs

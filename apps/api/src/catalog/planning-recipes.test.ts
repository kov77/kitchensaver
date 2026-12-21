import { describe, expect, test } from 'vitest'

import {
  type PlanningIngredientInput,
  type PlanningRecipeInput,
  toPlanningRecipe,
  toRecipeSummary,
} from './planning-recipes.js'

function ingredientWith(
  foodItem: Partial<PlanningIngredientInput['foodItem']> = {},
  localId = 'ingredient-0',
): PlanningIngredientInput {
  return {
    localId,
    foodRevision: 1,
    foodItem: {
      foodKey: 'rice',
      allergenKnowledge: 'KNOWN',
      allergenEvidence: 'INHERENT',
      unknownReason: null,
      allergens: [],
      mayContain: [],
      otherAllergenLabels: [],
      possibleAllergens: [],
      food: { aliases: [{ term: 'rice' }, { term: 'arroz' }] },
      ...foodItem,
    },
  }
}

function recipeWith(
  changes: Partial<PlanningRecipeInput> = {},
): PlanningRecipeInput {
  return {
    id: 'version-1',
    version: 3,
    mealType: 'DINNER',
    cuisine: 'Thai',
    totalMinutes: 35,
    servings: 2,
    servingsMin: 1,
    servingsMax: 6,
    classification: {
      technique: 'STIR_FRY',
      structure: 'RICE_DISH',
      culinaryFamily: 'thai',
    },
    computed: {
      nutrition: {
        perServing: { kcal: 550, proteinG: 30, fatG: 15, carbsG: 60 },
        missing: [],
        energyCheck: null,
      },
    },
    recipe: { id: 'recipe-1', slug: 'chicken-fried-rice' },
    translations: [{ title: 'Chicken fried rice' }],
    ingredients: [ingredientWith()],
    ...changes,
  }
}

describe('toPlanningRecipe', () => {
  test('keeps the id of the recipe next to the id of the version', () => {
    const { recipeId, recipe } = toPlanningRecipe(recipeWith(), [])

    expect(recipeId).toBe('recipe-1')
    expect(recipe.id).toBe('version-1')
  })

  test('maps the recipe version to the input of the candidate search', () => {
    const { recipe, title, slug, cuisine } = toPlanningRecipe(recipeWith(), [])

    expect(recipe).toEqual({
      id: 'version-1',
      version: 3,
      mealType: 'DINNER',
      varietyKey: 'STIR_FRY:RICE_DISH',
      familyKey: 'thai',
      foodKeys: ['rice'],
      totalMinutes: 35,
      servings: 2,
      servingsMin: 1,
      servingsMax: 6,
      kcalPerServing: 550,
      ingredients: [
        {
          id: 'ingredient-0',
          names: ['rice', 'arroz'],
          foodKey: 'rice',
          foodRevision: 1,
          allergenMetadata: {
            status: 'KNOWN',
            evidence: 'INHERENT',
            allergens: [],
            mayContain: [],
            otherAllergenLabels: [],
          },
        },
      ],
    })
    expect([title, slug, cuisine]).toEqual([
      'Chicken fried rice',
      'chicken-fried-rice',
      'Thai',
    ])
  })

  test('keeps the allergens, may contain and free text labels of a known food', () => {
    const { recipe } = toPlanningRecipe(
      recipeWith({
        ingredients: [
          ingredientWith({
            allergens: ['PEANUT'],
            mayContain: ['MILK'],
            otherAllergenLabels: ['kiwi'],
          }),
        ],
      }),
      [],
    )

    expect(recipe.ingredients[0]?.allergenMetadata).toEqual({
      status: 'KNOWN',
      evidence: 'INHERENT',
      allergens: ['PEANUT'],
      mayContain: ['MILK'],
      otherAllergenLabels: ['kiwi'],
    })
  })

  test('keeps the possible allergens of a food with an unknown composition', () => {
    const { recipe } = toPlanningRecipe(
      recipeWith({
        ingredients: [
          ingredientWith({
            allergenKnowledge: 'UNKNOWN',
            allergenEvidence: null,
            unknownReason: 'BRAND_DEPENDENT',
            possibleAllergens: [{ code: 'MILK', basis: 'TYPICAL_FORMULATION' }],
          }),
        ],
      }),
      [],
    )

    expect(recipe.ingredients[0]?.allergenMetadata).toEqual({
      status: 'UNKNOWN',
      reason: 'BRAND_DEPENDENT',
      possibleAllergens: [{ code: 'MILK', basis: 'TYPICAL_FORMULATION' }],
    })
  })

  test.each<[string, Partial<PlanningIngredientInput['foodItem']>]>([
    [
      'a known food without evidence',
      { allergenKnowledge: 'KNOWN', allergenEvidence: null },
    ],
    [
      'an unknown food without a reason',
      {
        allergenKnowledge: 'UNKNOWN',
        allergenEvidence: null,
        unknownReason: null,
      },
    ],
    [
      'possible allergens that cannot be read',
      {
        allergenKnowledge: 'UNKNOWN',
        allergenEvidence: null,
        unknownReason: 'DATA_GAP',
        possibleAllergens: [{ code: 'nuts', basis: 'GUESS' }],
      },
    ],
    [
      'possible allergens that are not a list',
      {
        allergenKnowledge: 'UNKNOWN',
        allergenEvidence: null,
        unknownReason: 'DATA_GAP',
        possibleAllergens: 'MILK',
      },
    ],
  ])('treats %s as an unknown composition', (_name, foodItem) => {
    const { recipe } = toPlanningRecipe(
      recipeWith({ ingredients: [ingredientWith(foodItem)] }),
      [],
    )

    expect(recipe.ingredients[0]?.allergenMetadata).toEqual({
      status: 'UNKNOWN',
      reason: 'DATA_GAP',
      possibleAllergens: [],
    })
  })

  test('uses every name of the food, so a never include item can match any of them', () => {
    const { recipe } = toPlanningRecipe(
      recipeWith({
        ingredients: [
          ingredientWith({
            food: { aliases: [{ term: 'cilantro' }, { term: 'coriander' }] },
          }),
        ],
      }),
      [],
    )

    expect(recipe.ingredients[0]?.names).toEqual(['cilantro', 'coriander'])
  })

  test('gives a food without any name an empty list, so the search refuses the recipe', () => {
    const { recipe } = toPlanningRecipe(
      recipeWith({
        ingredients: [ingredientWith({ food: { aliases: [] } })],
      }),
      [],
    )

    expect(recipe.ingredients[0]?.names).toEqual([])
  })

  test.each([
    ['no stored result', null],
    ['a result without nutrition', { nutrition: null }],
    ['an unreadable result', { nutrition: 'many' }],
    ['an empty object', {}],
  ])('has no energy for %s', (_name, computed) => {
    expect(
      toPlanningRecipe(recipeWith({ computed }), []).recipe.kcalPerServing,
    ).toBe(null)
  })

  test.each([
    ['no classification', null],
    ['an unreadable classification', { technique: 5 }],
    ['a classification without a structure', { technique: 'BAKE' }],
  ])(
    'falls back to the slug as the variety key for %s',
    (_name, classification) => {
      expect(
        toPlanningRecipe(recipeWith({ classification }), []).recipe.varietyKey,
      ).toBe('chicken-fried-rice')
    },
  )

  test.each([
    ['no classification', null],
    [
      'a classification without a family',
      { technique: 'BAKE', structure: 'CASSEROLE' },
    ],
  ])(
    'falls back to the slug as the family key for %s',
    (_name, classification) => {
      expect(
        toPlanningRecipe(recipeWith({ classification }), []).recipe.familyKey,
      ).toBe('chicken-fried-rice')
    },
  )

  test('keeps the variety key when the classification has no family', () => {
    const { recipe } = toPlanningRecipe(
      recipeWith({
        classification: { technique: 'BAKE', structure: 'CASSEROLE' },
      }),
      [],
    )

    expect(recipe.varietyKey).toBe('BAKE:CASSEROLE')
  })

  test('lists every food of the recipe once, in the order of the recipe', () => {
    const { recipe } = toPlanningRecipe(
      recipeWith({
        ingredients: [
          ingredientWith({ foodKey: 'rice' }, 'ingredient-0'),
          ingredientWith({ foodKey: 'chicken' }, 'ingredient-1'),
          ingredientWith({ foodKey: 'rice' }, 'ingredient-2'),
        ],
      }),
      [],
    )

    expect(recipe.foodKeys).toEqual(['rice', 'chicken'])
  })

  test('falls back to the slug when there is no English title', () => {
    expect(toPlanningRecipe(recipeWith({ translations: [] }), []).title).toBe(
      'chicken-fried-rice',
    )
  })
})

describe('toRecipeSummary', () => {
  test('shows the recipe, the version, the title, the time and the energy of one serving', () => {
    const images = [
      {
        url: 'https://images.example.test/a-288.webp',
        width: 288,
        height: 288,
      },
    ]

    expect(toRecipeSummary(toPlanningRecipe(recipeWith(), images))).toEqual({
      recipeId: 'recipe-1',
      recipeVersionId: 'version-1',
      slug: 'chicken-fried-rice',
      version: 3,
      title: 'Chicken fried rice',
      cuisine: 'Thai',
      totalMinutes: 35,
      kcalPerServing: 550,
      images,
    })
  })

  test('shows no energy when the recipe has no complete values', () => {
    expect(
      toRecipeSummary(toPlanningRecipe(recipeWith({ computed: null }), []))
        .kcalPerServing,
    ).toBeNull()
  })
})

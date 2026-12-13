import * as fastCheck from 'fast-check'
import { describe, expect, test } from 'vitest'

import { isEligibleForAutoPlan } from './allergens.js'
import { findMealCandidates, verifyMenuCandidate } from './candidates.js'
import {
  CANDIDATE_LIMITS,
  CANDIDATE_SCORING,
  MEAL_TYPES,
  PORTION_LIMITS,
} from './constants.js'
import golden from './golden/candidates.json' with { type: 'json' }
import { checkSharedMeal } from './shared-meal.js'
import {
  allergenCodeArbitrary,
  allergiesArbitrary,
  anyIngredientArbitrary,
} from './test-support/allergen-arbitraries.js'
import { codeOf } from './test-support/arbitraries.js'
import {
  INGREDIENT_LIBRARY,
  knownIngredient,
  type ParticipantJson,
  recipeWith,
  type RecipeJson,
  toParticipant,
  toRecipe,
} from './test-support/candidate-fixtures.js'
import type {
  CandidateParticipant,
  CandidateRecipe,
  CandidateRequest,
  PersonRestrictions,
} from './types.js'

interface GoldenCase {
  name: string
  people: string[]
  overrides?: Record<string, Partial<ParticipantJson> | undefined>
  extraPortions?: number
  maxMinutes?: number
  expectedIds: string[]
  expectedExcluded: { recipeId: string; reason: string; personId?: string }[]
  expectedFactors?: Record<string, Record<string, number>>
}

const goldenPeople: Record<string, ParticipantJson> = golden.people
const recipeJsons: RecipeJson[] = golden.recipes
const goldenCases: GoldenCase[] = golden.cases

const recipes = recipeJsons.map((recipe) => toRecipe(recipe, MEAL_TYPES))
const dinnerCount = recipes.filter(
  ({ mealType }) => mealType === 'DINNER',
).length

function personOf(personId: string, overrides: Partial<ParticipantJson> = {}) {
  const base = goldenPeople[personId]
  if (!base) throw new Error(`Unknown person in the golden file: ${personId}`)
  return toParticipant({ ...base, ...overrides })
}

function recipeById(recipeId: string) {
  const recipe = recipes.find(({ id }) => id === recipeId)
  if (recipe) return recipe
  throw new Error(`Unknown recipe in the golden file: ${recipeId}`)
}

function withRestrictions(
  person: CandidateParticipant,
  restrictions: PersonRestrictions,
): CandidateParticipant {
  return { ...person, restrictions }
}

function goldenRequest({
  people: personIds,
  overrides = {},
  extraPortions = 0,
  maxMinutes,
}: GoldenCase): CandidateRequest {
  return {
    mealType: 'DINNER',
    participants: personIds.map((personId) =>
      personOf(personId, overrides[personId]),
    ),
    extraPortions,
    recipes,
    ...(maxMinutes === undefined ? {} : { maxMinutes }),
  }
}

describe('findMealCandidates golden cases', () => {
  test.each(goldenCases)('$name', (goldenCase) => {
    const result = findMealCandidates(goldenRequest(goldenCase))

    expect(result.candidates.map(({ recipeId }) => recipeId)).toEqual(
      goldenCase.expectedIds,
    )
    expect(result.excluded).toEqual(goldenCase.expectedExcluded)
    expect(result.consideredCount).toBe(dinnerCount)
    Object.entries(goldenCase.expectedFactors ?? {}).forEach(
      ([recipeId, factors]) => {
        const candidate = result.candidates.find(
          (entry) => entry.recipeId === recipeId,
        )
        expect(
          candidate?.portions.map(({ personId, factor }) => [personId, factor]),
        ).toEqual(Object.entries(factors))
      },
    )
  })
})

describe('findMealCandidates details', () => {
  const anna = personOf('anna')
  const bob = personOf('bob')
  const baseRequest: CandidateRequest = {
    mealType: 'DINNER',
    participants: [anna, bob],
    extraPortions: 0,
    recipes,
  }

  test('does not consider recipes of another meal type', () => {
    const result = findMealCandidates(baseRequest)

    const mentioned = [...result.candidates, ...result.excluded].map(
      ({ recipeId }) => recipeId,
    )
    expect(result.consideredCount).toBe(dinnerCount)
    expect(mentioned).not.toContain('r-breakfast-oats')
  })

  test('gives every candidate the checks and the portion of each person', () => {
    const [first] = findMealCandidates(baseRequest).candidates

    expect(first?.portions.map(({ personId }) => personId)).toEqual([
      'anna',
      'bob',
    ])
    expect(
      first?.portions.every(({ check }) => isEligibleForAutoPlan(check)),
    ).toBe(true)
    expect(first?.servingsNeeded).toBe(2)
    expect(first?.warnings).toEqual([])
  })

  test('shows an unverified ingredient to people who have nothing to avoid', () => {
    const pasta = findMealCandidates(baseRequest).candidates.find(
      ({ recipeId }) => recipeId === 'r-pasta-pesto',
    )

    expect(pasta?.portions[0]?.check).toMatchObject({
      verdict: 'NO_KNOWN_CONFLICT',
      badge: {
        unverifiedIngredientIds: ['pesto'],
        possibleAllergens: ['MILK', 'TREE_NUT'],
      },
    })
  })

  test('warns when a portion had to be cut to the allowed limits', () => {
    const result = findMealCandidates({
      ...baseRequest,
      participants: [{ ...anna, dailyKcal: 600 }, bob],
      recipes: [recipeById('r-tofu-stirfry')],
    })

    const [tofu] = result.candidates
    expect(tofu?.portions.map(({ factor, bound }) => [factor, bound])).toEqual([
      [0.5, 'MIN'],
      [1.75, null],
    ])
    expect(tofu?.warnings).toEqual([
      { code: 'PORTION_BOUNDED', personId: 'anna' },
    ])
  })

  test('measures the energy deviation of the portion that can really be served', () => {
    const result = findMealCandidates({
      ...baseRequest,
      participants: [{ ...anna, dailyKcal: 600 }, bob],
      recipes: [recipeById('r-tofu-stirfry')],
    })

    const [tofu] = result.candidates
    expect(tofu?.portions[0]).toMatchObject({
      targetKcal: 180,
      kcal: 225,
      bound: 'MIN',
    })
    expect(tofu?.portions[0]?.deviationRatio).toBeCloseTo(0.25, 10)
    expect(tofu?.portions[1]?.deviationRatio).toBeCloseTo(-0.0625, 10)
    expect(tofu?.maxDeviationRatio).toBeCloseTo(0.25, 10)
    expect(tofu?.score).toBeCloseTo(-(10 * (0.25 + 0.0625)) / 2 - 20 / 60, 10)
  })

  test('prefers the smaller worst deviation when the scores are equal', () => {
    const rice = knownIngredient('rice')
    const fairToBoth = recipeWith('b-low-max', [rice], {
      kcalPerServing: 500,
      totalMinutes: 30,
    })
    const harderOnOne = recipeWith('a-high-max', [rice], {
      kcalPerServing: 480,
      totalMinutes: 32.5,
    })
    const request: CandidateRequest = {
      ...baseRequest,
      participants: [
        { ...anna, dailyKcal: 2000 },
        { ...bob, dailyKcal: 4000 },
      ],
      recipes: [harderOnOne, fairToBoth],
    }

    const result = findMealCandidates(request)

    const [first, second] = result.candidates
    expect(first?.score).toBeCloseTo(second?.score ?? Number.NaN, 9)
    expect(first?.maxDeviationRatio).toBeLessThan(
      second?.maxDeviationRatio ?? 0,
    )
    expect(result.candidates.map(({ recipeId }) => recipeId)).toEqual([
      'b-low-max',
      'a-high-max',
    ])
  })

  test('does not let the number of people change the score of a recipe', () => {
    const rated = {
      ...anna,
      preferences: [
        { name: 'chicken', rating: 5 },
        { name: 'broccoli', rating: 1 },
        { name: 'rice', rating: 4 },
      ],
    }
    const clone = { ...rated, personId: 'anna-twin' }
    const request: CandidateRequest = {
      ...baseRequest,
      recipes: [recipeById('r-chicken-rice')],
    }

    const alone = findMealCandidates({ ...request, participants: [rated] })
    const together = findMealCandidates({
      ...request,
      participants: [rated, clone],
    })

    const [single] = alone.candidates
    const [pair] = together.candidates
    expect(pair?.score).toBeCloseTo(single?.score ?? Number.NaN, 10)
    expect(pair?.preferenceScore).toBeCloseTo(
      single?.preferenceScore ?? Number.NaN,
      10,
    )
    expect(pair?.maxDeviationRatio).toBeCloseTo(
      single?.maxDeviationRatio ?? Number.NaN,
      10,
    )
  })

  test('treats a missing rating as neutral', () => {
    const recipe = recipeById('r-chicken-rice')
    const scoreOf = (preferences: CandidateParticipant['preferences']) =>
      findMealCandidates({
        ...baseRequest,
        participants: [{ ...anna, preferences }],
        recipes: [recipe],
      }).candidates[0]?.score

    const unrated = scoreOf([])

    expect(
      scoreOf([
        { name: 'chicken', rating: 3 },
        { name: 'broccoli', rating: 3 },
        { name: 'rice', rating: 3 },
      ]),
    ).toBe(unrated)
    expect(scoreOf([{ name: 'tofu', rating: 5 }])).toBe(unrated)
    expect(scoreOf([{ name: 'chicken', rating: 5 }])).toBeGreaterThan(
      unrated ?? Number.NaN,
    )
  })

  describe('the Not For Me penalty', () => {
    const rice = knownIngredient('rice')
    const twins = [
      recipeWith('a-twin', [rice], { kcalPerServing: 500, totalMinutes: 30 }),
      recipeWith('b-twin', [rice], { kcalPerServing: 500, totalMinutes: 30 }),
    ]
    const request: CandidateRequest = { ...baseRequest, recipes: twins }

    function scoreOf(
      result: ReturnType<typeof findMealCandidates>,
      id: string,
    ) {
      const candidate = result.candidates.find(
        ({ recipeId }) => recipeId === id,
      )
      return candidate?.score ?? Number.NaN
    }

    test('ranks a disliked dish below an equal one that comes later by id', () => {
      const plain = findMealCandidates(request)
      const penalised = findMealCandidates({
        ...request,
        dislikedRecipeIds: ['a-twin'],
      })

      expect(plain.candidates.map(({ recipeId }) => recipeId)).toEqual([
        'a-twin',
        'b-twin',
      ])
      expect(penalised.candidates.map(({ recipeId }) => recipeId)).toEqual([
        'b-twin',
        'a-twin',
      ])
      expect(
        scoreOf(plain, 'a-twin') - scoreOf(penalised, 'a-twin'),
      ).toBeCloseTo(4, 9)
      expect(scoreOf(penalised, 'b-twin')).toBe(scoreOf(plain, 'b-twin'))
    })

    test('takes the same points whatever the number of people', () => {
      const clone = { ...anna, personId: 'anna-twin' }
      const penaltyFor = (participants: CandidateParticipant[]) => {
        const alone = { ...request, participants, recipes: [twins[0]!] }
        return (
          scoreOf(findMealCandidates(alone), 'a-twin') -
          scoreOf(
            findMealCandidates({ ...alone, dislikedRecipeIds: ['a-twin'] }),
            'a-twin',
          )
        )
      }

      expect(penaltyFor([anna])).toBeCloseTo(4, 9)
      expect(penaltyFor([anna, clone, bob])).toBeCloseTo(4, 9)
    })

    test('still offers a disliked dish when nothing else fits', () => {
      const result = findMealCandidates({
        ...request,
        recipes: [twins[0]!],
        dislikedRecipeIds: ['a-twin'],
      })

      expect(result.candidates.map(({ recipeId }) => recipeId)).toEqual([
        'a-twin',
      ])
      expect(result.excluded).toEqual([])
    })

    test('ignores ids that belong to no recipe of the request', () => {
      expect(
        findMealCandidates({ ...request, dislikedRecipeIds: ['unknown'] }),
      ).toEqual(findMealCandidates(request))
    })

    test('never makes a blocked dish eligible and never blocks an allowed one', () => {
      const soyAllergic = withRestrictions(anna, {
        allergyStatus: 'HAS_ALLERGIES',
        allergies: [{ allergenCode: 'SOY', label: '' }],
        exclusions: [],
      })
      const soy = recipeWith('c-soy', [INGREDIENT_LIBRARY['tofu']!])

      const result = findMealCandidates({
        ...request,
        participants: [soyAllergic],
        recipes: [...twins, soy],
        dislikedRecipeIds: ['b-twin', 'c-soy'],
      })

      expect(result.candidates.map(({ recipeId }) => recipeId)).toEqual([
        'a-twin',
        'b-twin',
      ])
      expect(result.excluded).toEqual([
        {
          recipeId: 'c-soy',
          reason: 'BLOCKED_BY_RESTRICTION',
          personId: 'anna',
        },
      ])
    })

    test('does not make a disliked dish fail the final check', () => {
      const [candidate] = findMealCandidates({
        ...request,
        dislikedRecipeIds: ['a-twin'],
      }).candidates.filter(({ recipeId }) => recipeId === 'a-twin')

      expect(candidate).toBeDefined()
      expect(
        verifyMenuCandidate(candidate!, twins[0]!, {
          ...request,
          dislikedRecipeIds: ['a-twin'],
        }),
      ).toBe(true)
    })
  })

  test('leaves out a recipe whose serving range does not fit the portions', () => {
    const result = findMealCandidates({
      ...baseRequest,
      participants: [{ ...anna, dailyKcal: 900 }],
      recipes: [recipeById('r-beef-chili')],
    })

    expect(result.candidates).toEqual([])
    expect(result.excluded).toEqual([
      { recipeId: 'r-beef-chili', reason: 'SERVINGS_OUT_OF_RANGE' },
    ])
  })

  test('says that nobody was checked when only extra portions are planned', () => {
    const result = findMealCandidates({
      ...baseRequest,
      participants: [],
      extraPortions: 3,
    })

    expect(result.candidates.length).toBeGreaterThan(0)
    expect(
      result.candidates.every(
        ({ warnings, portions, servingsNeeded }) =>
          portions.length === 0 &&
          servingsNeeded === 3 &&
          warnings.length === 1 &&
          warnings[0]?.code === 'NO_RESTRICTIONS_CHECKED',
      ),
    ).toBe(true)
  })

  test('does not trust an unreadable ingredient when nobody can be checked', () => {
    const unreadable: CandidateRecipe['ingredients'][number] = JSON.parse(
      '{"id":"odd","names":["odd"],"allergenMetadata":{"status":"known","allergens":[],"mayContain":[],"otherAllergenLabels":[]}}',
    )

    const result = findMealCandidates({
      ...baseRequest,
      participants: [],
      extraPortions: 2,
      recipes: [recipeWith('probe', [unreadable])],
    })

    expect(result.candidates).toEqual([])
    expect(result.excluded).toEqual([
      { recipeId: 'probe', reason: 'NEEDS_VERIFICATION' },
    ])
  })

  test('applies the time limit when only extra portions are planned', () => {
    const result = findMealCandidates({
      ...baseRequest,
      participants: [],
      extraPortions: 2,
      maxMinutes: 25,
    })

    expect(result.candidates.map(({ recipeId }) => recipeId)).toEqual([
      'r-tofu-stirfry',
      'r-salmon-quinoa',
    ])
  })

  test('says that the extra portions were not checked against any restriction', () => {
    const result = findMealCandidates({
      ...baseRequest,
      participants: [anna],
      extraPortions: 2,
    })

    expect(result.candidates.length).toBeGreaterThan(0)
    expect(
      result.candidates.every(({ warnings }) =>
        warnings.some(({ code }) => code === 'EXTRA_PORTIONS_NOT_CHECKED'),
      ),
    ).toBe(true)
  })

  test('returns fewer candidates when the limit is smaller', () => {
    const result = findMealCandidates({ ...baseRequest, limit: 1 })

    expect(result.candidates.map(({ recipeId }) => recipeId)).toEqual([
      'r-pasta-pesto',
    ])
  })

  test('uses the meal shares that the request brings', () => {
    const result = findMealCandidates({
      ...baseRequest,
      participants: [anna],
      recipes: [recipeById('r-pasta-pesto')],
      mealShares: { BREAKFAST: 0.1, LUNCH: 0.2, DINNER: 0.6, SNACK: 0.1 },
    })

    expect(result.candidates[0]?.portions[0]).toMatchObject({
      targetKcal: 1080,
      factor: 1.5,
    })
  })

  test('ranks equal scores by recipe id, whatever the input order', () => {
    const rice = knownIngredient('rice')
    const first = recipeWith('a-recipe', [rice])
    const second = recipeWith('b-recipe', [rice])
    const request: CandidateRequest = {
      ...baseRequest,
      participants: [anna],
    }

    const forward = findMealCandidates({ ...request, recipes: [first, second] })
    const backward = findMealCandidates({
      ...request,
      recipes: [second, first],
    })

    expect(forward.candidates.map(({ recipeId }) => recipeId)).toEqual([
      'a-recipe',
      'b-recipe',
    ])
    expect(backward).toEqual(forward)
  })

  test('says that a blocked recipe is blocked even when it is also too slow', () => {
    const slowSoy = recipeWith('slow-soy', [INGREDIENT_LIBRARY['tofu']!], {
      totalMinutes: 90,
    })
    const soyAllergic = withRestrictions(anna, {
      allergyStatus: 'HAS_ALLERGIES',
      allergies: [{ allergenCode: 'SOY', label: '' }],
      exclusions: [],
    })

    const result = findMealCandidates({
      ...baseRequest,
      participants: [soyAllergic],
      recipes: [slowSoy],
      maxMinutes: 30,
    })

    expect(result.excluded).toEqual([
      {
        recipeId: 'slow-soy',
        reason: 'BLOCKED_BY_RESTRICTION',
        personId: 'anna',
      },
    ])
  })

  test('leaves every recipe out when no time is allowed', () => {
    const result = findMealCandidates({ ...baseRequest, maxMinutes: 0 })

    expect(result.candidates).toEqual([])
    expect(
      result.excluded.filter(({ reason }) => reason === 'TOO_SLOW'),
    ).toHaveLength(dinnerCount)
  })

  test('gives the same answer for any order of the recipes', () => {
    const forward = findMealCandidates(baseRequest)
    const backward = findMealCandidates({
      ...baseRequest,
      recipes: [...recipes].reverse(),
    })

    expect(backward).toEqual(forward)
  })
})

describe('findMealCandidates safety rows', () => {
  const anna = personOf('anna')
  const peanutGranola = knownIngredient('granola', { mayContain: ['PEANUT'] })
  const kiwiSalad = knownIngredient('kiwi-salad', {
    names: ['kiwi', 'kiwi fruit'],
  })
  const unnamed = knownIngredient('mystery', { names: [] })
  const blankName = knownIngredient('blank', { names: ['   '] })
  const pesto = INGREDIENT_LIBRARY['pesto']!
  const rice = knownIngredient('rice')

  const allergic = (
    ...allergies: PersonRestrictions['allergies']
  ): PersonRestrictions => ({
    allergyStatus: 'HAS_ALLERGIES',
    allergies,
    exclusions: [],
  })

  test.each([
    {
      name: 'an allergy list that is missing for a person who has allergies',
      restrictions: allergic(),
      ingredients: [rice],
      reason: 'NEEDS_VERIFICATION',
    },
    {
      name: 'an allergy answer that was never given',
      restrictions: { allergyStatus: null, allergies: [], exclusions: [] },
      ingredients: [rice],
      reason: 'NEEDS_VERIFICATION',
    },
    {
      name: 'an ingredient that may contain the allergen',
      restrictions: allergic({ allergenCode: 'PEANUT', label: '' }),
      ingredients: [rice, peanutGranola],
      reason: 'BLOCKED_BY_RESTRICTION',
    },
    {
      name: 'an ingredient that possibly contains the allergen',
      restrictions: allergic({ allergenCode: 'MILK', label: '' }),
      ingredients: [rice, pesto],
      reason: 'NEEDS_VERIFICATION',
    },
    {
      name: 'a free text allergy that matches an ingredient name',
      restrictions: allergic({ allergenCode: 'OTHER', label: 'Kiwi' }),
      ingredients: [rice, kiwiSalad],
      reason: 'BLOCKED_BY_RESTRICTION',
    },
    {
      name: 'a never include item that matches an ingredient name',
      restrictions: {
        allergyStatus: 'NONE',
        allergies: [],
        exclusions: ['Rice'],
      },
      ingredients: [rice],
      reason: 'BLOCKED_BY_RESTRICTION',
    },
  ] as const)(
    'leaves a recipe out for $name',
    ({ restrictions, ingredients, reason }) => {
      const result = findMealCandidates({
        mealType: 'DINNER',
        participants: [withRestrictions(anna, restrictions)],
        extraPortions: 0,
        recipes: [recipeWith('probe', ingredients)],
      })

      expect(result.candidates).toEqual([])
      expect(result.excluded).toEqual([
        { recipeId: 'probe', reason, personId: 'anna' },
      ])
    },
  )

  test.each([
    ['an ingredient without a name', [rice, unnamed]],
    ['an ingredient whose names are blank', [rice, blankName]],
    ['a recipe without ingredients', []],
  ])('does not trust %s', (_name, ingredients) => {
    const result = findMealCandidates({
      mealType: 'DINNER',
      participants: [anna],
      extraPortions: 0,
      recipes: [recipeWith('probe', ingredients)],
    })

    expect(result.candidates).toEqual([])
    expect(result.excluded).toEqual([
      { recipeId: 'probe', reason: 'RECIPE_INVALID' },
    ])
  })

  test.each([
    ['unknown recipe energy', null, 'PORTION_UNAVAILABLE'],
    ['zero recipe energy', 0, 'PORTION_UNAVAILABLE'],
    ['negative recipe energy', -1, 'RECIPE_INVALID'],
    ['not a number as recipe energy', Number.NaN, 'RECIPE_INVALID'],
    ['an absurd recipe energy', 1e308, 'RECIPE_INVALID'],
  ])('handles %s', (_name, kcalPerServing, reason) => {
    const result = findMealCandidates({
      mealType: 'DINNER',
      participants: [anna],
      extraPortions: 0,
      recipes: [recipeWith('probe', [rice], { kcalPerServing })],
    })

    expect(result.candidates).toEqual([])
    expect(result.excluded[0]?.reason).toBe(reason)
  })
})

describe('findMealCandidates refused requests', () => {
  const anna = personOf('anna')
  const unknownMealType: CandidateRequest['mealType'] = JSON.parse('"BRUNCH"')
  const baseRequest: CandidateRequest = {
    mealType: 'DINNER',
    participants: [anna],
    extraPortions: 0,
    recipes,
  }

  test.each([
    ['a negative extra portion count', { extraPortions: -1 }],
    ['a fractional extra portion count', { extraPortions: 1.5 }],
    ['more extra portions than allowed', { extraPortions: 21 }],
    ['a limit of zero', { limit: 0 }],
    ['a limit above three', { limit: 4 }],
    ['a negative time limit', { maxMinutes: -1 }],
    ['a time limit that is not a number', { maxMinutes: Number.NaN }],
    [
      'two recipes with one id',
      { recipes: [recipeById('r-chicken-rice'), recipeById('r-chicken-rice')] },
    ],
    [
      'a calorie goal that is not a number',
      { participants: [{ ...anna, dailyKcal: Number.NaN }] },
    ],
    [
      'an infinite calorie goal',
      { participants: [{ ...anna, dailyKcal: Infinity }] },
    ],
    ['a negative calorie goal', { participants: [{ ...anna, dailyKcal: -5 }] }],
    [
      'a calorie goal that is nearly zero',
      { participants: [{ ...anna, dailyKcal: 1e-320 }] },
    ],
    [
      'an absurd calorie goal',
      { participants: [{ ...anna, dailyKcal: 30000 }] },
    ],
    [
      'a rating of zero',
      {
        participants: [{ ...anna, preferences: [{ name: 'rice', rating: 0 }] }],
      },
    ],
    [
      'a rating above five',
      {
        participants: [{ ...anna, preferences: [{ name: 'rice', rating: 6 }] }],
      },
    ],
    [
      'the same food rated twice',
      {
        participants: [
          {
            ...anna,
            preferences: [
              { name: 'Rice', rating: 5 },
              { name: ' rice ', rating: 1 },
            ],
          },
        ],
      },
    ],
    [
      'a fractional rating',
      {
        participants: [
          { ...anna, preferences: [{ name: 'rice', rating: 2.5 }] },
        ],
      },
    ],
  ])('refuses %s', (_name, change) => {
    expect(
      codeOf(() => findMealCandidates({ ...baseRequest, ...change })),
    ).toBe('CANDIDATE_REQUEST_INVALID')
  })

  test('refuses an unknown meal type', () => {
    expect(
      codeOf(() =>
        findMealCandidates({ ...baseRequest, mealType: unknownMealType }),
      ),
    ).toBe('CANDIDATE_REQUEST_INVALID')
  })

  test('refuses meal shares that do not add up even without any recipe', () => {
    expect(
      codeOf(() =>
        findMealCandidates({
          ...baseRequest,
          recipes: [],
          mealShares: { BREAKFAST: 0.5, LUNCH: 0.5, DINNER: 0.5, SNACK: 0.5 },
        }),
      ),
    ).toBe('MEAL_SHARES_INVALID')
  })

  test('refuses a plan with no person and no extra portion', () => {
    expect(
      codeOf(() =>
        findMealCandidates({
          ...baseRequest,
          participants: [],
          extraPortions: 0,
        }),
      ),
    ).toBe('PARTICIPANTS_EMPTY')
  })

  test('refuses the same person twice', () => {
    expect(
      codeOf(() =>
        findMealCandidates({ ...baseRequest, participants: [anna, anna] }),
      ),
    ).toBe('PARTICIPANTS_DUPLICATE')
  })
})

describe('verifyMenuCandidate', () => {
  const request: CandidateRequest = {
    mealType: 'DINNER',
    participants: [personOf('anna'), personOf('bob')],
    extraPortions: 1,
    recipes,
  }
  const [candidate] = findMealCandidates(request).candidates

  function firstCandidate() {
    if (candidate) return candidate
    throw new Error('Expected at least one candidate')
  }

  test('accepts what the search returned', () => {
    const { recipeId } = firstCandidate()

    expect(
      verifyMenuCandidate(firstCandidate(), recipeById(recipeId), request),
    ).toBe(true)
  })

  test('refuses a candidate whose servings were changed', () => {
    const { recipeId } = firstCandidate()

    expect(
      verifyMenuCandidate(
        { ...firstCandidate(), servingsNeeded: 99 },
        recipeById(recipeId),
        request,
      ),
    ).toBe(false)
  })

  test('refuses a candidate whose people no longer match the request', () => {
    const { recipeId, portions } = firstCandidate()

    expect(
      verifyMenuCandidate(
        { ...firstCandidate(), portions: [...portions].reverse() },
        recipeById(recipeId),
        request,
      ),
    ).toBe(false)
  })

  test('refuses a candidate when the recipe turns out to break a restriction', () => {
    const soyAllergic = withRestrictions(personOf('anna'), {
      allergyStatus: 'HAS_ALLERGIES',
      allergies: [{ allergenCode: 'SOY', label: '' }],
      exclusions: [],
    })
    const strictRequest: CandidateRequest = {
      ...request,
      participants: [soyAllergic],
      extraPortions: 0,
    }
    const safe = recipeById('r-chicken-rice')
    const tofu = recipeById('r-tofu-stirfry')
    const [safeCandidate] = findMealCandidates({
      ...strictRequest,
      recipes: [safe],
    }).candidates
    const asTofu = {
      ...(safeCandidate ?? firstCandidate()),
      recipeId: tofu.id,
      recipeVersion: tofu.version,
    }

    expect(
      verifyMenuCandidate(asTofu, { ...tofu, servingsMax: 6 }, strictRequest),
    ).toBe(false)
    expect(
      verifyMenuCandidate(
        safeCandidate ?? firstCandidate(),
        safe,
        strictRequest,
      ),
    ).toBe(true)
  })

  test('refuses a candidate that belongs to another recipe', () => {
    const { recipeId } = firstCandidate()
    const other = recipes.find(
      ({ id, mealType }) => id !== recipeId && mealType === 'DINNER',
    )

    expect(
      verifyMenuCandidate(
        firstCandidate(),
        other ?? recipeById('r-chicken-rice'),
        request,
      ),
    ).toBe(false)
  })
})

const nameArbitrary = fastCheck.constantFrom(
  'rice',
  'chicken',
  'peanut butter',
  'soy sauce',
  'cilantro',
  'kiwi',
  'olive oil',
)

const recipeArbitrary = fastCheck
  .record({
    id: fastCheck.uuid(),
    varietyKey: fastCheck.constantFrom('a', 'b', 'c', 'd', 'e'),
    totalMinutes: fastCheck.integer({ min: 5, max: 120 }),
    servingsMax: fastCheck.integer({ min: 4, max: 12 }),
    kcalPerServing: fastCheck.double({
      min: 100,
      max: 1500,
      noNaN: true,
      noDefaultInfinity: true,
    }),
    ingredients: fastCheck.array(anyIngredientArbitrary, {
      minLength: 1,
      maxLength: 4,
    }),
  })
  .map((parts): CandidateRecipe => ({
    ...parts,
    version: 1,
    mealType: 'DINNER',
    servings: 2,
    servingsMin: 1,
  }))

const restrictionsArbitrary = fastCheck
  .record({
    allergies: allergiesArbitrary(0),
    exclusions: fastCheck.array(nameArbitrary, { maxLength: 2 }),
    status: fastCheck.constantFrom(null, 'UNKNOWN', 'NONE', 'HAS_ALLERGIES'),
  })
  .map(({ allergies, exclusions, status }): PersonRestrictions => ({
    allergyStatus: status,
    allergies: status === 'HAS_ALLERGIES' ? allergies : [],
    exclusions,
  }))

const consistentRestrictionsArbitrary = fastCheck
  .record({
    allergies: allergiesArbitrary(1),
    exclusions: fastCheck.array(nameArbitrary, { maxLength: 2 }),
    hasAllergies: fastCheck.boolean(),
  })
  .map(({ allergies, exclusions, hasAllergies }): PersonRestrictions => ({
    allergyStatus: hasAllergies ? 'HAS_ALLERGIES' : 'NONE',
    allergies: hasAllergies ? allergies : [],
    exclusions,
  }))

function participantArbitraryWith(
  restrictions: fastCheck.Arbitrary<PersonRestrictions>,
) {
  return fastCheck
    .record({
      personId: fastCheck.uuid(),
      dailyKcal: fastCheck.double({
        min: 800,
        max: 4000,
        noNaN: true,
        noDefaultInfinity: true,
      }),
      restrictions,
      preferences: fastCheck.uniqueArray(
        fastCheck.record({
          name: nameArbitrary,
          rating: fastCheck.integer({ min: 1, max: 5 }),
        }),
        { maxLength: 3, selector: ({ name }) => name },
      ),
    })
    .map((parts): CandidateParticipant => parts)
}

function requestArbitraryFor(
  minParticipants: number,
  restrictions: fastCheck.Arbitrary<PersonRestrictions> = restrictionsArbitrary,
) {
  return fastCheck
    .record({
      participants: fastCheck.uniqueArray(
        participantArbitraryWith(restrictions),
        {
          minLength: minParticipants,
          maxLength: 3,
          selector: ({ personId }) => personId,
        },
      ),
      recipes: fastCheck.uniqueArray(recipeArbitrary, {
        maxLength: 12,
        selector: ({ id }) => id,
      }),
      extraPortions: fastCheck.integer({
        min: minParticipants === 0 ? 1 : 0,
        max: 4,
      }),
    })
    .map((parts): CandidateRequest => ({ ...parts, mealType: 'DINNER' }))
}

const requestArbitrary = requestArbitraryFor(1)
const consistentRequestArbitrary = requestArbitraryFor(
  1,
  consistentRestrictionsArbitrary,
)

interface RankKey {
  scoreKey: number
  deviationKey: number
  recipeId: string
}

function isStrictlyAfter(previous: RankKey, current: RankKey) {
  if (current.scoreKey !== previous.scoreKey) {
    return current.scoreKey < previous.scoreKey
  }
  if (current.deviationKey !== previous.deviationKey) {
    return current.deviationKey > previous.deviationKey
  }
  return current.recipeId > previous.recipeId
}

function recipeOf({ recipes: all }: CandidateRequest, recipeId: string) {
  const recipe = all.find(({ id }) => id === recipeId)
  if (recipe) return recipe
  throw new Error(`A candidate points to an unknown recipe ${recipeId}`)
}

function eligibleIds(
  { recipes: all }: CandidateRequest,
  excludedIds: Set<string>,
) {
  return new Set(all.map(({ id }) => id).filter((id) => !excludedIds.has(id)))
}

describe('findMealCandidates properties', () => {
  test('the generated requests do find candidates and exclusions', () => {
    const results = fastCheck
      .sample(requestArbitrary, 300)
      .map((request) => findMealCandidates(request))

    expect(results.some(({ candidates }) => candidates.length > 0)).toBe(true)
    expect(results.some(({ excluded }) => excluded.length > 0)).toBe(true)
  })

  test('a restriction of any participant is never broken by a candidate', () => {
    fastCheck.assert(
      fastCheck.property(requestArbitrary, (request) => {
        const { candidates } = findMealCandidates(request)

        return candidates.every(({ recipeId }) =>
          checkSharedMeal(
            recipeOf(request, recipeId).ingredients,
            request.participants.map(({ personId, restrictions }) => ({
              personId,
              restrictions,
              addOns: [],
            })),
          ).every(({ result }) => isEligibleForAutoPlan(result)),
        )
      }),
    )
  })

  test('with nobody to check, no candidate has an unverified ingredient', () => {
    fastCheck.assert(
      fastCheck.property(requestArbitraryFor(0), (request) => {
        const { candidates } = findMealCandidates({
          ...request,
          participants: [],
        })

        return candidates.every(({ recipeId }) =>
          recipeOf(request, recipeId).ingredients.every(
            ({ allergenMetadata }) => allergenMetadata.status === 'KNOWN',
          ),
        )
      }),
    )
  })

  test('there are at most three candidates, distinct and best first', () => {
    fastCheck.assert(
      fastCheck.property(requestArbitrary, (request) => {
        const { candidates } = findMealCandidates(request)
        const keys = candidates.map(
          ({ recipeId }) => recipeOf(request, recipeId).varietyKey,
        )
        const ranks = candidates.map(
          ({ score, maxDeviationRatio, recipeId }) => ({
            scoreKey: Math.round(score * CANDIDATE_SCORING.rankPrecision),
            deviationKey: Math.round(
              maxDeviationRatio * CANDIDATE_SCORING.rankPrecision,
            ),
            recipeId,
          }),
        )

        return (
          candidates.length <= CANDIDATE_LIMITS.maxCandidates &&
          new Set(keys).size === keys.length &&
          ranks.every(
            (rank, index) =>
              index === 0 || isStrictlyAfter(ranks[index - 1] ?? rank, rank),
          )
        )
      }),
    )
  })

  test('the answer does not depend on the order of the recipes', () => {
    fastCheck.assert(
      fastCheck.property(requestArbitrary, (request) => {
        const forward = findMealCandidates(request)
        const backward = findMealCandidates({
          ...request,
          recipes: [...request.recipes].reverse(),
        })

        return JSON.stringify(forward) === JSON.stringify(backward)
      }),
    )
  })

  test('a Not For Me list never changes what is excluded, and never depends on any order', () => {
    const dislikedArbitrary = requestArbitrary.chain((request) =>
      fastCheck.subarray(request.recipes.map(({ id }) => id)).map((ids) => ({
        request,
        dislikedRecipeIds: [...ids, 'unknown-recipe'],
      })),
    )

    fastCheck.assert(
      fastCheck.property(
        dislikedArbitrary,
        ({ request, dislikedRecipeIds }) => {
          const plain = findMealCandidates(request)
          const withDislikes = findMealCandidates({
            ...request,
            dislikedRecipeIds,
          })
          const reordered = findMealCandidates({
            ...request,
            recipes: [...request.recipes].reverse(),
            dislikedRecipeIds: [...dislikedRecipeIds].reverse(),
          })

          return (
            JSON.stringify(withDislikes.excluded) ===
              JSON.stringify(plain.excluded) &&
            withDislikes.consideredCount === plain.consideredCount &&
            JSON.stringify(withDislikes) === JSON.stringify(reordered)
          )
        },
      ),
    )
  })

  test('portions stay on the step and servings inside the recipe range', () => {
    const { minFactor, maxFactor, step } = PORTION_LIMITS
    fastCheck.assert(
      fastCheck.property(requestArbitrary, (request) => {
        const { candidates } = findMealCandidates(request)

        return candidates.every((candidate) => {
          const recipe = recipeOf(request, candidate.recipeId)
          const factorSum = candidate.portions.reduce(
            (total, { factor }) => total + factor,
            0,
          )
          return (
            candidate.portions.every(
              ({ factor }) =>
                factor >= minFactor &&
                factor <= maxFactor &&
                Math.abs(factor / step - Math.round(factor / step)) < 1e-9,
            ) &&
            candidate.servingsNeeded === factorSum + request.extraPortions &&
            candidate.servingsNeeded >= recipe.servingsMin &&
            candidate.servingsNeeded <= recipe.servingsMax
          )
        })
      }),
    )
  })

  test('every candidate passes the final check', () => {
    fastCheck.assert(
      fastCheck.property(requestArbitrary, (request) =>
        findMealCandidates(request).candidates.every((candidate) =>
          verifyMenuCandidate(
            candidate,
            recipeOf(request, candidate.recipeId),
            request,
          ),
        ),
      ),
    )
  })

  test('adding an allergy to a consistent answer never makes a recipe eligible', () => {
    fastCheck.assert(
      fastCheck.property(
        consistentRequestArbitrary,
        allergenCodeArbitrary,
        (request, code) => {
          const stricter = request.participants.map((participant, index) =>
            index === 0
              ? {
                  ...participant,
                  restrictions: {
                    allergyStatus: participant.restrictions.allergyStatus,
                    allergies: [
                      ...participant.restrictions.allergies,
                      { allergenCode: code, label: '' },
                    ],
                    exclusions: participant.restrictions.exclusions,
                  },
                }
              : participant,
          )
          const before = findMealCandidates(request)
          const after = findMealCandidates({
            ...request,
            participants: stricter,
          })
          const eligibleBefore = eligibleIds(
            request,
            new Set(before.excluded.map(({ recipeId }) => recipeId)),
          )
          const eligibleAfter = eligibleIds(
            request,
            new Set(after.excluded.map(({ recipeId }) => recipeId)),
          )

          return [...eligibleAfter].every((id) => eligibleBefore.has(id))
        },
      ),
    )
  })
})

import * as fastCheck from 'fast-check'
import { describe, expect, test } from 'vitest'

import { isEligibleForAutoPlan } from './allergens.js'
import { MEAL_TYPES, MENU_LIMITS } from './constants.js'
import golden from './golden/menu-plan.json' with { type: 'json' }
import { planMenus, verifyMenuPlan } from './menu-plan.js'
import { checkSharedMeal } from './shared-meal.js'
import { codeOf } from './test-support/arbitraries.js'
import {
  participantArbitraryWith,
  recipeArbitrary,
  restrictionsArbitrary,
} from './test-support/candidate-arbitraries.js'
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
  LockedMeal,
  MealType,
  MenuPlanRequest,
  MenuPlanVariant,
  MenuSlot,
  MenuSlotResult,
} from './types.js'

interface GoldenCase {
  name: string
  people: string[]
  slots: MenuSlot[]
  locked?: LockedMeal[]
  variants: number
  expectedPools: {
    mealType: string
    consideredCount: number
    eligibleCount: number
    excluded: { recipeId: string; reason: string; personId?: string }[]
  }[]
  expectedVariants: {
    emphasis: string
    slots: string[]
    repeated: { recipeId: string; dates: string[] }[]
  }[]
}

const goldenPeople: Record<string, ParticipantJson> = golden.people
const goldenRecipes = (golden.recipes as RecipeJson[]).map((recipe) =>
  toRecipe(recipe, MEAL_TYPES),
)
const goldenCases: GoldenCase[] = golden.cases as GoldenCase[]

function personOf(personId: string) {
  const person = goldenPeople[personId]
  if (!person) throw new Error(`Unknown person in the golden file: ${personId}`)
  return toParticipant(person)
}

function describeSlot(result: MenuSlotResult) {
  if (result.status === 'UNFILLED') return `unfilled:${result.reason}`
  const { recipeId } = result.candidate
  return result.locked ? `locked:${recipeId}` : recipeId
}

function filledRecipeIds(variant: MenuPlanVariant) {
  return variant.slots.flatMap((result) =>
    result.status === 'FILLED' ? [result.candidate.recipeId] : [],
  )
}

function dinnerSlots(count: number): MenuSlot[] {
  return Array.from({ length: count }, (_value, index) => ({
    date: `2026-02-${String(index + 1).padStart(2, '0')}`,
    mealType: 'DINNER',
  }))
}

function planFor(
  recipes: readonly CandidateRecipe[],
  slots: readonly MenuSlot[],
  changes: Partial<MenuPlanRequest> = {},
): MenuPlanRequest {
  return {
    slots,
    participants: [personOf('solo')],
    extraPortions: 0,
    recipes,
    ...changes,
  }
}

describe('planMenus golden cases', () => {
  test.each(goldenCases)(
    '$name',
    ({ people, slots, locked, variants, expectedPools, expectedVariants }) => {
      const request = planFor(goldenRecipes, slots, {
        participants: people.map(personOf),
        variants,
        ...(locked ? { lockedMeals: locked } : {}),
      })

      const result = planMenus(request)

      expect(result.pools).toEqual(expectedPools)
      expect(
        result.variants.map(({ emphasis, slots: results, warnings }) => ({
          emphasis,
          slots: results.map(describeSlot),
          repeated: warnings.map(({ recipeId, slots: repeated }) => ({
            recipeId,
            dates: repeated.map(({ date }) => date),
          })),
        })),
      ).toEqual(expectedVariants)
      for (const variant of result.variants) {
        expect(verifyMenuPlan(variant, request)).toBe(true)
      }
    },
  )
})

describe('planMenus period terms', () => {
  const minutesOf = (id: string, totalMinutes: number, ...foods: string[]) =>
    recipeWith(
      id,
      foods.map((food) => knownIngredient(food)),
      {
        totalMinutes,
      },
    )

  test('prefers another culinary family when the scores are close', () => {
    const recipes = [
      { ...minutesOf('a', 30, 'a1'), familyKey: 'thai' },
      { ...minutesOf('b', 31, 'b1'), familyKey: 'thai' },
      { ...minutesOf('c', 36, 'c1'), familyKey: 'italian' },
    ]

    const [variant] = planMenus(
      planFor(recipes, dinnerSlots(2), { variants: 1 }),
    ).variants

    expect(variant && filledRecipeIds(variant)).toEqual(['a', 'c'])
  })

  test('keeps the same family when the alternative is much worse', () => {
    const recipes = [
      { ...minutesOf('a', 30, 'a1'), familyKey: 'thai' },
      { ...minutesOf('b', 31, 'b1'), familyKey: 'thai' },
      { ...minutesOf('c', 120, 'c1'), familyKey: 'italian' },
    ]

    const [variant] = planMenus(
      planFor(recipes, dinnerSlots(2), { variants: 1 }),
    ).variants

    expect(variant && filledRecipeIds(variant)).toEqual(['a', 'b'])
  })

  test.each([
    ['shares a food with the first meal', 'rice', ['a', 'b']],
    ['shares nothing with the first meal', 'potato', ['a', 'c']],
  ])('a recipe that %s', (_name, sharedFood, expectedIds) => {
    const recipes = [
      minutesOf('a', 30, 'rice', 'a1'),
      minutesOf('b', 36, sharedFood, 'b1'),
      minutesOf('c', 33, 'c1', 'c2'),
    ]

    const [variant] = planMenus(
      planFor(recipes, dinnerSlots(2), { variants: 1 }),
    ).variants

    expect(variant && filledRecipeIds(variant)).toEqual(expectedIds)
  })

  test('uses an unused recipe even when it is far worse than a repeat', () => {
    const recipes = [minutesOf('a', 30, 'a1'), minutesOf('b', 120, 'b1')]

    const [variant] = planMenus(
      planFor(recipes, dinnerSlots(2), {
        variants: 1,
        dislikedRecipeIds: ['b'],
        participants: [
          {
            ...personOf('solo'),
            preferences: [
              { name: 'a1', rating: 5 },
              { name: 'b1', rating: 1 },
            ],
          },
        ],
      }),
    ).variants

    expect(variant && filledRecipeIds(variant)).toEqual(['a', 'b'])
  })

  test('revisits an early slot once the later slots are known', () => {
    const recipes = [
      minutesOf('dinner-a', 30, 'a1', 'a2'),
      minutesOf('dinner-c', 33, 'rice', 'c1'),
      recipeWith('lunch-l', [knownIngredient('rice'), knownIngredient('l1')], {
        mealType: 'LUNCH',
      }),
    ]
    const slots: MenuSlot[] = [
      { date: '2026-02-01', mealType: 'DINNER' },
      { date: '2026-02-02', mealType: 'LUNCH' },
    ]

    const [variant] = planMenus(
      planFor(recipes, slots, { variants: 1 }),
    ).variants

    expect(variant && filledRecipeIds(variant)).toEqual(['dinner-c', 'lunch-l'])
  })

  test('returns one variant when every slot is unfilled', () => {
    const pesto = INGREDIENT_LIBRARY['pesto']
    if (!pesto) throw new Error('The fixture library has no pesto')
    const request = planFor(
      [recipeWith('r-pesto', [pesto]), recipeWith('r-pesto-2', [pesto])],
      dinnerSlots(3),
      { participants: [personOf('allergic')] },
    )

    const { variants } = planMenus(request)

    expect(variants).toHaveLength(1)
    expect(variants[0]?.slots.map(describeSlot)).toEqual([
      'unfilled:NO_ELIGIBLE_RECIPE',
      'unfilled:NO_ELIGIBLE_RECIPE',
      'unfilled:NO_ELIGIBLE_RECIPE',
    ])
  })

  test('orders slots by date and then by meal type', () => {
    const slots: MenuSlot[] = [
      { date: '2026-02-02', mealType: 'DINNER' },
      { date: '2026-02-01', mealType: 'SNACK' },
      { date: '2026-02-01', mealType: 'BREAKFAST' },
    ]

    const [variant] = planMenus(planFor([], slots, { variants: 1 })).variants

    expect(
      variant?.slots.map(({ date, mealType }) => `${date} ${mealType}`),
    ).toEqual(['2026-02-01 BREAKFAST', '2026-02-01 SNACK', '2026-02-02 DINNER'])
  })
})

describe('planMenus with excluded meals', () => {
  const recipes = [
    recipeWith('a', [knownIngredient('a1')], { totalMinutes: 20 }),
    recipeWith('b', [knownIngredient('b1')], { totalMinutes: 30 }),
    recipeWith('c', [knownIngredient('c1')], { totalMinutes: 40 }),
  ]
  const [monday, tuesday] = dinnerSlots(2) as [MenuSlot, MenuSlot]

  test('keeps an excluded recipe out of its slot only', () => {
    const [variant] = planMenus(
      planFor(recipes, [monday, tuesday], {
        variants: 1,
        excludedMeals: [{ ...monday, recipeId: 'a' }],
      }),
    ).variants

    expect(variant?.slots.map(describeSlot)).toEqual(['b', 'a'])
  })

  test('says a slot ran out of new recipes when every eligible one is excluded', () => {
    const [variant] = planMenus(
      planFor(recipes, [monday], {
        variants: 1,
        excludedMeals: ['a', 'b', 'c'].map((recipeId) => ({
          ...monday,
          recipeId,
        })),
      }),
    ).variants

    expect(variant?.slots.map(describeSlot)).toEqual(['unfilled:NO_NEW_RECIPE'])
  })

  test('still says no recipe is eligible when the exclusions are not the reason', () => {
    const pesto = INGREDIENT_LIBRARY['pesto']
    if (!pesto) throw new Error('The fixture library has no pesto')

    const [variant] = planMenus(
      planFor([recipeWith('r-pesto', [pesto])], [monday], {
        variants: 1,
        participants: [personOf('allergic')],
        excludedMeals: [{ ...monday, recipeId: 'r-pesto' }],
      }),
    ).variants

    expect(variant?.slots.map(describeSlot)).toEqual([
      'unfilled:NO_ELIGIBLE_RECIPE',
    ])
  })

  test('never fills a slot with a recipe excluded from it', () => {
    const excludedRequestArbitrary = menuRequestArbitrary
      .filter(({ recipes: pool }) => pool.length > 0)
      .chain((request) =>
        fastCheck
          .uniqueArray(
            fastCheck.record({
              slot: fastCheck.constantFrom(...request.slots),
              recipe: fastCheck.constantFrom(...request.recipes),
            }),
            { maxLength: 6 },
          )
          .map((pairs) => ({
            ...request,
            excludedMeals: pairs.map(({ slot, recipe }) => ({
              ...slot,
              recipeId: recipe.id,
            })),
          })),
      )

    fastCheck.assert(
      fastCheck.property(excludedRequestArbitrary, (request) =>
        planMenus(request).variants.every(({ slots }) =>
          slots.every(
            (result) =>
              result.status === 'UNFILLED' ||
              !(request.excludedMeals ?? []).some(
                ({ date, mealType, recipeId }) =>
                  date === result.date &&
                  mealType === result.mealType &&
                  recipeId === result.candidate.recipeId,
              ),
          ),
        ),
      ),
    )
  })
})

describe('planMenus request validation', () => {
  const recipes = [recipeWith('a', [knownIngredient('a1')])]
  const oneSlot = dinnerSlots(1)

  function allSlots(count: number): MenuSlot[] {
    return Array.from({ length: count }, (_value, index) => ({
      date: `2026-03-${String(Math.floor(index / MEAL_TYPES.length) + 1).padStart(2, '0')}`,
      mealType: MEAL_TYPES[index % MEAL_TYPES.length] ?? 'DINNER',
    }))
  }

  test.each<[string, Partial<MenuPlanRequest>]>([
    ['no slots', { slots: [] }],
    [
      'more slots than the limit',
      { slots: allSlots(MENU_LIMITS.maxSlots + 1) },
    ],
    ['a duplicate slot', { slots: [...oneSlot, ...oneSlot] }],
    [
      'an impossible date',
      { slots: [{ date: '2026-02-30', mealType: 'DINNER' }] },
    ],
    [
      'a date without padding',
      { slots: [{ date: '2026-2-3', mealType: 'DINNER' }] },
    ],
    [
      'a date with a time',
      { slots: [{ date: '2026-02-03T10:00', mealType: 'DINNER' }] },
    ],
    [
      'an unknown meal type',
      { slots: [{ date: '2026-02-03', mealType: 'BRUNCH' as MealType }] },
    ],
    [
      'an excluded meal outside the plan',
      {
        excludedMeals: [
          { date: '2030-01-01', mealType: 'DINNER', recipeId: 'a' },
        ],
      },
    ],
    [
      'a locked meal outside the plan',
      {
        lockedMeals: [
          { date: '2030-01-01', mealType: 'DINNER', recipeId: 'a' },
        ],
      },
    ],
    [
      'two locked meals for one slot',
      {
        lockedMeals: [
          { ...dinnerSlots(1)[0]!, recipeId: 'a' },
          { ...dinnerSlots(1)[0]!, recipeId: 'b' },
        ],
      },
    ],
    ['no variants', { variants: 0 }],
    ['too many variants', { variants: MENU_LIMITS.maxVariants + 1 }],
    ['a fractional number of variants', { variants: 1.5 }],
  ])('rejects %s', (_name, changes) => {
    expect(codeOf(() => planMenus(planFor(recipes, oneSlot, changes)))).toBe(
      'MENU_REQUEST_INVALID',
    )
  })

  test('accepts the largest plan', () => {
    const { variants } = planMenus(
      planFor(recipes, allSlots(MENU_LIMITS.maxSlots)),
    )

    expect(variants[0]?.slots).toHaveLength(MENU_LIMITS.maxSlots)
  })

  test('refuses a plan for nobody', () => {
    expect(
      codeOf(() => planMenus(planFor(recipes, oneSlot, { participants: [] }))),
    ).toBe('PARTICIPANTS_EMPTY')
  })
})

describe('verifyMenuPlan', () => {
  const request = planFor(goldenRecipes, dinnerSlots(3), {
    participants: [personOf('allergic')],
    variants: 1,
  })
  const [plan] = planMenus(request).variants

  function planOrFail() {
    if (plan) return plan
    throw new Error('The plan has no variant')
  }

  test('accepts a plan of the engine', () => {
    expect(verifyMenuPlan(planOrFail(), request)).toBe(true)
  })

  test('refuses a slot that now points at a blocked recipe', () => {
    const { slots } = planOrFail()
    const [first, ...others] = slots
    if (first?.status !== 'FILLED') throw new Error('The first slot is empty')
    const tampered = {
      ...planOrFail(),
      slots: [
        { ...first, candidate: { ...first.candidate, recipeId: 'r-salmon' } },
        ...others,
      ],
    }

    expect(verifyMenuPlan(tampered, request)).toBe(false)
  })

  test('refuses a slot placed on another meal type', () => {
    const { slots } = planOrFail()
    const [first, ...others] = slots
    if (first?.status !== 'FILLED') throw new Error('The first slot is empty')

    expect(
      verifyMenuPlan(
        {
          ...planOrFail(),
          slots: [{ ...first, mealType: 'LUNCH' }, ...others],
        },
        request,
      ),
    ).toBe(false)
  })

  test.each([
    ['a missing slot', (slots: MenuSlotResult[]) => slots.slice(1)],
    [
      'a duplicated slot',
      (slots: MenuSlotResult[]) =>
        [slots[0], ...slots.slice(0, -1)].flatMap((slot) =>
          slot ? [slot] : [],
        ),
    ],
  ])('refuses %s', (_name, change) => {
    const { slots } = planOrFail()

    expect(
      verifyMenuPlan({ ...planOrFail(), slots: change(slots) }, request),
    ).toBe(false)
  })
})

describe('verifyMenuPlan with locked meals', () => {
  const lockedSlot = dinnerSlots(3)[0]
  if (!lockedSlot) throw new Error('The plan has no slot')
  const request = planFor(goldenRecipes, dinnerSlots(3), {
    variants: 1,
    lockedMeals: [{ ...lockedSlot, recipeId: 'r-beans' }],
  })
  const [plan] = planMenus(request).variants

  function replaceSlot(
    index: number,
    change: (result: MenuSlotResult) => MenuSlotResult,
  ) {
    if (!plan) throw new Error('The plan has no variant')
    return {
      ...plan,
      slots: plan.slots.map((result, position) =>
        position === index ? change(result) : result,
      ),
    }
  }

  function filled(result: MenuSlotResult) {
    if (result.status === 'FILLED') return result
    throw new Error('The slot is empty')
  }

  test('accepts the plan of the engine', () => {
    expect(plan && verifyMenuPlan(plan, request)).toBe(true)
  })

  test.each([
    [
      'another recipe in a locked slot',
      0,
      (result: MenuSlotResult) => ({
        ...filled(result),
        candidate: { ...filled(result).candidate, recipeId: 'r-chicken' },
      }),
    ],
    [
      'a locked slot that lost its flag',
      0,
      (result: MenuSlotResult) => ({ ...filled(result), locked: false }),
    ],
    [
      'a free slot that claims to be locked',
      1,
      (result: MenuSlotResult) => ({ ...filled(result), locked: true }),
    ],
    [
      'a locked slot reported as having no recipe',
      0,
      ({ date, mealType }: MenuSlotResult): MenuSlotResult => ({
        date,
        mealType,
        status: 'UNFILLED',
        reason: 'NO_ELIGIBLE_RECIPE',
      }),
    ],
    [
      'a free slot reported as a failed lock',
      1,
      ({ date, mealType }: MenuSlotResult): MenuSlotResult => ({
        date,
        mealType,
        status: 'UNFILLED',
        reason: 'LOCKED_RECIPE_NOT_ELIGIBLE',
      }),
    ],
  ])('refuses %s', (_name, index, change) => {
    expect(verifyMenuPlan(replaceSlot(index, change), request)).toBe(false)
  })
})

const SLOT_DATES = ['2026-03-01', '2026-03-02', '2026-03-03']
const FAMILIES = ['f1', 'f2', 'f3']
const FOODS = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6']

const menuRecipeArbitrary = fastCheck
  .record({
    recipe: recipeArbitrary,
    mealType: fastCheck.constantFrom(...MEAL_TYPES),
    familyKey: fastCheck.constantFrom(...FAMILIES),
    foodKeys: fastCheck.subarray(FOODS),
  })
  .map(({ recipe, ...changes }): CandidateRecipe => ({ ...recipe, ...changes }))

const slotsArbitrary = fastCheck.uniqueArray(
  fastCheck.record({
    date: fastCheck.constantFrom(...SLOT_DATES),
    mealType: fastCheck.constantFrom(...MEAL_TYPES),
  }),
  {
    minLength: 1,
    maxLength: 8,
    selector: ({ date, mealType }) => `${date}|${mealType}`,
  },
)

const participantsArbitrary = fastCheck.uniqueArray(
  participantArbitraryWith(restrictionsArbitrary),
  { minLength: 1, maxLength: 3, selector: ({ personId }) => personId },
)

const menuRequestArbitrary = fastCheck
  .record({
    slots: slotsArbitrary,
    participants: participantsArbitrary,
    recipes: fastCheck.uniqueArray(menuRecipeArbitrary, {
      maxLength: 14,
      selector: ({ id }) => id,
    }),
    extraPortions: fastCheck.integer({ min: 0, max: 2 }),
    variants: fastCheck.integer({ min: 1, max: MENU_LIMITS.maxVariants }),
  })
  .map((parts): MenuPlanRequest => parts)

function isSafeForEveryone(
  recipe: CandidateRecipe,
  participants: readonly CandidateParticipant[],
) {
  return checkSharedMeal(
    recipe.ingredients,
    participants.map(({ personId, restrictions }) => ({
      personId,
      restrictions,
      addOns: [],
    })),
  ).every(({ result }) => isEligibleForAutoPlan(result))
}

function recipeOf({ recipes }: MenuPlanRequest, recipeId: string) {
  const recipe = recipes.find(({ id }) => id === recipeId)
  if (recipe) return recipe
  throw new Error(`A slot points to an unknown recipe ${recipeId}`)
}

const COVERAGE_SAMPLE = { numRuns: 400, seed: 37 }

describe('planMenus properties', () => {
  test('the generated requests fill slots, leave slots and repeat recipes', () => {
    const sampled = fastCheck
      .sample(menuRequestArbitrary, COVERAGE_SAMPLE)
      .map((request) => planMenus(request))
    const results = sampled.flatMap(({ variants }) => variants)
    const slots = results.flatMap((variant) => variant.slots)

    expect(slots.some(({ status }) => status === 'FILLED')).toBe(true)
    expect(slots.some(({ status }) => status === 'UNFILLED')).toBe(true)
    expect(results.some(({ warnings }) => warnings.length > 0)).toBe(true)
    expect(sampled.some(({ variants }) => variants.length > 1)).toBe(true)
  })

  test('a restriction of any participant is never broken by a slot', () => {
    fastCheck.assert(
      fastCheck.property(menuRequestArbitrary, (request) =>
        planMenus(request).variants.every(
          (variant) =>
            verifyMenuPlan(variant, request) &&
            filledRecipeIds(variant).every((recipeId) =>
              isSafeForEveryone(
                recipeOf(request, recipeId),
                request.participants,
              ),
            ),
        ),
      ),
    )
  })

  test('every variant covers each requested slot once, in order', () => {
    fastCheck.assert(
      fastCheck.property(menuRequestArbitrary, (request) => {
        const { variants } = planMenus(request)
        const expected = request.slots
          .map(
            ({ date, mealType }) => `${date} ${MEAL_TYPES.indexOf(mealType)}`,
          )
          .sort()

        return (
          variants.length >= 1 &&
          variants.length <= (request.variants ?? MENU_LIMITS.maxVariants) &&
          variants.every(
            ({ slots }) =>
              slots
                .map(
                  ({ date, mealType }) =>
                    `${date} ${MEAL_TYPES.indexOf(mealType)}`,
                )
                .join() === expected.join(),
          )
        )
      }),
    )
  })

  test('the same request gives the same menus whatever the input order', () => {
    fastCheck.assert(
      fastCheck.property(menuRequestArbitrary, (request) => {
        const reversed: MenuPlanRequest = {
          ...request,
          slots: [...request.slots].reverse(),
          recipes: [...request.recipes].reverse(),
          participants: [...request.participants],
        }

        return (
          JSON.stringify(planMenus(request)) ===
            JSON.stringify(planMenus(request)) &&
          JSON.stringify(planMenus(request).variants) ===
            JSON.stringify(planMenus(reversed).variants)
        )
      }),
    )
  })

  test('a recipe is repeated only when a meal type has run out of recipes', () => {
    fastCheck.assert(
      fastCheck.property(menuRequestArbitrary, (request) => {
        const { variants, pools } = planMenus(request)

        return variants.every((variant) =>
          pools.every(({ mealType, eligibleCount }) => {
            const ids = variant.slots.flatMap((result) =>
              result.status === 'FILLED' && result.mealType === mealType
                ? [result.candidate.recipeId]
                : [],
            )
            return new Set(ids).size === Math.min(ids.length, eligibleCount)
          }),
        )
      }),
    )
  })

  test('a slot stays unfilled only for a meal type without eligible recipes', () => {
    fastCheck.assert(
      fastCheck.property(menuRequestArbitrary, (request) => {
        const { variants, pools } = planMenus(request)
        const eligibleByType = new Map(
          pools.map(({ mealType, eligibleCount }) => [mealType, eligibleCount]),
        )

        return variants.every(({ slots }) =>
          slots.every(
            (result) =>
              result.status === 'FILLED' ||
              eligibleByType.get(result.mealType) === 0,
          ),
        )
      }),
    )
  })

  test('two variants of one request differ in more than a fifth of the slots', () => {
    fastCheck.assert(
      fastCheck.property(menuRequestArbitrary, (request) => {
        const { variants } = planMenus(request)

        return variants.every((first, firstIndex) =>
          variants.every((second, secondIndex) => {
            if (secondIndex <= firstIndex) return true
            const same = first.slots.filter(
              (result, index) =>
                describeSlot(result) ===
                describeSlot(second.slots[index] ?? result),
            ).length
            return same / first.slots.length < MENU_LIMITS.maxSimilarity
          }),
        )
      }),
    )
  })

  test('a locked meal is kept when it is eligible and never replaced when it is not', () => {
    const lockedRequestArbitrary = menuRequestArbitrary
      .filter(({ recipes }) => recipes.length > 0)
      .chain((request) =>
        fastCheck
          .record({
            slot: fastCheck.constantFrom(...request.slots),
            recipe: fastCheck.constantFrom(...request.recipes),
          })
          .map(({ slot, recipe }) => ({
            request: {
              ...request,
              lockedMeals: [{ ...slot, recipeId: recipe.id }],
            },
            slot,
            recipe,
          })),
      )

    fastCheck.assert(
      fastCheck.property(
        lockedRequestArbitrary,
        ({ request, slot, recipe }) => {
          const { variants, pools } = planMenus(request)
          const eligible =
            recipe.mealType === slot.mealType &&
            isSafeForEveryone(recipe, request.participants) &&
            (
              pools.find(({ mealType }) => mealType === slot.mealType)
                ?.excluded ?? []
            ).every(({ recipeId }) => recipeId !== recipe.id)

          return variants.every(({ slots }) => {
            const result = slots.find(
              ({ date, mealType }) =>
                date === slot.date && mealType === slot.mealType,
            )
            if (result?.status === 'FILLED') {
              return result.locked && result.candidate.recipeId === recipe.id
            }
            return !eligible && result?.reason === 'LOCKED_RECIPE_NOT_ELIGIBLE'
          })
        },
      ),
    )
  })
})

describe('planMenus on a catalog of the real size', () => {
  const mealTypes: MealType[] = ['BREAKFAST', 'LUNCH', 'DINNER']
  const recipes = mealTypes.flatMap((mealType) =>
    Array.from({ length: 34 }, (_value, index) =>
      recipeWith(
        `${mealType.toLowerCase()}-${String(index).padStart(2, '0')}`,
        [
          knownIngredient(`food-${index % 9}`),
          knownIngredient(`side-${index}`),
        ],
        {
          mealType,
          totalMinutes: 10 + (index % 7) * 10,
          familyKey: `family-${index % 5}`,
          varietyKey: `variety-${index % 8}`,
        },
      ),
    ),
  )
  const slots: MenuSlot[] = Array.from({ length: 7 }, (_day, index) =>
    mealTypes.map((mealType) => ({
      date: `2026-04-${String(index + 1).padStart(2, '0')}`,
      mealType,
    })),
  ).flat()

  const dinners = Array.from({ length: 40 }, (_value, index) =>
    recipeWith(
      `dinner-${String(index).padStart(2, '0')}`,
      [knownIngredient(`main-${index}`)],
      { totalMinutes: 10 + index * 2 },
    ),
  )

  test('fills a month of dinners from a pool larger than the cap', () => {
    const request = planFor(dinners, dinnerSlots(28))

    const { variants } = planMenus(request)

    expect(variants.length).toBeGreaterThanOrEqual(1)
    for (const variant of variants) {
      expect(variant.slots.every(({ status }) => status === 'FILLED')).toBe(
        true,
      )
      expect(variant.warnings).toEqual([])
      expect(verifyMenuPlan(variant, request)).toBe(true)
    }
  })

  test('keeps a locked recipe that ranks below the pool cap', () => {
    const [slot] = dinnerSlots(4)
    if (!slot) throw new Error('The plan has no slot')
    const request = planFor(dinners, dinnerSlots(4), {
      variants: 1,
      lockedMeals: [{ ...slot, recipeId: 'dinner-39' }],
    })

    const [variant] = planMenus(request).variants

    expect(variant?.slots[0] && describeSlot(variant.slots[0])).toBe(
      'locked:dinner-39',
    )
  })

  test('fills a week of three meals with no repeat in every variant', () => {
    const request = planFor(recipes, slots)

    const { variants } = planMenus(request)

    expect(variants.length).toBeGreaterThanOrEqual(2)
    for (const variant of variants) {
      expect(variant.slots).toHaveLength(21)
      expect(variant.slots.every(({ status }) => status === 'FILLED')).toBe(
        true,
      )
      expect(variant.warnings).toEqual([])
      expect(verifyMenuPlan(variant, request)).toBe(true)
    }
  })
})

import { describe, expect, it } from 'vitest'

import { flagsOf } from './catalog-batch.js'
import { ESTIMATE_SOURCE_PREFIX } from './constants.js'

function perServingOf(kcal: number | null) {
  return { kcal, proteinG: 1, fatG: 1, carbsG: 1 }
}

function computedWith(
  kcal: number | null,
  differenceRatio: number | null,
  energy: { statedKcal?: number | null; macroKcal?: number | null } = {},
) {
  return {
    nutrition: {
      perServing: perServingOf(kcal),
      missing: [],
      energyCheck: { ...energy, differenceRatio },
    },
  }
}

const SHORTFALL = { statedKcal: 900, macroKcal: 1000 }

const EXCESS = { statedKcal: 1000, macroKcal: 900 }

const plainFood = { sourceDescription: 'USDA', allergenKnowledge: 'KNOWN' }

function flags(
  computed: unknown,
  foods = [plainFood],
  unverified = false,
  mealType: 'DINNER' | 'SNACK' = 'DINNER',
) {
  return flagsOf({
    mealType,
    computed,
    compositionUnverified: unverified,
    foods,
  })
}

describe('flagsOf', () => {
  it('has no flag for a plain recipe', () => {
    expect(flags(computedWith(500, 0.02))).toEqual([])
  })

  it.each([
    [99, ['KCAL_OUTLIER']],
    [100, []],
    [1200, []],
    [1201, ['KCAL_OUTLIER']],
    [null, ['KCAL_OUTLIER']],
  ])('flags %s kcal per serving as %j', (kcal, expected) => {
    expect(flags(computedWith(kcal, 0.01))).toEqual(expected)
  })

  it.each([
    [79, ['KCAL_OUTLIER']],
    [80, []],
  ])('flags a snack of %s kcal per serving as %j', (kcal, expected) => {
    expect(
      flags(computedWith(kcal, 0.01), [plainFood], false, 'SNACK'),
    ).toEqual(expected)
  })

  it.each([
    ['above the macros by 5%', EXCESS, 0.05, []],
    ['above the macros by more than 5%', EXCESS, 0.0501, ['ENERGY_MISMATCH']],
    ['below the macros by 15%', SHORTFALL, 0.15, []],
    [
      'below the macros by more than 15%',
      SHORTFALL,
      0.1501,
      ['ENERGY_MISMATCH'],
    ],
    [
      'of an unknown direction by more than 5%',
      {},
      0.0501,
      ['ENERGY_MISMATCH'],
    ],
    ['that was not measured', SHORTFALL, null, ['ENERGY_MISMATCH']],
  ])('flags an energy %s as %j', (_name, energy, ratio, expected) => {
    expect(flags(computedWith(500, ratio, energy))).toEqual(expected)
  })

  it('flags a missing energy check', () => {
    expect(
      flags({
        nutrition: {
          perServing: perServingOf(500),
          missing: [],
          energyCheck: null,
        },
      }),
    ).toEqual(['ENERGY_MISMATCH'])
  })

  it.each([[null], [{}], [{ nutrition: null }], ['unreadable']])(
    'flags a computed result %j as incomplete',
    (computed) => {
      expect(flags(computed)).toEqual(['NUTRITION_INCOMPLETE'])
    },
  )

  it('flags missing nutrient data as incomplete', () => {
    expect(
      flags({
        nutrition: {
          perServing: perServingOf(500),
          missing: [{}],
          energyCheck: { differenceRatio: 0 },
        },
      }),
    ).toEqual(['NUTRITION_INCOMPLETE'])
  })

  it('flags an estimated food', () => {
    expect(
      flags(computedWith(500, 0.01), [
        {
          sourceDescription: `${ESTIMATE_SOURCE_PREFIX} (SIMILAR_PRODUCT).`,
          allergenKnowledge: 'KNOWN',
        },
      ]),
    ).toEqual(['ESTIMATED_FOOD'])
  })

  it.each([
    ['a food with unknown allergens', false, 'UNKNOWN'],
    ['a recipe marked unverified', true, 'KNOWN'],
  ])('flags %s as unverified composition', (_name, unverified, knowledge) => {
    expect(
      flags(
        computedWith(500, 0.01),
        [{ sourceDescription: 'USDA', allergenKnowledge: knowledge }],
        unverified,
      ),
    ).toEqual(['UNVERIFIED_COMPOSITION'])
  })
})

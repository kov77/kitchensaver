import type { AllergenBadge } from '@/api/types'

import {
  describeAllergens,
  describeDishWarnings,
  summarizeAllergens,
} from './allergens'

function badge(changes: Partial<AllergenBadge> = {}): AllergenBadge {
  return {
    allergens: [],
    mayContainAllergens: [],
    possibleAllergens: [],
    unverifiedIngredientIds: [],
    ...changes,
  }
}

describe('summarizeAllergens', () => {
  it('joins the badges of all portions without repeating a code', () => {
    const result = summarizeAllergens([
      badge({ allergens: ['MILK', 'EGG'], mayContainAllergens: ['SOY'] }),
      badge({ allergens: ['MILK'], possibleAllergens: ['WHEAT'] }),
    ])

    expect(result).toEqual({
      contains: ['MILK', 'EGG'],
      mayContain: ['SOY'],
      possible: ['WHEAT'],
      hasUnverified: false,
    })
  })

  it('reports unverified ingredients of any portion', () => {
    const result = summarizeAllergens([
      badge(),
      badge({ unverifiedIngredientIds: ['ingredient-1'] }),
    ])

    expect(result.hasUnverified).toBe(true)
  })

  it('has nothing to report when there are no badges', () => {
    expect(summarizeAllergens([])).toEqual({
      contains: [],
      mayContain: [],
      possible: [],
      hasUnverified: false,
    })
  })
})

describe('describeAllergens', () => {
  it('names known allergens and keeps an unknown code visible', () => {
    expect(describeAllergens(['MILK', 'NEW_CODE'])).toBe('Milk, NEW_CODE')
  })
})

describe('describeDishWarnings', () => {
  it('names what a dish contains first', () => {
    expect(
      describeDishWarnings(
        [badge({ allergens: ['FISH'], mayContainAllergens: ['SOY'] })],
        2,
      ),
    ).toBe('Contains: Fish · Notes: 3 · details')
  })

  it('names two allergens and counts the rest so the link stays short', () => {
    expect(
      describeDishWarnings(
        [badge({ allergens: ['MILK', 'EGG', 'FISH', 'SOY'] })],
        0,
      ),
    ).toBe('Contains: Milk, Eggs +2 · details')
  })

  it('names what a dish contains without notes when nothing else is hidden', () => {
    expect(describeDishWarnings([badge({ allergens: ['FISH'] })], 0)).toBe(
      'Contains: Fish · details',
    )
  })

  it('names what a dish may contain when it contains nothing', () => {
    expect(
      describeDishWarnings(
        [
          badge({ mayContainAllergens: ['SOY'] }),
          badge({ possibleAllergens: ['WHEAT', 'SOY'] }),
        ],
        0,
      ),
    ).toBe('May contain: Soy, Wheat · details')
  })

  it('counts the notes and an unverified ingredient when no allergen is named', () => {
    expect(
      describeDishWarnings([badge({ unverifiedIngredientIds: ['rice'] })], 1),
    ).toBe('Notes: 2 · details')
  })

  it('shows no link for a dish without any warning', () => {
    expect(describeDishWarnings([badge()], 0)).toBeNull()
  })
})

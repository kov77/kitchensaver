import type { AllergenBadge } from '@/api/types'

import { describeAllergens, summarizeAllergens } from './allergens'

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

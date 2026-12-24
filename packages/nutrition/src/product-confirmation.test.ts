import * as fastCheck from 'fast-check'
import { describe, expect, test } from 'vitest'

import { checkIngredientsForPerson } from './allergens.js'
import {
  MILLISECONDS_PER_DAY,
  PRODUCT_CONFIRMATION_VALID_DAYS,
} from './constants.js'
import {
  applyProductConfirmations,
  isAwaitingLabel,
} from './product-confirmation.js'
import { checkSharedMeal } from './shared-meal.js'
import { allergenCodeArbitrary } from './test-support/allergen-arbitraries.js'
import type {
  AllergenCode,
  CheckedIngredient,
  PersonRestrictions,
  ProductConfirmation,
} from './types.js'

const NOW = new Date('2026-12-15T12:00:00Z')

const bread: CheckedIngredient = {
  id: 'bread',
  names: ['bread'],
  foodKey: 'food:bread',
  foodRevision: 1,
  allergenMetadata: {
    status: 'UNKNOWN',
    reason: 'BRAND_DEPENDENT',
    possibleAllergens: [{ code: 'WHEAT', basis: 'TYPICAL_FORMULATION' }],
  },
}

const rice: CheckedIngredient = {
  id: 'rice',
  names: ['rice'],
  foodKey: 'food:rice',
  foodRevision: 1,
  allergenMetadata: {
    status: 'KNOWN',
    evidence: 'INHERENT',
    allergens: [],
    mayContain: [],
    otherAllergenLabels: [],
  },
}

const unreadableCodes: ProductConfirmation['allergens'] =
  JSON.parse('["GLUTEN"]')

function confirmationOf(
  overrides: Partial<ProductConfirmation> = {},
): ProductConfirmation {
  return {
    foodKey: 'food:bread',
    foodRevision: 1,
    allergens: [],
    mayContain: [],
    ingredientsText: 'Rice flour, water, yeast, salt',
    confirmedAt: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  }
}

function personWith({
  allergies = [],
  exclusions = [],
}: {
  allergies?: AllergenCode[]
  exclusions?: string[]
}): PersonRestrictions {
  return {
    allergyStatus: allergies.length > 0 ? 'HAS_ALLERGIES' : 'NONE',
    allergies: allergies.map((allergenCode) => ({ allergenCode, label: '' })),
    exclusions,
  }
}

function verdictFor(
  confirmations: ProductConfirmation[],
  restrictions: PersonRestrictions,
) {
  const confirmed = applyProductConfirmations([bread, rice], confirmations, NOW)
  return checkIngredientsForPerson(confirmed, restrictions).verdict
}

describe('applyProductConfirmations', () => {
  test('turns a matching unknown ingredient into a label-known one', () => {
    const [confirmed, untouched] = applyProductConfirmations(
      [bread, rice],
      [confirmationOf({ allergens: ['SOY'], mayContain: ['MILK'] })],
      NOW,
    )
    expect(confirmed?.allergenMetadata).toEqual({
      status: 'KNOWN',
      evidence: 'LABEL',
      allergens: ['SOY'],
      mayContain: ['MILK'],
      otherAllergenLabels: [],
    })
    expect(confirmed?.labelText).toBe('Rice flour, water, yeast, salt')
    expect(untouched).toBe(rice)
  })

  test('never changes an ingredient whose composition is already known', () => {
    const wheatRice: CheckedIngredient = {
      ...rice,
      allergenMetadata: {
        status: 'KNOWN',
        evidence: 'INHERENT',
        allergens: ['WHEAT'],
        mayContain: [],
        otherAllergenLabels: [],
      },
    }
    const [result] = applyProductConfirmations(
      [wheatRice],
      [confirmationOf({ foodKey: 'food:rice' })],
      NOW,
    )
    expect(result).toBe(wheatRice)
  })

  test.each([
    ['another food', { foodKey: 'food:buns' }],
    ['another revision of the food', { foodRevision: 2 }],
    ['an empty ingredient text', { ingredientsText: '  \n ' }],
    ['an ingredient text without letters', { ingredientsText: ' - . ' }],
    ['an invisible ingredient text', { ingredientsText: '\u200b\u00ad' }],
    ['an unreadable allergen code', { allergens: unreadableCodes }],
    ['a future date', { confirmedAt: new Date(NOW.getTime() + 1) }],
    ['an invalid date', { confirmedAt: new Date(Number.NaN) }],
    [
      'a date at the end of the validity period',
      {
        confirmedAt: new Date(
          NOW.getTime() -
            PRODUCT_CONFIRMATION_VALID_DAYS * MILLISECONDS_PER_DAY,
        ),
      },
    ],
  ])('ignores a confirmation with %s', (_name, overrides) => {
    const [result] = applyProductConfirmations(
      [bread],
      [confirmationOf(overrides)],
      NOW,
    )
    expect(result).toBe(bread)
  })

  test('accepts a confirmation made just before the validity period ends', () => {
    const confirmedAt = new Date(
      NOW.getTime() -
        PRODUCT_CONFIRMATION_VALID_DAYS * MILLISECONDS_PER_DAY +
        1,
    )
    const [result] = applyProductConfirmations(
      [bread],
      [confirmationOf({ confirmedAt })],
      NOW,
    )
    expect(result?.allergenMetadata.status).toBe('KNOWN')
  })

  test('ignores two usable confirmations of the same food', () => {
    const [result] = applyProductConfirmations(
      [bread],
      [confirmationOf(), confirmationOf({ allergens: ['WHEAT'] })],
      NOW,
    )
    expect(result).toBe(bread)
  })

  test('uses the one usable confirmation when another has expired', () => {
    const expired = confirmationOf({
      confirmedAt: new Date('2020-01-01T00:00:00Z'),
    })
    const [result] = applyProductConfirmations(
      [bread],
      [expired, confirmationOf()],
      NOW,
    )
    expect(result?.allergenMetadata.status).toBe('KNOWN')
  })

  test('does not replace an unknown composition that is a data gap', () => {
    const dataGap: CheckedIngredient = {
      ...bread,
      allergenMetadata: {
        status: 'UNKNOWN',
        reason: 'DATA_GAP',
        possibleAllergens: [],
      },
    }
    const [result] = applyProductConfirmations(
      [dataGap],
      [confirmationOf()],
      NOW,
    )
    expect(result).toBe(dataGap)
  })

  test('does not replace an ingredient that has no food key', () => {
    const { foodKey: _foodKey, foodRevision: _foodRevision, ...unkeyed } = bread
    const [result] = applyProductConfirmations(
      [unkeyed],
      [confirmationOf()],
      NOW,
    )
    expect(result).toBe(unkeyed)
  })

  test.each([
    ['unreadable', { allergens: unreadableCodes }],
    ['dated in the future', { confirmedAt: new Date(NOW.getTime() + 1) }],
    ['without an ingredient text', { ingredientsText: '' }],
  ])(
    'a newer %s confirmation disables an older usable one',
    (_name, overrides) => {
      const older = confirmationOf({
        confirmedAt: new Date('2026-06-01T00:00:00Z'),
      })
      const newer = confirmationOf({
        confirmedAt: new Date('2026-12-10T00:00:00Z'),
        ...overrides,
      })
      const [result] = applyProductConfirmations([bread], [older, newer], NOW)
      expect(result).toBe(bread)
    },
  )

  test('does not change the input', () => {
    const ingredients = [bread]
    applyProductConfirmations(ingredients, [confirmationOf()], NOW)
    expect(ingredients[0]).toBe(bread)
    expect(bread.allergenMetadata.status).toBe('UNKNOWN')
    expect(bread.labelText).toBeUndefined()
  })
})

describe('the check after a confirmation', () => {
  test('an unconfirmed brand-dependent food still needs verification', () => {
    expect(verdictFor([], personWith({ allergies: ['MILK'] }))).toBe(
      'NEEDS_VERIFICATION',
    )
  })

  test('a confirmed product without the allergen of the person is open', () => {
    expect(
      verdictFor([confirmationOf()], personWith({ allergies: ['MILK'] })),
    ).toBe('NO_KNOWN_CONFLICT')
  })

  test('a declared allergen blocks the allergic person only', () => {
    const confirmations = [confirmationOf({ allergens: ['WHEAT'] })]
    expect(
      verdictFor(confirmations, personWith({ allergies: ['WHEAT'] })),
    ).toBe('BLOCKED')
    expect(verdictFor(confirmations, personWith({ allergies: ['MILK'] }))).toBe(
      'NO_KNOWN_CONFLICT',
    )
  })

  test('a "may contain" statement of the label blocks', () => {
    const confirmations = [confirmationOf({ mayContain: ['PEANUT'] })]
    expect(
      verdictFor(confirmations, personWith({ allergies: ['PEANUT'] })),
    ).toBe('BLOCKED')
  })

  test('a never-include item found in the label text blocks', () => {
    const confirmations = [
      confirmationOf({ ingredientsText: 'Flour, Gelatin, salt' }),
    ]
    expect(
      verdictFor(confirmations, personWith({ exclusions: ['gelatin'] })),
    ).toBe('BLOCKED')
    expect(
      verdictFor(confirmations, personWith({ exclusions: ['lard'] })),
    ).toBe('NO_KNOWN_CONFLICT')
  })

  test.each([
    ['a plural never-include item', 'peanuts', 'Flour, peanut oil'],
    ['an accented text', 'cafe', 'Flour, café powder'],
    ['an accented never-include item', 'café', 'Flour, cafe powder'],
    ['a soft hyphen in the text', 'gelatin', 'Flour, gela\u00adtin'],
    ['a zero width space in the text', 'gelatin', 'Flour, gel\u200batin'],
    ['another case', 'GELATIN', 'flour, Gelatin'],
  ])('finds a never-include item despite %s', (_name, exclusion, text) => {
    expect(
      verdictFor(
        [confirmationOf({ ingredientsText: text })],
        personWith({ exclusions: [exclusion] }),
      ),
    ).toBe('BLOCKED')
  })

  test('a very short plural stem is not searched', () => {
    expect(
      verdictFor(
        [confirmationOf({ ingredientsText: 'Flour, is, as' })],
        personWith({ exclusions: ['is'] }),
      ),
    ).toBe('BLOCKED')
    expect(
      verdictFor(
        [confirmationOf({ ingredientsText: 'Flour, salt' })],
        personWith({ exclusions: ['as'] }),
      ),
    ).toBe('NO_KNOWN_CONFLICT')
  })

  test('a confirmed add-on with an allergen blocks its owner next to an allergic participant', () => {
    const confirmedAddOn = applyProductConfirmations(
      [bread],
      [confirmationOf({ allergens: ['WHEAT'] })],
      NOW,
    )
    const results = checkSharedMeal(
      [rice],
      [
        {
          personId: 'owner',
          restrictions: personWith({}),
          addOns: confirmedAddOn,
        },
        {
          personId: 'other',
          restrictions: personWith({ allergies: ['WHEAT'] }),
          addOns: [],
        },
      ],
    )
    expect(
      results.map(({ personId, result }) => [personId, result.verdict]),
    ).toEqual([
      ['owner', 'BLOCKED'],
      ['other', 'NO_KNOWN_CONFLICT'],
    ])
  })

  test('a custom allergy found in the label text blocks', () => {
    const confirmations = [
      confirmationOf({ ingredientsText: 'Flour, kiwi powder' }),
    ]
    const kiwiAllergy: PersonRestrictions = {
      allergyStatus: 'HAS_ALLERGIES',
      allergies: [{ allergenCode: 'OTHER', label: 'Kiwi' }],
      exclusions: [],
    }
    expect(verdictFor(confirmations, kiwiAllergy)).toBe('BLOCKED')
    expect(verdictFor([confirmationOf()], kiwiAllergy)).toBe(
      'NO_KNOWN_CONFLICT',
    )
  })

  test('a label that declares an unclassified allergen needs verification for a custom allergy', () => {
    const confirmations = [confirmationOf({ allergens: ['OTHER'] })]
    const kiwiAllergy: PersonRestrictions = {
      allergyStatus: 'HAS_ALLERGIES',
      allergies: [{ allergenCode: 'OTHER', label: 'Kiwi' }],
      exclusions: [],
    }
    expect(verdictFor(confirmations, kiwiAllergy)).toBe('NEEDS_VERIFICATION')
  })

  test('a missing allergy answer is not fixed by a confirmation', () => {
    const confirmed = applyProductConfirmations(
      [bread],
      [confirmationOf()],
      NOW,
    )
    const { verdict } = checkIngredientsForPerson(confirmed, {
      allergyStatus: null,
      allergies: [],
      exclusions: [],
    })
    expect(verdict).toBe('NEEDS_VERIFICATION')
  })

  test('the badge shows the declared allergens of the label', () => {
    const confirmed = applyProductConfirmations(
      [bread],
      [confirmationOf({ allergens: ['SOY'], mayContain: ['MILK'] })],
      NOW,
    )
    const { badge } = checkIngredientsForPerson(
      confirmed,
      personWith({ allergies: ['EGG'] }),
    )
    expect(badge).toEqual({
      allergens: ['SOY'],
      mayContainAllergens: ['MILK'],
      possibleAllergens: [],
      unverifiedIngredientIds: [],
    })
  })

  test('a confirmation never lets an allergic person pass a declared allergen', () => {
    fastCheck.assert(
      fastCheck.property(
        fastCheck.array(allergenCodeArbitrary, { minLength: 1, maxLength: 4 }),
        fastCheck.array(allergenCodeArbitrary, { maxLength: 4 }),
        fastCheck.array(allergenCodeArbitrary, { maxLength: 4 }),
        (allergies, declared, mayContain) => {
          const verdict = verdictFor(
            [confirmationOf({ allergens: declared, mayContain })],
            personWith({ allergies }),
          )
          const isDeclared = allergies.some(
            (code) => declared.includes(code) || mayContain.includes(code),
          )
          expect(verdict).toBe(isDeclared ? 'BLOCKED' : 'NO_KNOWN_CONFLICT')
        },
      ),
    )
  })
})

describe('isAwaitingLabel', () => {
  test('is true only for an unknown status that depends on the brand', () => {
    expect(
      isAwaitingLabel({
        allergenMetadata: {
          status: 'UNKNOWN',
          reason: 'BRAND_DEPENDENT',
          possibleAllergens: [],
        },
      }),
    ).toBe(true)
    expect(
      isAwaitingLabel({
        allergenMetadata: {
          status: 'UNKNOWN',
          reason: 'DATA_GAP',
          possibleAllergens: [],
        },
      }),
    ).toBe(false)
    expect(
      isAwaitingLabel({
        allergenMetadata: {
          status: 'KNOWN',
          evidence: 'LABEL',
          allergens: [],
          mayContain: [],
          otherAllergenLabels: [],
        },
      }),
    ).toBe(false)
  })
})

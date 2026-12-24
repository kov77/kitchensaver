import type { ProductConfirmation } from '@/api/types'

import { BREAD, SOY_SAUCE } from './fixtures'

import type { ConfirmProductValues } from './schemas'
import {
  buildConfirmProductBody,
  findNextExpiry,
  getValidity,
  searchConfirmableFoods,
  toFormValues,
  toggleDeclaration,
} from './utils'

const VALUES: ConfirmProductValues = {
  productName: 'Brand loaf',
  ingredientsText: 'wheat flour, water, salt',
  contains: ['WHEAT'],
  mayContain: ['SESAME'],
  isLabelRead: true,
}

const CONFIRMATION: ProductConfirmation = {
  images: [],
  foodKey: 'food:bread',
  foodRevision: 2,
  productName: 'Brand loaf',
  allergens: ['WHEAT'],
  mayContain: ['SESAME'],
  ingredientsText: 'wheat flour, water',
  confirmedAt: '2026-12-01T10:00:00.000Z',
  expiresAt: '2027-12-01T10:00:00.000Z',
}

describe('buildConfirmProductBody', () => {
  it('answers every allergen exactly once', () => {
    const { declarations } = buildConfirmProductBody('food:bread', VALUES)

    expect(declarations).toHaveLength(13)
    expect(new Set(declarations.map(({ allergen }) => allergen)).size).toBe(13)
  })

  it('marks what is selected and nothing else', () => {
    const { declarations } = buildConfirmProductBody('food:bread', VALUES)

    expect(declarations.filter(({ status }) => status !== 'ABSENT')).toEqual([
      { allergen: 'WHEAT', status: 'CONTAINS' },
      { allergen: 'SESAME', status: 'MAY_CONTAIN' },
    ])
  })

  it('sends an empty product name as null so a cleared name is removed', () => {
    expect(
      buildConfirmProductBody('food:bread', { ...VALUES, productName: '' })
        .productName,
    ).toBeNull()
  })

  it('keeps the text and the food as typed', () => {
    expect(buildConfirmProductBody('food:bread', VALUES)).toMatchObject({
      foodKey: 'food:bread',
      productName: 'Brand loaf',
      ingredientsText: 'wheat flour, water, salt',
    })
  })
})

describe('searchConfirmableFoods', () => {
  const NONE_CONFIRMED = new Set<string>()

  it('finds nothing to show before a search is typed', () => {
    expect(searchConfirmableFoods([BREAD], '   ', NONE_CONFIRMED)).toBeNull()
  })

  it('matches part of the name without regard to case or spaces around', () => {
    expect(
      searchConfirmableFoods([BREAD, SOY_SAUCE], '  SAU ', NONE_CONFIRMED),
    ).toEqual([SOY_SAUCE])
  })

  it('leaves out a food that already has a label', () => {
    expect(
      searchConfirmableFoods([BREAD, SOY_SAUCE], 'a', new Set([BREAD.foodKey])),
    ).toEqual([SOY_SAUCE])
  })
})

describe('toFormValues', () => {
  it('starts empty for a food that is not confirmed', () => {
    expect(toFormValues(undefined)).toEqual({
      productName: '',
      ingredientsText: '',
      contains: [],
      mayContain: [],
      isLabelRead: false,
    })
  })

  it('fills the fields from a confirmation but asks to read the label again', () => {
    expect(toFormValues(CONFIRMATION)).toEqual({
      productName: 'Brand loaf',
      ingredientsText: 'wheat flour, water',
      contains: ['WHEAT'],
      mayContain: ['SESAME'],
      isLabelRead: false,
    })
  })
})

describe('toggleDeclaration', () => {
  const NONE = { contains: [], mayContain: [] }

  it('adds and removes an allergen in its own group', () => {
    const added = toggleDeclaration(NONE, 'MILK', 'contains')

    expect(added).toEqual({ contains: ['MILK'], mayContain: [] })
    expect(toggleDeclaration(added, 'MILK', 'contains')).toEqual(NONE)
  })

  it('moves an allergen out of the other group', () => {
    expect(
      toggleDeclaration(
        { contains: ['MILK'], mayContain: [] },
        'MILK',
        'mayContain',
      ),
    ).toEqual({ contains: [], mayContain: ['MILK'] })
    expect(
      toggleDeclaration(
        { contains: [], mayContain: ['MILK', 'EGG'] },
        'MILK',
        'contains',
      ),
    ).toEqual({ contains: ['MILK'], mayContain: ['EGG'] })
  })
})

describe('getValidity', () => {
  const now = new Date('2027-12-01T10:00:00.000Z')
  const before = new Date(now.getTime() - 1)
  const food = { ...BREAD, foodRevision: CONFIRMATION.foodRevision }
  const loaded = { status: 'success', foods: [food] } as const
  const newer = {
    status: 'success',
    foods: [{ ...food, foodRevision: CONFIRMATION.foodRevision + 1 }],
  } as const

  it('counts the moment of expiry as expired', () => {
    expect(getValidity(CONFIRMATION, loaded, now)).toBe('EXPIRED')
  })

  it('calls a matching confirmation current until then', () => {
    expect(getValidity(CONFIRMATION, loaded, before)).toBe('CURRENT')
  })

  it('calls a confirmation of an older revision of the food stale', () => {
    expect(getValidity(CONFIRMATION, newer, new Date(0))).toBe('STALE')
  })

  it('calls it stale even when it has also expired', () => {
    expect(getValidity(CONFIRMATION, newer, now)).toBe('STALE')
  })

  it('is still checking while the foods load', () => {
    expect(
      getValidity(
        CONFIRMATION,
        { status: 'pending', foods: undefined },
        before,
      ),
    ).toBe('CHECKING')
  })

  it('is unknown when the foods failed to load', () => {
    expect(
      getValidity(CONFIRMATION, { status: 'error', foods: undefined }, before),
    ).toBe('UNKNOWN')
  })

  it('does not trust foods kept from before a failed reload', () => {
    expect(
      getValidity(CONFIRMATION, { status: 'error', foods: [food] }, before),
    ).toBe('UNKNOWN')
  })

  it('is unknown when the food is no longer in the catalog', () => {
    expect(
      getValidity(CONFIRMATION, { status: 'success', foods: [] }, before),
    ).toBe('UNKNOWN')
  })

  it('reports an expiry even before the foods are loaded', () => {
    expect(
      getValidity(CONFIRMATION, { status: 'pending', foods: undefined }, now),
    ).toBe('EXPIRED')
  })
})

describe('findNextExpiry', () => {
  const later = { ...CONFIRMATION, expiresAt: '2028-01-01T10:00:00.000Z' }

  it('picks the soonest expiry that is still ahead', () => {
    expect(
      findNextExpiry([later, CONFIRMATION], new Date('2027-01-01T00:00:00Z')),
    ).toBe(new Date(CONFIRMATION.expiresAt).getTime())
  })

  it('skips the ones that have already expired', () => {
    expect(
      findNextExpiry([later, CONFIRMATION], new Date(CONFIRMATION.expiresAt)),
    ).toBe(new Date(later.expiresAt).getTime())
  })

  it('has nothing to wait for when all have expired', () => {
    expect(findNextExpiry([CONFIRMATION], new Date('2030-01-01'))).toBe(
      undefined,
    )
  })
})

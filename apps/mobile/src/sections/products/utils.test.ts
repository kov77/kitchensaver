import type { ProductConfirmation } from '@/api/types'

import { BREAD } from './fixtures'

import type { ConfirmProductValues } from './schemas'
import {
  buildConfirmProductBody,
  getValidity,
  toFormValues,
  toggleDeclaration,
} from './utils'

const VALUES: ConfirmProductValues = {
  productName: 'Brand loaf',
  barcode: '',
  ingredientsText: 'wheat flour, water, salt',
  contains: ['WHEAT'],
  mayContain: ['SESAME'],
  isLabelRead: true,
}

const CONFIRMATION: ProductConfirmation = {
  foodKey: 'food:bread',
  foodRevision: 2,
  productName: 'Brand loaf',
  barcode: '12345678',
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

  it('sends an empty barcode as null', () => {
    expect(buildConfirmProductBody('food:bread', VALUES).barcode).toBeNull()
    expect(
      buildConfirmProductBody('food:bread', { ...VALUES, barcode: '12345678' })
        .barcode,
    ).toBe('12345678')
  })

  it('keeps the text and the food as typed', () => {
    expect(buildConfirmProductBody('food:bread', VALUES)).toMatchObject({
      foodKey: 'food:bread',
      productName: 'Brand loaf',
      ingredientsText: 'wheat flour, water, salt',
    })
  })
})

describe('toFormValues', () => {
  it('starts empty for a food that is not confirmed', () => {
    expect(toFormValues(undefined)).toEqual({
      productName: '',
      barcode: '',
      ingredientsText: '',
      contains: [],
      mayContain: [],
      isLabelRead: false,
    })
  })

  it('fills the fields from a confirmation but asks to read the label again', () => {
    expect(toFormValues(CONFIRMATION)).toEqual({
      productName: 'Brand loaf',
      barcode: '12345678',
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
  const food = { ...BREAD, foodRevision: CONFIRMATION.foodRevision }

  it('counts the moment of expiry as expired', () => {
    expect(getValidity(CONFIRMATION, food, now)).toBe('EXPIRED')
  })

  it('keeps a confirmation valid until then', () => {
    expect(getValidity(CONFIRMATION, food, new Date(now.getTime() - 1))).toBe(
      'VALID',
    )
  })

  it('calls a confirmation of an older revision of the food stale', () => {
    const newer = { ...food, foodRevision: CONFIRMATION.foodRevision + 1 }

    expect(getValidity(CONFIRMATION, newer, new Date(0))).toBe('STALE')
  })

  it('calls it stale even when it has also expired', () => {
    const newer = { ...food, foodRevision: CONFIRMATION.foodRevision + 1 }

    expect(getValidity(CONFIRMATION, newer, now)).toBe('STALE')
  })

  it('goes by the date alone while the food is not known', () => {
    expect(getValidity(CONFIRMATION, undefined, new Date(0))).toBe('VALID')
  })
})

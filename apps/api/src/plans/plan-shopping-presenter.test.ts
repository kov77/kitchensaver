import { describe, expect, it } from 'vitest'

import { Prisma } from '../generated/prisma/client.js'
import {
  foodImageKey,
  newestFoodFacts,
  toDepartment,
  toItemMark,
} from './plan-shopping-presenter.js'

function image(name: string) {
  return {
    url: `https://images.example.test/${name}.webp`,
    width: 288,
    height: 288,
  }
}

describe('newestFoodFacts', () => {
  it('keeps the pictures and the section of the newest revision of each food and form', () => {
    const facts = newestFoodFacts([
      {
        foodKey: 'food:rice',
        foodRevision: 2,
        form: 'RAW',
        foodGroup: 'grain',
        images: [image('rice-2')],
      },
      {
        foodKey: 'food:rice',
        foodRevision: 1,
        form: 'RAW',
        foodGroup: 'other',
        images: [image('rice-1')],
      },
      {
        foodKey: 'food:rice',
        foodRevision: 1,
        form: 'COOKED',
        foodGroup: 'grain',
        images: [image('cooked')],
      },
    ])

    expect(facts.get(foodImageKey('food:rice', 'RAW'))).toEqual({
      images: [image('rice-2')],
      department: 'GRAINS_PASTA_LEGUMES',
    })
    expect(facts.get(foodImageKey('food:rice', 'COOKED'))).toEqual({
      images: [image('cooked')],
      department: 'GRAINS_PASTA_LEGUMES',
    })
  })

  it('shows no picture when the newest revision has none', () => {
    const facts = newestFoodFacts([
      {
        foodKey: 'food:rice',
        foodRevision: 1,
        form: 'RAW',
        foodGroup: 'grain',
        images: [image('rice-1')],
      },
      {
        foodKey: 'food:rice',
        foodRevision: 3,
        form: 'RAW',
        foodGroup: 'grain',
        images: [],
      },
    ])

    expect(facts.get(foodImageKey('food:rice', 'RAW'))?.images).toEqual([])
  })
})

describe('toDepartment', () => {
  it.each([
    ['veg', 'PRODUCE'],
    ['vegetable', 'PRODUCE'],
    ['herb', 'PRODUCE'],
    ['soy', 'PRODUCE'],
    ['processed', 'MEAT_FISH'],
    ['shellfish', 'MEAT_FISH'],
    ['egg', 'DAIRY_EGGS'],
    ['bread', 'BAKERY'],
    ['legume', 'GRAINS_PASTA_LEGUMES'],
    ['nut_seed', 'PANTRY'],
    ['other', 'OTHER'],
  ])('puts the food group %s into %s', (foodGroup, department) => {
    expect(toDepartment(foodGroup)).toBe(department)
  })

  it.each(['', 'Veg', 'frozen', 'toString'])(
    'files the unknown food group "%s" under OTHER',
    (foodGroup) => {
      expect(toDepartment(foodGroup)).toBe('OTHER')
    },
  )
})

describe('toItemMark', () => {
  const MARKED_AT = new Date('2026-12-22T10:00:00.000Z')

  function mark(
    state: 'COLLECTED' | 'ALREADY_HAVE' | 'EXCLUDED',
    requiredG: number,
    optionalG = 0,
  ) {
    return {
      planId: 'plan-1',
      accountId: 'account-1',
      foodKey: 'food:rice',
      form: 'RAW' as const,
      state,
      requiredG: new Prisma.Decimal(requiredG),
      optionalG: new Prisma.Decimal(optionalG),
      revision: 2,
      markedAt: MARKED_AT,
    }
  }

  function amount(requiredG: number, optionalG = 0, unmeasured = false) {
    return { requiredG, optionalG, unmeasured }
  }

  it('is null when the food has no mark', () => {
    expect(toItemMark(amount(200), undefined)).toBeNull()
  })

  it('asks for the rest when the plan now needs more than was bought', () => {
    expect(toItemMark(amount(350), mark('COLLECTED', 200))).toEqual({
      state: 'COLLECTED',
      requiredG: 200,
      optionalG: 0,
      markedAt: MARKED_AT.toISOString(),
      revision: 2,
      moreRequiredG: 150,
      moreOptionalG: 0,
    })
  })

  it.each([
    ['the same amount', 200],
    ['a smaller amount', 150],
  ])('keeps the mark settled for %s', (_name, neededG) => {
    expect(toItemMark(amount(neededG), mark('COLLECTED', 200))).toMatchObject({
      moreRequiredG: 0,
      moreOptionalG: 0,
    })
  })

  it('checks food at home and optional grams the same way', () => {
    expect(
      toItemMark(amount(100, 30), mark('ALREADY_HAVE', 100, 10)),
    ).toMatchObject({ moreRequiredG: 0, moreOptionalG: 20 })
  })

  it('subtracts to a tenth of a gram without float noise', () => {
    expect(toItemMark(amount(0.3), mark('COLLECTED', 0.1))).toMatchObject({
      moreRequiredG: 0.2,
    })
  })

  it('never asks for more of a food the person does not buy', () => {
    expect(toItemMark(amount(500), mark('EXCLUDED', 100))).toMatchObject({
      moreRequiredG: 0,
      moreOptionalG: 0,
    })
  })

  it('cannot compare an unmeasured item, so the mark stays settled', () => {
    expect(
      toItemMark(amount(500, 0, true), mark('COLLECTED', 100)),
    ).toMatchObject({ moreRequiredG: 0 })
  })
})

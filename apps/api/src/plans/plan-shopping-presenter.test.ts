import { describe, expect, it } from 'vitest'

import {
  foodImageKey,
  newestFoodFacts,
  toDepartment,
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

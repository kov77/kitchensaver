import { describe, expect, it } from 'vitest'

import { foodImageKey, newestFoodImages } from './plan-shopping-presenter.js'

function image(name: string) {
  return {
    url: `https://images.example.test/${name}.webp`,
    width: 288,
    height: 288,
  }
}

describe('newestFoodImages', () => {
  it('keeps the pictures of the newest revision of each food and form', () => {
    const images = newestFoodImages([
      {
        foodKey: 'food:rice',
        foodRevision: 2,
        form: 'RAW',
        images: [image('rice-2')],
      },
      {
        foodKey: 'food:rice',
        foodRevision: 1,
        form: 'RAW',
        images: [image('rice-1')],
      },
      {
        foodKey: 'food:rice',
        foodRevision: 1,
        form: 'COOKED',
        images: [image('cooked')],
      },
    ])

    expect(images.get(foodImageKey('food:rice', 'RAW'))).toEqual([
      image('rice-2'),
    ])
    expect(images.get(foodImageKey('food:rice', 'COOKED'))).toEqual([
      image('cooked'),
    ])
  })

  it('shows no picture when the newest revision has none', () => {
    const images = newestFoodImages([
      {
        foodKey: 'food:rice',
        foodRevision: 1,
        form: 'RAW',
        images: [image('rice-1')],
      },
      { foodKey: 'food:rice', foodRevision: 3, form: 'RAW', images: [] },
    ])

    expect(images.get(foodImageKey('food:rice', 'RAW'))).toEqual([])
  })
})

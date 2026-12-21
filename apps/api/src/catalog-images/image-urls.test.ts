import { describe, expect, it } from 'vitest'

import { toCatalogImages } from './image-urls.js'

const STORED = [
  {
    objectKey: 'catalog/v1/recipes/soup/2/abc-288.webp',
    width: 288,
    height: 288,
  },
]

describe('toCatalogImages', () => {
  it('builds the public URL of each stored image', () => {
    expect(toCatalogImages(STORED, 'https://images.example.test')).toEqual([
      {
        url: 'https://images.example.test/catalog/v1/recipes/soup/2/abc-288.webp',
        width: 288,
        height: 288,
      },
    ])
  })

  it('offers no image while no public address is configured', () => {
    expect(toCatalogImages(STORED, undefined)).toEqual([])
  })
})

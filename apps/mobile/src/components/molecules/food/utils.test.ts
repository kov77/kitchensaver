import { findFoodThumbnail } from './utils'

describe('findFoodThumbnail', () => {
  it('finds the picture of a known food with or without its revision', () => {
    const source = findFoodThumbnail('food:asparagus', 'RAW', 1)

    expect(source).toBeDefined()
    expect(findFoodThumbnail('food:asparagus', 'RAW')).toBe(source)
  })

  it('keeps raw and cooked foods apart', () => {
    const raw = findFoodThumbnail('food:rice-white-raw', 'RAW')
    const cooked = findFoodThumbnail('food:rice-white-cooked', 'COOKED')

    expect(raw).toBeDefined()
    expect(cooked).toBeDefined()
    expect(raw).not.toBe(cooked)
    expect(findFoodThumbnail('food:rice-white-raw', 'COOKED')).toBeUndefined()
    expect(findFoodThumbnail('food:rice-white-cooked', 'RAW')).toBeUndefined()
  })

  it('tells fresh and smoked salmon apart', () => {
    expect(findFoodThumbnail('food:salmon', 'RAW')).not.toBe(
      findFoodThumbnail('food:salmon-smoked', 'READY'),
    )
  })

  it('shows no picture for another revision, another form or an unknown food', () => {
    expect(findFoodThumbnail('food:rice-white-raw', 'RAW', 2)).toBeUndefined()
    expect(findFoodThumbnail('food:peas', 'RAW')).toBeUndefined()
    expect(findFoodThumbnail('food:not-in-catalog', 'RAW')).toBeUndefined()
  })
})

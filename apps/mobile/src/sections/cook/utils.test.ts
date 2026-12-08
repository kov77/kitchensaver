import { toNutritionLine } from './utils'

describe('toNutritionLine', () => {
  it('names the four values of a complete serving', () => {
    expect(
      toNutritionLine({ kcal: 500, proteinG: 30, fatG: 15, carbsG: 50 }),
    ).toEqual({ kcal: 500, protein: 30, fat: 15, carbs: 50 })
  })

  it('has no line when the recipe has no nutrition', () => {
    expect(toNutritionLine(null)).toBeNull()
  })

  it.each(['kcal', 'proteinG', 'fatG', 'carbsG'] as const)(
    'has no line when %s is missing',
    (field) => {
      expect(
        toNutritionLine({
          kcal: 500,
          proteinG: 30,
          fatG: 15,
          carbsG: 50,
          [field]: null,
        }),
      ).toBeNull()
    },
  )
})

import type { ConfirmableFood, ProductConfirmation } from '@/api/types'

export const BREAD: ConfirmableFood = {
  images: [],
  foodKey: 'food:bread',
  foodRevision: 2,
  name: 'Bread',
  recipeCount: 7,
  onlyUnverifiedCount: 3,
}

export const SOY_SAUCE: ConfirmableFood = {
  images: [],
  foodKey: 'food:soy-sauce',
  foodRevision: 1,
  name: 'Soy sauce',
  recipeCount: 15,
  onlyUnverifiedCount: 0,
}

export const BREAD_CONFIRMATION: ProductConfirmation = {
  images: [],
  foodKey: 'food:bread',
  foodRevision: 2,
  productName: 'Brand loaf',
  barcode: null,
  allergens: ['WHEAT'],
  mayContain: ['SESAME'],
  ingredientsText: 'wheat flour, water, salt',
  confirmedAt: '2026-12-01T12:00:00.000Z',
  expiresAt: '2099-12-01T12:00:00.000Z',
}

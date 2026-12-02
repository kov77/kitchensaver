import {
  ALLERGEN_CODES,
  ALLERGEN_EVIDENCES,
  ALLERGY_STATUSES,
  FOOD_STATES,
  MEAL_TYPES,
  UNKNOWN_ALLERGEN_REASONS,
} from '@kitchensaver/nutrition'
import { describe, expect, it } from 'vitest'

import {
  AllergenCode,
  AllergenEvidence,
  AllergyStatus,
  FoodForm,
  MealType,
  UnknownAllergenReason,
} from '../generated/prisma/client.js'

describe('codes shared with the nutrition package', () => {
  it('has the same allergen codes as the database enum', () => {
    expect(Object.values(AllergenCode).sort()).toEqual(
      [...ALLERGEN_CODES].sort(),
    )
  })

  it('has the same allergy statuses as the database enum', () => {
    expect(Object.values(AllergyStatus).sort()).toEqual(
      [...ALLERGY_STATUSES].sort(),
    )
  })

  it('has the same food forms as the database enum', () => {
    expect(Object.values(FoodForm).sort()).toEqual([...FOOD_STATES].sort())
  })

  it('has the same allergen evidence values as the database enum', () => {
    expect(Object.values(AllergenEvidence).sort()).toEqual(
      [...ALLERGEN_EVIDENCES].sort(),
    )
  })

  it('has the same reasons for unknown allergens as the database enum', () => {
    expect(Object.values(UnknownAllergenReason).sort()).toEqual(
      [...UNKNOWN_ALLERGEN_REASONS].sort(),
    )
  })

  it('has the same meal types as the database enum', () => {
    expect(Object.values(MealType).sort()).toEqual([...MEAL_TYPES].sort())
  })
})

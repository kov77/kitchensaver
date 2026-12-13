import * as fastCheck from 'fast-check'

import type {
  CandidateParticipant,
  CandidateRecipe,
  CandidateRequest,
  PersonRestrictions,
} from '../types.js'
import {
  allergiesArbitrary,
  anyIngredientArbitrary,
} from './allergen-arbitraries.js'

export const nameArbitrary = fastCheck.constantFrom(
  'rice',
  'chicken',
  'peanut butter',
  'soy sauce',
  'cilantro',
  'kiwi',
  'olive oil',
)

export const recipeArbitrary = fastCheck
  .record({
    id: fastCheck.uuid(),
    varietyKey: fastCheck.constantFrom('a', 'b', 'c', 'd', 'e'),
    totalMinutes: fastCheck.integer({ min: 5, max: 120 }),
    servingsMax: fastCheck.integer({ min: 4, max: 12 }),
    kcalPerServing: fastCheck.double({
      min: 100,
      max: 1500,
      noNaN: true,
      noDefaultInfinity: true,
    }),
    ingredients: fastCheck.array(anyIngredientArbitrary, {
      minLength: 1,
      maxLength: 4,
    }),
  })
  .map((parts): CandidateRecipe => ({
    ...parts,
    familyKey: parts.varietyKey,
    foodKeys: parts.ingredients.map(({ id }) => id),
    version: 1,
    mealType: 'DINNER',
    servings: 2,
    servingsMin: 1,
  }))

export const restrictionsArbitrary = fastCheck
  .record({
    allergies: allergiesArbitrary(0),
    exclusions: fastCheck.array(nameArbitrary, { maxLength: 2 }),
    status: fastCheck.constantFrom(null, 'UNKNOWN', 'NONE', 'HAS_ALLERGIES'),
  })
  .map(({ allergies, exclusions, status }): PersonRestrictions => ({
    allergyStatus: status,
    allergies: status === 'HAS_ALLERGIES' ? allergies : [],
    exclusions,
  }))

export const consistentRestrictionsArbitrary = fastCheck
  .record({
    allergies: allergiesArbitrary(1),
    exclusions: fastCheck.array(nameArbitrary, { maxLength: 2 }),
    hasAllergies: fastCheck.boolean(),
  })
  .map(({ allergies, exclusions, hasAllergies }): PersonRestrictions => ({
    allergyStatus: hasAllergies ? 'HAS_ALLERGIES' : 'NONE',
    allergies: hasAllergies ? allergies : [],
    exclusions,
  }))

export function participantArbitraryWith(
  restrictions: fastCheck.Arbitrary<PersonRestrictions>,
) {
  return fastCheck
    .record({
      personId: fastCheck.uuid(),
      dailyKcal: fastCheck.double({
        min: 800,
        max: 4000,
        noNaN: true,
        noDefaultInfinity: true,
      }),
      restrictions,
      preferences: fastCheck.uniqueArray(
        fastCheck.record({
          name: nameArbitrary,
          rating: fastCheck.integer({ min: 1, max: 5 }),
        }),
        { maxLength: 3, selector: ({ name }) => name },
      ),
    })
    .map((parts): CandidateParticipant => parts)
}

export function requestArbitraryFor(
  minParticipants: number,
  restrictions: fastCheck.Arbitrary<PersonRestrictions> = restrictionsArbitrary,
) {
  return fastCheck
    .record({
      participants: fastCheck.uniqueArray(
        participantArbitraryWith(restrictions),
        {
          minLength: minParticipants,
          maxLength: 3,
          selector: ({ personId }) => personId,
        },
      ),
      recipes: fastCheck.uniqueArray(recipeArbitrary, {
        maxLength: 12,
        selector: ({ id }) => id,
      }),
      extraPortions: fastCheck.integer({
        min: minParticipants === 0 ? 1 : 0,
        max: 4,
      }),
    })
    .map((parts): CandidateRequest => ({ ...parts, mealType: 'DINNER' }))
}

export const requestArbitrary = requestArbitraryFor(1)
export const consistentRequestArbitrary = requestArbitraryFor(
  1,
  consistentRestrictionsArbitrary,
)

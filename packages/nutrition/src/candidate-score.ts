import { CANDIDATE_RATING_POINTS, CANDIDATE_SCORING } from './constants.js'
import { NutritionInputError } from './errors.js'
import { normalizeName } from './normalize-name.js'
import type { CandidateParticipant, CandidateRecipe } from './types.js'

function pointsForRating(rating: number) {
  const points = CANDIDATE_RATING_POINTS.get(rating)
  if (points === undefined) {
    throw new NutritionInputError('CANDIDATE_REQUEST_INVALID')
  }
  return points
}

export function preferencePoints(
  { ingredients }: Pick<CandidateRecipe, 'ingredients'>,
  { preferences }: Pick<CandidateParticipant, 'preferences'>,
) {
  const ingredientNames = new Set(
    ingredients.flatMap(({ names }) => names.map(normalizeName)),
  )
  const ratedNames = new Map(
    preferences.map(({ name, rating }) => [normalizeName(name), rating]),
  )
  return [...ratedNames].reduce(
    (total, [name, rating]) =>
      ingredientNames.has(name) ? total + pointsForRating(rating) : total,
    0,
  )
}

export function meanOf(values: readonly number[]) {
  if (values.length === 0) return 0
  return values.reduce((total, value) => total + value, 0) / values.length
}

export function rankKey(value: number) {
  return Math.round(value * CANDIDATE_SCORING.rankPrecision)
}

export function scoreCandidate({
  preferenceMean,
  deviationMean,
  totalMinutes,
  isNotForMe,
}: {
  preferenceMean: number
  deviationMean: number
  totalMinutes: number
  isNotForMe: boolean
}) {
  const { deviationPointsPerRatio, minutesPerPoint, notForMePenalty } =
    CANDIDATE_SCORING
  return (
    preferenceMean -
    deviationMean * deviationPointsPerRatio -
    totalMinutes / minutesPerPoint -
    (isNotForMe ? notForMePenalty : 0)
  )
}

import { ROUNDING_TOLERANCE } from './constants.js'
import { NutritionInputError } from './errors.js'

const UNITS_PER_ONE = Math.round(1 / ROUNDING_TOLERANCE)

const HALF_ONE_IN_UNITS = UNITS_PER_ONE / 2

export function roundTo(value: number, decimals: number) {
  const factor = 10 ** decimals
  const settledUnits = Math.round(Math.abs(value) * factor * UNITS_PER_ONE)
  const rounded =
    Math.floor((settledUnits + HALF_ONE_IN_UNITS) / UNITS_PER_ONE) / factor
  if (!Number.isFinite(rounded)) {
    throw new NutritionInputError('ROUNDING_INPUT_INVALID')
  }
  return value < 0 && rounded !== 0 ? -rounded : rounded
}

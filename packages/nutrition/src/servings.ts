export function sumServings(factors: readonly number[], extraPortions: number) {
  return factors.reduce((total, factor) => total + factor, 0) + extraPortions
}

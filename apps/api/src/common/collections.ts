export function hasUniqueValues(values: readonly string[]) {
  return new Set(values).size === values.length
}

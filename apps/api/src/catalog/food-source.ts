import type { FoodRecord } from './food-record.schema.js'

export function sourceColumnsOf({ source }: FoodRecord) {
  if (source.kind === 'USDA_FDC') {
    return {
      sourceKind: 'USDA_FDC' as const,
      sourceExternalId: String(source.fdcId),
      sourceDataType: source.dataType,
      sourceRelease: source.release,
    }
  }
  return {
    sourceKind: 'DERIVED' as const,
    sourceExternalId: null,
    sourceDataType: source.method,
    sourceRelease: null,
  }
}

export function sourceReferenceOf({ source }: FoodRecord) {
  if (source.kind === 'USDA_FDC') {
    return { name: 'USDA FoodData Central', version: String(source.fdcId) }
  }
  if (source.method === 'FOOD_TABLE') {
    return { name: source.dataset, version: source.retrievedAt }
  }
  return {
    name: `${source.dataset}, median of ${source.products.length} product labels`,
    version: source.retrievedAt,
  }
}

export function sourceDetailsOf({ source }: FoodRecord) {
  if (source.kind === 'USDA_FDC') return source.description
  if (source.method === 'FOOD_TABLE') {
    return `${source.description} References: ${source.references.join(' ')}`
  }
  const products = source.products
    .map(
      ({ reference, brand, countries }) =>
        `${reference} (${brand ?? 'no brand'}; ${countries.join(', ')})`,
    )
    .join('; ')
  return `${source.description} Products: ${products}`
}

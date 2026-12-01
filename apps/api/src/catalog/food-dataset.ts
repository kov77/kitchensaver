import { readFileSync } from 'node:fs'

import { foodRecordsSchema, type FoodRecord } from './food-record.schema.js'

export function loadFoodRecords(path: URL | string): FoodRecord[] {
  return foodRecordsSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
}

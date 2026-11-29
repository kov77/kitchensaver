import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  recipeRecordSchema,
  type RecipeRecord,
} from './recipe-record.schema.js'

export function loadRecipeRecords(directory: string): RecipeRecord[] {
  return readdirSync(directory)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) =>
      recipeRecordSchema.parse(
        JSON.parse(readFileSync(join(directory, name), 'utf8')),
      ),
    )
}

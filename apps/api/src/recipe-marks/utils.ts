import { MARKABLE_RECIPE_WHERE } from './constants.js'

export function pageWhere(accountId: string, cursor: string | undefined) {
  return {
    accountId,
    recipe: MARKABLE_RECIPE_WHERE,
    ...(cursor === undefined ? {} : { id: { lt: cursor } }),
  }
}

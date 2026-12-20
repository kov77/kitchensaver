import { FOOD_THUMBNAILS } from './constants'

export function findFoodThumbnail(
  foodKey: string,
  form: string,
  revision?: number,
) {
  const thumbnail = FOOD_THUMBNAILS[`${foodKey}|${form}`]
  if (!thumbnail) return undefined
  if (revision !== undefined && revision !== thumbnail.revision) {
    return undefined
  }
  return thumbnail.source
}

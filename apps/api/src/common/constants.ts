import * as zod from 'zod'

import { decodeCursor } from './pagination.js'

export const DEFAULT_PAGE_SIZE = 20

export const MAX_PAGE_SIZE = 100

const cursorSchema = zod
  .string()
  .max(64)
  .transform(decodeCursor)
  .pipe(zod.uuid())

export const pageQueryShape = {
  limit: zod.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
  cursor: cursorSchema.optional(),
}

export const IDEMPOTENCY_WINDOW_MS = 24 * 60 * 60 * 1000

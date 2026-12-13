import { createHash } from 'node:crypto'

import { ApiException } from './api-exception.js'
import { IDEMPOTENCY_WINDOW_MS } from './constants.js'

export function hashRequest(request: unknown) {
  return createHash('sha256').update(JSON.stringify(request)).digest('hex')
}

export function idempotencyWindowStart(now: Date) {
  return new Date(now.getTime() - IDEMPOTENCY_WINDOW_MS)
}

export function idempotencyKeyReused() {
  return new ApiException(
    409,
    'IDEMPOTENCY_KEY_REUSED',
    'This Idempotency-Key was already used with a different request',
  )
}

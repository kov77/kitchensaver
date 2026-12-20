import { randomUUID } from 'node:crypto'
import { performance } from 'node:perf_hooks'

import type { NextFunction, Request, Response } from 'express'

export const REQUEST_ID_HEADER = 'X-Request-Id'

export const CLIENT_REQUEST_ID_HEADER = 'X-Client-Request-Id'

const REQUEST_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/

const UNMATCHED_ROUTE = 'unmatched'

const NO_CLIENT_ID = '-'

function readRequestId(value: unknown) {
  return typeof value === 'string' && REQUEST_ID_PATTERN.test(value)
    ? value
    : undefined
}

export function getRequestId({ locals }: Response) {
  return readRequestId(locals.requestId)
}

function describeRoute({ baseUrl, route }: Request) {
  const path: unknown = route?.path
  return typeof path === 'string' ? `${baseUrl}${path}` : UNMATCHED_ROUTE
}

export function createRequestTiming(log: (line: string) => void) {
  return (request: Request, response: Response, next: NextFunction) => {
    const startedAt = performance.now()
    const requestId = randomUUID()
    const clientRequestId =
      readRequestId(request.get(CLIENT_REQUEST_ID_HEADER)) ?? NO_CLIENT_ID
    response.locals.requestId = requestId
    response.setHeader(REQUEST_ID_HEADER, requestId)
    response.on('finish', () => {
      const durationMs = Math.round(performance.now() - startedAt)
      log(
        `${request.method} ${describeRoute(request)} ${response.statusCode} ${durationMs}ms request=${requestId} client=${clientRequestId}`,
      )
    })
    next()
  }
}

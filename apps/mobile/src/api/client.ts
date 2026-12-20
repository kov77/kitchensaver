import createClient, { type Middleware } from 'openapi-fetch'

import { CLIENT_REQUEST_ID_HEADER } from './constants'
import type { paths } from './generated/schema'
import type { RequestTiming } from './types'

type ApiClientOptions = {
  baseUrl: string
  getAccessToken: () => Promise<string | null>
  createRequestId?: () => string
  reportTiming?: (timing: RequestTiming) => void
  now?: () => number
}

type PendingRequest = {
  startedAt: number
  tokenMs: number
  clientRequestId: string
}

export function createApiClient({
  baseUrl,
  getAccessToken,
  createRequestId,
  reportTiming,
  now = () => performance.now(),
}: ApiClientOptions) {
  const client = createClient<paths>({ baseUrl })
  const pending = new Map<string, PendingRequest>()

  const finish = (
    id: string,
    { method, schemaPath }: { method: string; schemaPath: string },
    status: number | null,
  ) => {
    const started = pending.get(id)
    pending.delete(id)
    if (!started || !reportTiming) return
    const { startedAt, tokenMs, clientRequestId } = started
    reportTiming({
      method,
      schemaPath,
      status,
      totalMs: now() - startedAt,
      tokenMs,
      clientRequestId,
    })
  }

  const requestMiddleware: Middleware = {
    async onRequest({ request, id }) {
      const startedAt = now()
      const accessToken = await getAccessToken()
      const tokenMs = now() - startedAt
      if (accessToken) {
        request.headers.set('Authorization', `Bearer ${accessToken}`)
      }
      const clientRequestId = createRequestId?.()
      if (clientRequestId) {
        request.headers.set(CLIENT_REQUEST_ID_HEADER, clientRequestId)
        pending.set(id, { startedAt, tokenMs, clientRequestId })
      }
      return request
    },
    onResponse({ request: { method }, response: { status }, id, schemaPath }) {
      finish(id, { method, schemaPath }, status)
    },
    onError({ request: { method }, id, schemaPath }) {
      finish(id, { method, schemaPath }, null)
    },
  }
  client.use(requestMiddleware)

  return client
}

export type ApiClient = ReturnType<typeof createApiClient>

import type { RequestTiming } from '@/api/types'

import { summarizeRequestTimings } from './requestTimings'

function timing(changes: Partial<RequestTiming>): RequestTiming {
  return {
    method: 'GET',
    schemaPath: '/api/v1/plans/{id}',
    status: 200,
    totalMs: 100,
    tokenMs: 2,
    clientRequestId: 'client-request-1',
    ...changes,
  }
}

describe('summarizeRequestTimings', () => {
  it('groups by method and route template and counts failures', () => {
    const summaries = summarizeRequestTimings([
      timing({ totalMs: 100 }),
      timing({ totalMs: 300, status: 409 }),
      timing({ totalMs: 200, status: null }),
      timing({ method: 'PATCH', totalMs: 50 }),
    ])

    expect(summaries).toEqual([
      {
        route: 'GET /api/v1/plans/{id}',
        count: 3,
        failures: 2,
        p50Ms: 200,
        p95Ms: 300,
        tokenP95Ms: 2,
      },
      {
        route: 'PATCH /api/v1/plans/{id}',
        count: 1,
        failures: 0,
        p50Ms: 50,
        p95Ms: 50,
        tokenP95Ms: 2,
      },
    ])
  })

  it('gives nothing for no requests', () => {
    expect(summarizeRequestTimings([])).toEqual([])
  })
})

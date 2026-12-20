import { Logger } from '@nestjs/common'
import request from 'supertest'
import { describe, expect, onTestFinished, test, vi } from 'vitest'

import { createTestApp } from './support/test-app.js'

function captureRequestLog() {
  const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {})
  onTestFinished(() => log.mockRestore())
  return () =>
    log.mock.calls
      .map(([line]) => line)
      .filter((line): line is string => typeof line === 'string')
      .filter((line) => / \d+ms request=/.test(line))
}

describe('request timing', () => {
  test('gives every response a request id of the server', async () => {
    const app = await createTestApp()

    const first = await request(app.getHttpServer()).get('/health')
    const second = await request(app.getHttpServer()).get('/health')

    expect(first.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/)
    expect(second.headers['x-request-id']).not.toBe(
      first.headers['x-request-id'],
    )
  })

  test('uses the same id in the header and the body of an error', async () => {
    const app = await createTestApp()

    const response = await request(app.getHttpServer()).get('/api/v1/unknown')

    expect(response.headers['x-request-id']).toBe(response.body.requestId)
  })

  test('logs the route template, status, duration and both ids, without the path values', async () => {
    const readLog = captureRequestLog()
    const app = await createTestApp('development')

    const response = await request(app.getHttpServer())
      .get('/api/v1/people/00000000-0000-4000-8000-000000000000')
      .set('X-Client-Request-Id', 'client-id-12345')

    const [line] = readLog()
    expect(line).toMatch(
      new RegExp(
        `^GET /api/v1/people/:id 401 \\d+ms request=${response.headers['x-request-id']} client=client-id-12345$`,
      ),
    )
    expect(line).not.toContain('00000000-0000-4000-8000-000000000000')
  })

  test('logs no client id that does not look like one', async () => {
    const readLog = captureRequestLog()
    const app = await createTestApp('development')

    await request(app.getHttpServer())
      .get('/api/v1/unknown')
      .set('X-Client-Request-Id', 'bad id with spaces')

    const [line] = readLog()
    expect(line).toMatch(/^GET \S+ 404 \d+ms request=\S+ client=-$/)
    expect(line).not.toContain('unknown')
  })

  test('logs nothing in tests', async () => {
    const readLog = captureRequestLog()
    const app = await createTestApp()

    await request(app.getHttpServer()).get('/health')

    expect(readLog()).toEqual([])
  })
})

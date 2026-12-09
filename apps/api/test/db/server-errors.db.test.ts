import request from 'supertest'
import { describe, expect, test } from 'vitest'

import {
  captureServerErrorLog,
  loggedFailure,
} from '../support/server-error-log.js'
import { createTestApp } from '../support/test-app.js'
import { signTestToken } from '../support/test-auth.js'

describe('server errors', () => {
  test('hide the message of an unexpected error', async () => {
    const app = await createTestApp()
    const serverErrorLog = captureServerErrorLog()
    const token = await signTestToken()

    const response = await request(app.getHttpServer())
      .get('/api/v1/probe/boom')
      .set('Authorization', `Bearer ${token}`)

    expect(response.status).toBe(500)
    expect(response.body.code).toBe('INTERNAL_ERROR')
    expect(JSON.stringify(response.body)).not.toContain('secret-marker')
    expect(serverErrorLog).toHaveBeenCalledExactlyOnceWith(
      loggedFailure('Error'),
    )
  })

  test('refuse a body parameter that has no validation schema', async () => {
    const app = await createTestApp()
    const serverErrorLog = captureServerErrorLog()
    const token = await signTestToken()

    const response = await request(app.getHttpServer())
      .post('/api/v1/probe/unvalidated')
      .set('Authorization', `Bearer ${token}`)
      .send({ anything: true })

    expect(response.status).toBe(500)
    expect(serverErrorLog).toHaveBeenCalledExactlyOnceWith(
      loggedFailure('Error'),
    )
  })
})

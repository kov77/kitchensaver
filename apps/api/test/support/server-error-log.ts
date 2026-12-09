import { Logger } from '@nestjs/common'
import { expect, onTestFinished, vi } from 'vitest'

export function captureServerErrorLog() {
  const log = vi
    .spyOn(Logger.prototype, 'error')
    .mockImplementation(() => undefined)
  onTestFinished(() => {
    log.mockRestore()
  })
  return log
}

export function loggedFailure(errorName: string) {
  return expect.stringMatching(
    new RegExp(`^Request [0-9a-f-]{36} failed: ${errorName}$`),
  )
}

import { type INestApplication, Logger } from '@nestjs/common'
import helmet from 'helmet'

import type { Env } from './config/env.js'
import { createRequestTiming } from './common/request-timing.js'
import { createValidationPipe } from './common/validation.pipe.js'
import { isSwaggerServed, setupSwagger } from './openapi/swagger.js'

function createRequestLog(nodeEnv: Env['NODE_ENV']) {
  if (nodeEnv === 'test') return () => undefined
  const logger = new Logger('Http')
  return (line: string) => logger.log(line)
}

export function configureApp(app: INestApplication, nodeEnv: Env['NODE_ENV']) {
  app.use(createRequestTiming(createRequestLog(nodeEnv)))
  app.use(
    helmet({
      contentSecurityPolicy: isSwaggerServed(nodeEnv) ? false : undefined,
    }),
  )
  app.setGlobalPrefix('api/v1', { exclude: ['health'] })
  app.useGlobalPipes(createValidationPipe())
  setupSwagger(app, nodeEnv)
}

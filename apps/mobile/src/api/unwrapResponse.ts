import * as zod from 'zod'

import { ApiRequestError } from '@/utils/errors'

type ApiResult<Data> = { data?: Data; error?: unknown; response: Response }

const errorBodySchema = zod.object({
  code: zod.string(),
  details: zod
    .object({
      personId: zod.string().optional(),
      retryAfterSeconds: zod.number().int().nonnegative().optional(),
    })
    .optional()
    .catch(undefined),
})

function parseErrorBody(error: unknown) {
  const body = errorBodySchema.safeParse(error)
  return body.success ? body.data : undefined
}

function getErrorCode(error: unknown) {
  return parseErrorBody(error)?.code
}

function toRequestError({ error, response }: ApiResult<unknown>) {
  const body = parseErrorBody(error)
  return new ApiRequestError(response.status, body?.code, body?.details)
}

export function hasErrorCode({ error }: ApiResult<unknown>, code: string) {
  return getErrorCode(error) === code
}

export function unwrapResponse<Data>(result: ApiResult<Data>): Data {
  const { data } = result
  if (data === undefined || data === null) throw toRequestError(result)
  return data
}

export function assertResponseOk(result: ApiResult<unknown>) {
  if (!result.response.ok) throw toRequestError(result)
}

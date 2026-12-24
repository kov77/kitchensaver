import * as zod from 'zod'

const imageBaseUrlSchema = zod.preprocess(
  (value) => (value === '' ? undefined : value),
  zod
    .url({ protocol: /^https$/ })
    .transform((url) => url.replace(/\/+$/, ''))
    .optional(),
)

const envSchema = zod.object({
  NODE_ENV: zod
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: zod.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: zod.url({ protocol: /^postgres(ql)?$/ }),
  AUTH_JWKS_URL: zod.url({ protocol: /^https$/ }),
  AUTH_ISSUER: zod.string().min(1),
  AUTH_AUDIENCE: zod.string().min(1),
  CATALOG_IMAGE_BASE_URL: imageBaseUrlSchema,
})

export type Env = zod.infer<typeof envSchema>

const r2StorageEnvSchema = zod.object({
  R2_ACCOUNT_ID: zod.string().regex(/^[0-9a-f]{32}$/),
  R2_ACCESS_KEY_ID: zod.string().min(1),
  R2_SECRET_ACCESS_KEY: zod.string().min(1),
  R2_BUCKET: zod.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/),
  CATALOG_IMAGE_BASE_URL: imageBaseUrlSchema,
})

const r2UploadEnvSchema = r2StorageEnvSchema.extend({
  DATABASE_URL: zod.url({ protocol: /^postgres(ql)?$/ }),
})

export type R2StorageEnv = zod.infer<typeof r2StorageEnvSchema>

export type R2UploadEnv = zod.infer<typeof r2UploadEnvSchema>

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw)
  if (!result.success) {
    const problems = result.error.issues
      .map(({ path, message }) => `${path.join('.')}: ${message}`)
      .join('; ')
    throw new Error(`Invalid environment configuration: ${problems}`)
  }
  return result.data
}

function parseUploadEnv<Schema extends zod.ZodType>(
  schema: Schema,
  raw: Record<string, unknown>,
): zod.infer<Schema> {
  const result = schema.safeParse(raw)
  if (!result.success) {
    const names = [
      ...new Set(result.error.issues.map(({ path }) => path.join('.'))),
    ].join(', ')
    throw new Error(`Invalid upload configuration: ${names}`)
  }
  return result.data
}

export function validateR2UploadEnv(raw: Record<string, unknown>): R2UploadEnv {
  return parseUploadEnv(r2UploadEnvSchema, raw)
}

export function validateR2StorageEnv(
  raw: Record<string, unknown>,
): R2StorageEnv {
  return parseUploadEnv(r2StorageEnvSchema, raw)
}

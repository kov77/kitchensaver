import { describe, expect, it } from 'vitest'

import {
  validateEnv,
  validateR2StorageEnv,
  validateR2UploadEnv,
} from './env.js'

const validEnv = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  AUTH_JWKS_URL: 'https://auth.example.test/.well-known/jwks.json',
  AUTH_ISSUER: 'https://auth.example.test',
  AUTH_AUDIENCE: 'authenticated',
}

describe('validateEnv', () => {
  it('applies defaults', () => {
    expect(validateEnv(validEnv)).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      ...validEnv,
    })
  })

  it('coerces PORT from a string', () => {
    expect(validateEnv({ ...validEnv, PORT: '8080' }).PORT).toBe(8080)
  })

  it('rejects an invalid PORT', () => {
    expect(() => validateEnv({ ...validEnv, PORT: 'abc' })).toThrow(
      /Invalid environment configuration: PORT/,
    )
  })

  it('rejects an unknown NODE_ENV', () => {
    expect(() => validateEnv({ ...validEnv, NODE_ENV: 'staging' })).toThrow(
      /NODE_ENV/,
    )
  })

  it('rejects a missing DATABASE_URL', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/)
  })

  it.each(['AUTH_JWKS_URL', 'AUTH_ISSUER', 'AUTH_AUDIENCE'])(
    'rejects a missing %s',
    (name) => {
      const { [name]: _removed, ...rest } = validEnv as Record<string, string>

      expect(() => validateEnv(rest)).toThrow(new RegExp(name))
    },
  )

  it('rejects a JWKS url that is not https', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        AUTH_JWKS_URL: 'http://auth.example.test/jwks',
      }),
    ).toThrow(/AUTH_JWKS_URL/)
  })

  it('rejects a DATABASE_URL that is not a postgres URL', () => {
    expect(() =>
      validateEnv({ DATABASE_URL: 'mysql://user:pass@localhost/db' }),
    ).toThrow(/DATABASE_URL/)
  })

  it('does not leak the DATABASE_URL value in the error', () => {
    expect(() =>
      validateEnv({ DATABASE_URL: 'mysql://user:secret-pass@localhost/db' }),
    ).not.toThrow(/secret-pass/)
  })
})

describe('the public catalog image address', () => {
  it('drops a trailing slash', () => {
    expect(
      validateEnv({
        ...validEnv,
        CATALOG_IMAGE_BASE_URL: 'https://pub-1.r2.dev/',
      }).CATALOG_IMAGE_BASE_URL,
    ).toBe('https://pub-1.r2.dev')
  })

  it('treats an empty value as not configured', () => {
    expect(
      validateEnv({ ...validEnv, CATALOG_IMAGE_BASE_URL: '' })
        .CATALOG_IMAGE_BASE_URL,
    ).toBeUndefined()
  })

  it('refuses an address that is not https', () => {
    expect(() =>
      validateEnv({
        ...validEnv,
        CATALOG_IMAGE_BASE_URL: 'http://pub-1.r2.dev',
      }),
    ).toThrow(/CATALOG_IMAGE_BASE_URL/)
  })
})

describe('validateR2UploadEnv', () => {
  const upload = {
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/kitchensaver',
    R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
    R2_ACCESS_KEY_ID: 'access-key',
    R2_SECRET_ACCESS_KEY: 'secret-value',
    R2_BUCKET: 'kitchensaver-catalog-dev',
  }

  it('accepts a complete upload configuration', () => {
    expect(validateR2UploadEnv(upload)).toEqual(upload)
  })

  it('names the missing variables without printing any value', () => {
    let message = ''
    try {
      validateR2UploadEnv({
        ...upload,
        R2_SECRET_ACCESS_KEY: '',
        R2_ACCOUNT_ID: 'secret-value',
      })
    } catch (error) {
      message = error instanceof Error ? error.message : ''
    }

    expect(message).toContain('R2_SECRET_ACCESS_KEY')
    expect(message).toContain('R2_ACCOUNT_ID')
    expect(message).not.toContain('secret-value')
  })
})

describe('validateR2StorageEnv', () => {
  const storage = {
    R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
    R2_ACCESS_KEY_ID: 'access-key',
    R2_SECRET_ACCESS_KEY: 'secret-value',
    R2_BUCKET: 'kitchensaver-catalog-dev',
  }

  it('needs only the bucket credentials, not a database', () => {
    expect(validateR2StorageEnv(storage)).toEqual(storage)
  })

  it('reads the public image address without a trailing slash and ignores an empty one', () => {
    expect(
      validateR2StorageEnv({
        ...storage,
        CATALOG_IMAGE_BASE_URL: 'https://images.example.test/',
      }).CATALOG_IMAGE_BASE_URL,
    ).toBe('https://images.example.test')
    expect(
      validateR2StorageEnv({ ...storage, CATALOG_IMAGE_BASE_URL: '' })
        .CATALOG_IMAGE_BASE_URL,
    ).toBeUndefined()
  })

  it('refuses a public image address that is not https', () => {
    expect(() =>
      validateR2StorageEnv({
        ...storage,
        CATALOG_IMAGE_BASE_URL: 'http://images.example.test',
      }),
    ).toThrow(/CATALOG_IMAGE_BASE_URL/)
  })

  it('names a missing bucket without printing any value', () => {
    expect(() =>
      validateR2StorageEnv({ ...storage, R2_BUCKET: undefined }),
    ).toThrow(/^Invalid upload configuration: R2_BUCKET$/)
  })
})

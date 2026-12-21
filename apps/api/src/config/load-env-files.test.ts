import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it, onTestFinished } from 'vitest'

import { loadEnvFiles } from './load-env-files.js'

const NAMES = ['KS_ENV_TEST_PACKAGE', 'KS_ENV_TEST_ROOT', 'KS_ENV_TEST_SHELL']

function workspace() {
  const root = mkdtempSync(join(tmpdir(), 'env-files-'))
  const packageDirectory = join(root, 'apps', 'api')
  mkdirSync(packageDirectory, { recursive: true })
  onTestFinished(() => {
    rmSync(root, { recursive: true, force: true })
    for (const name of NAMES) delete process.env[name]
  })
  return { root, packageDirectory }
}

describe('loadEnvFiles', () => {
  it('reads the package file first, then the root file, and never overrides the shell', () => {
    const { root, packageDirectory } = workspace()
    writeFileSync(
      join(packageDirectory, '.env'),
      'KS_ENV_TEST_PACKAGE=package\nKS_ENV_TEST_SHELL=package\n',
    )
    writeFileSync(join(root, 'apps', '.env'), 'KS_ENV_TEST_ROOT=wrong-folder\n')
    writeFileSync(
      join(root, '.env'),
      'KS_ENV_TEST_PACKAGE=root\nKS_ENV_TEST_ROOT=root\n',
    )
    process.env['KS_ENV_TEST_SHELL'] = 'shell'

    loadEnvFiles(join(root, 'apps', 'api'))

    expect(process.env['KS_ENV_TEST_PACKAGE']).toBe('package')
    expect(process.env['KS_ENV_TEST_ROOT']).toBe('root')
    expect(process.env['KS_ENV_TEST_SHELL']).toBe('shell')
  })

  it('works when neither file exists', () => {
    const { packageDirectory } = workspace()

    expect(() => loadEnvFiles(packageDirectory)).not.toThrow()
    expect(process.env['KS_ENV_TEST_ROOT']).toBeUndefined()
  })
})

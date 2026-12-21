import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

import { ENV_FILE_PATHS } from './constants.js'

export function loadEnvFiles(directory = process.cwd()) {
  for (const path of ENV_FILE_PATHS) {
    const file = resolve(directory, path)
    if (existsSync(file)) process.loadEnvFile(file)
  }
}

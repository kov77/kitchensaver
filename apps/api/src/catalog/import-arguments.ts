export interface ImportArguments {
  file: string
  confirmDatabase: string
  confirmHost: string
  updateDrafts: boolean
}

const VALUE_OPTIONS = ['--file', '--confirm-database', '--confirm-host']
const FLAG_OPTIONS = ['--update-drafts']
const USAGE =
  'Usage: --file <path> --confirm-database <name> --confirm-host <host[:port]> [--update-drafts]'

export function parseImportArguments(argv: readonly string[]): ImportArguments {
  const values = new Map<string, string>()
  const flags = new Set<string>()
  for (let index = 0; index < argv.length; index += 1) {
    const name = argv[index] ?? ''
    if (FLAG_OPTIONS.includes(name)) {
      flags.add(name)
      continue
    }
    const value = argv[index + 1]
    if (
      !VALUE_OPTIONS.includes(name) ||
      value === undefined ||
      values.has(name)
    ) {
      throw new Error(USAGE)
    }
    values.set(name, value)
    index += 1
  }
  const file = values.get('--file')
  const confirmDatabase = values.get('--confirm-database')
  const confirmHost = values.get('--confirm-host')
  if (!file || !confirmDatabase || !confirmHost) throw new Error(USAGE)
  return {
    file,
    confirmDatabase,
    confirmHost,
    updateDrafts: flags.has('--update-drafts'),
  }
}

export function databaseNameOf(connectionUrl: string) {
  return new URL(connectionUrl).pathname.slice(1)
}

export function hostOf(connectionUrl: string) {
  return new URL(connectionUrl).host
}

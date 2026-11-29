export interface ImportArguments {
  file: string
  confirmDatabase: string
}

export function parseImportArguments(argv: readonly string[]): ImportArguments {
  const values = new Map<string, string>()
  for (let index = 0; index < argv.length; index += 2) {
    const name = argv[index]
    const value = argv[index + 1]
    if (name === undefined || !name.startsWith('--') || value === undefined) {
      throw new Error(
        'Arguments must be pairs: --file <path> --confirm-database <name>',
      )
    }
    values.set(name, value)
  }
  const file = values.get('--file')
  const confirmDatabase = values.get('--confirm-database')
  if (!file || !confirmDatabase || values.size !== 2) {
    throw new Error('Both --file and --confirm-database are required')
  }
  return { file, confirmDatabase }
}

export function databaseNameOf(connectionUrl: string) {
  return new URL(connectionUrl).pathname.slice(1)
}

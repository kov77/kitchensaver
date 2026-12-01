export interface ImportArguments {
  file: string
  confirmDatabase: string
  confirmHost: string
  updateDrafts: boolean
}

const CONFIRMATION_OPTIONS = ['--confirm-database', '--confirm-host']
const CONFIRMATION_USAGE =
  '--confirm-database <name> --confirm-host <host[:port]>'

interface OptionSpecification {
  valueOptions: readonly string[]
  flagOptions: readonly string[]
  usage: string
}

function parseOptions(
  argv: readonly string[],
  { valueOptions, flagOptions, usage }: OptionSpecification,
) {
  const values = new Map<string, string>()
  const flags = new Set<string>()
  for (let index = 0; index < argv.length; index += 1) {
    const name = argv[index] ?? ''
    if (flagOptions.includes(name)) {
      flags.add(name)
      continue
    }
    const value = argv[index + 1]
    if (
      !valueOptions.includes(name) ||
      value === undefined ||
      values.has(name)
    ) {
      throw new Error(usage)
    }
    values.set(name, value)
    index += 1
  }
  return { values, flags }
}

export function parseImportArguments(argv: readonly string[]): ImportArguments {
  const usage = `Usage: --file <path> ${CONFIRMATION_USAGE} [--update-drafts]`
  const { values, flags } = parseOptions(argv, {
    valueOptions: ['--file', ...CONFIRMATION_OPTIONS],
    flagOptions: ['--update-drafts'],
    usage,
  })
  const file = values.get('--file')
  const confirmDatabase = values.get('--confirm-database')
  const confirmHost = values.get('--confirm-host')
  if (!file || !confirmDatabase || !confirmHost) throw new Error(usage)
  return {
    file,
    confirmDatabase,
    confirmHost,
    updateDrafts: flags.has('--update-drafts'),
  }
}

export interface RecipeImportArguments {
  foodsFile: string
  recipesDirectory: string
  confirmDatabase: string
  confirmHost: string
}

export function parseRecipeImportArguments(
  argv: readonly string[],
): RecipeImportArguments {
  const usage = `Usage: --foods <path> --recipes <directory> ${CONFIRMATION_USAGE}`
  const { values } = parseOptions(argv, {
    valueOptions: ['--foods', '--recipes', ...CONFIRMATION_OPTIONS],
    flagOptions: [],
    usage,
  })
  const foodsFile = values.get('--foods')
  const recipesDirectory = values.get('--recipes')
  const confirmDatabase = values.get('--confirm-database')
  const confirmHost = values.get('--confirm-host')
  if (!foodsFile || !recipesDirectory || !confirmDatabase || !confirmHost) {
    throw new Error(usage)
  }
  return { foodsFile, recipesDirectory, confirmDatabase, confirmHost }
}

export function databaseNameOf(connectionUrl: string) {
  return new URL(connectionUrl).pathname.slice(1)
}

export function hostOf(connectionUrl: string) {
  return new URL(connectionUrl).host
}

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

export const REVIEW_COMMANDS = ['list', 'show', 'approve', 'publish'] as const

export type ReviewCommand = (typeof REVIEW_COMMANDS)[number]

export interface ReviewArguments {
  command: ReviewCommand
  slug: string | undefined
  version: number | undefined
  reviewer: string | undefined
  inputHashPrefix: string | undefined
  confirmDatabase: string
  confirmHost: string
}

function isReviewCommand(value: string | undefined): value is ReviewCommand {
  return REVIEW_COMMANDS.some((command) => command === value)
}

export function parseReviewArguments(argv: readonly string[]): ReviewArguments {
  const usage = `Usage: <list|show|approve|publish> ${CONFIRMATION_USAGE} [--slug <slug> --version <number>] [--reviewer <name>] [--input-hash <first 12 characters>]`
  const [command, ...rest] = argv
  if (!isReviewCommand(command)) throw new Error(usage)
  const { values } = parseOptions(rest, {
    valueOptions: [
      '--slug',
      '--version',
      '--reviewer',
      '--input-hash',
      ...CONFIRMATION_OPTIONS,
    ],
    flagOptions: [],
    usage,
  })
  const confirmDatabase = values.get('--confirm-database')
  const confirmHost = values.get('--confirm-host')
  if (!confirmDatabase || !confirmHost) throw new Error(usage)
  const rawVersion = values.get('--version')
  const version = rawVersion === undefined ? undefined : Number(rawVersion)
  if (version !== undefined && !Number.isInteger(version))
    throw new Error(usage)
  const parsed = {
    command,
    slug: values.get('--slug'),
    version,
    reviewer: values.get('--reviewer'),
    inputHashPrefix: values.get('--input-hash'),
    confirmDatabase,
    confirmHost,
  }
  if (command === 'list') return parsed
  if (parsed.slug === undefined || parsed.version === undefined) {
    throw new Error(usage)
  }
  if (command === 'show') return parsed
  if (parsed.inputHashPrefix === undefined) throw new Error(usage)
  if (command === 'approve' && !parsed.reviewer?.trim()) throw new Error(usage)
  return parsed
}

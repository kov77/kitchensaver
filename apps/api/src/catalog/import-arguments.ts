import { ACCEPTABLE_FLAGS, type AcceptableFlag } from './catalog-batch.js'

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

export interface ReleaseArguments {
  releaseFile: string
  foodsFile: string
  recipesDirectory: string
  reviewer: string | undefined
  accept: AcceptableFlag[]
  isCheck: boolean
  confirmDatabase: string
  confirmHost: string
}

export function parseReleaseArguments(
  argv: readonly string[],
): ReleaseArguments {
  const usage = `Usage: --release <path> --foods <path> --recipes <directory> ${CONFIRMATION_USAGE} (--check | --reviewer <name>) [--accept <ESTIMATED_FOOD,UNVERIFIED_COMPOSITION>]`
  const { values, flags } = parseOptions(argv, {
    valueOptions: [
      '--release',
      '--foods',
      '--recipes',
      '--reviewer',
      '--accept',
      ...CONFIRMATION_OPTIONS,
    ],
    flagOptions: ['--check'],
    usage,
  })
  const releaseFile = values.get('--release')
  const foodsFile = values.get('--foods')
  const recipesDirectory = values.get('--recipes')
  const confirmDatabase = values.get('--confirm-database')
  const confirmHost = values.get('--confirm-host')
  const reviewer = values.get('--reviewer')?.trim()
  const isCheck = flags.has('--check')
  if (
    !releaseFile ||
    !foodsFile ||
    !recipesDirectory ||
    !confirmDatabase ||
    !confirmHost ||
    (!isCheck && !reviewer)
  ) {
    throw new Error(usage)
  }
  return {
    releaseFile,
    foodsFile,
    recipesDirectory,
    reviewer,
    accept: acceptedFlagsOf(values.get('--accept'), usage),
    isCheck,
    confirmDatabase,
    confirmHost,
  }
}

export interface ImageUploadArguments {
  releaseDirectory: string
  isCheck: boolean
  confirmDatabase: string
  confirmHost: string
  confirmBucket: string
}

export function parseImageUploadArguments(
  argv: readonly string[],
): ImageUploadArguments {
  const usage = `Usage: --release <directory> ${CONFIRMATION_USAGE} --confirm-bucket <name> [--check]`
  const { values, flags } = parseOptions(argv, {
    valueOptions: ['--release', '--confirm-bucket', ...CONFIRMATION_OPTIONS],
    flagOptions: ['--check'],
    usage,
  })
  const releaseDirectory = values.get('--release')
  const confirmDatabase = values.get('--confirm-database')
  const confirmHost = values.get('--confirm-host')
  const confirmBucket = values.get('--confirm-bucket')
  if (!releaseDirectory || !confirmDatabase || !confirmHost || !confirmBucket) {
    throw new Error(usage)
  }
  return {
    releaseDirectory,
    isCheck: flags.has('--check'),
    confirmDatabase,
    confirmHost,
    confirmBucket,
  }
}

export interface TechniqueUploadArguments {
  sourceDirectory: string
  isCheck: boolean
  confirmBucket: string
}

export function parseTechniqueUploadArguments(
  argv: readonly string[],
): TechniqueUploadArguments {
  const usage = 'Usage: --source <directory> --confirm-bucket <name> [--check]'
  const { values, flags } = parseOptions(argv, {
    valueOptions: ['--source', '--confirm-bucket'],
    flagOptions: ['--check'],
    usage,
  })
  const sourceDirectory = values.get('--source')
  const confirmBucket = values.get('--confirm-bucket')
  if (!sourceDirectory || !confirmBucket) throw new Error(usage)
  return { sourceDirectory, isCheck: flags.has('--check'), confirmBucket }
}

export function databaseNameOf(connectionUrl: string) {
  return new URL(connectionUrl).pathname.slice(1)
}

export function hostOf(connectionUrl: string) {
  return new URL(connectionUrl).host
}

export const REVIEW_COMMANDS = [
  'list',
  'show',
  'approve',
  'publish',
  'report',
  'approve-batch',
] as const

export type ReviewCommand = (typeof REVIEW_COMMANDS)[number]

export interface ReviewArguments {
  command: ReviewCommand
  slug: string | undefined
  version: number | undefined
  reviewer: string | undefined
  inputHashPrefix: string | undefined
  batchHashPrefix: string | undefined
  slugPrefix: string | undefined
  accept: AcceptableFlag[]
  confirmDatabase: string
  confirmHost: string
}

function isReviewCommand(value: string | undefined): value is ReviewCommand {
  return REVIEW_COMMANDS.some((command) => command === value)
}

function acceptedFlagsOf(raw: string | undefined, usage: string) {
  if (raw === undefined) return []
  return raw.split(',').map((name) => {
    const flag = ACCEPTABLE_FLAGS.find((candidate) => candidate === name)
    if (flag === undefined) throw new Error(usage)
    return flag
  })
}

export function parseReviewArguments(argv: readonly string[]): ReviewArguments {
  const usage = `Usage: <list|show|approve|publish|report|approve-batch> ${CONFIRMATION_USAGE} [--slug <slug> --version <number>] [--reviewer <name>] [--input-hash <first 12 characters>] [--batch-hash <first 12 characters>] [--slug-prefix <text>] [--accept <ESTIMATED_FOOD,UNVERIFIED_COMPOSITION>]`
  const [command, ...rest] = argv
  if (!isReviewCommand(command)) throw new Error(usage)
  const { values } = parseOptions(rest, {
    valueOptions: [
      '--slug',
      '--version',
      '--reviewer',
      '--input-hash',
      '--batch-hash',
      '--slug-prefix',
      '--accept',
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
    reviewer: values.get('--reviewer')?.trim(),
    inputHashPrefix: values.get('--input-hash'),
    batchHashPrefix: values.get('--batch-hash'),
    slugPrefix: values.get('--slug-prefix'),
    accept: acceptedFlagsOf(values.get('--accept'), usage),
    confirmDatabase,
    confirmHost,
  }
  if (command === 'list' || command === 'report') return parsed
  if (command === 'approve-batch') {
    if (!parsed.reviewer || parsed.batchHashPrefix === undefined) {
      throw new Error(usage)
    }
    return parsed
  }
  if (parsed.slug === undefined || parsed.version === undefined) {
    throw new Error(usage)
  }
  if (command === 'show') return parsed
  if (parsed.inputHashPrefix === undefined) throw new Error(usage)
  if (command === 'approve' && !parsed.reviewer) throw new Error(usage)
  return parsed
}

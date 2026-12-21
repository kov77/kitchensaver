import { readFileSync } from 'node:fs'

import * as zod from 'zod'

import type { PrismaClient } from '../generated/prisma/client.js'
import {
  BATCH_VERSION_INCLUDE,
  isAccepted,
  toBatchRow,
  type AcceptableFlag,
  type AttentionFlag,
  type BatchVersion,
} from './catalog-batch.js'
import { approveRecipe, publishRecipe } from './catalog-review.js'
import { importFoods } from './food-import.js'
import type { FoodRecord } from './food-record.schema.js'
import { importRecipes } from './recipe-import.js'
import type { RecipeRecord } from './recipe-record.schema.js'
import { validateRecipe } from './recipe-validation.js'

const INPUT_HASH_PREFIX_LENGTH = 12

const releaseRecipeSchema = zod.strictObject({
  slug: zod.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  version: zod.number().int().min(1),
  inputHash: zod.string().regex(/^[0-9a-f]{16}$/),
})

export const releaseManifestSchema = zod.strictObject({
  name: zod.string().min(1),
  foods: zod.number().int().min(1),
  recipes: zod
    .array(releaseRecipeSchema)
    .min(1)
    .refine(
      (recipes) =>
        new Set(recipes.map(({ slug }) => slug)).size === recipes.length,
      { message: 'Each recipe can appear only once' },
    ),
})

export type ReleaseManifest = zod.infer<typeof releaseManifestSchema>

export interface ReleaseInput {
  manifest: ReleaseManifest
  foods: readonly FoodRecord[]
  recipes: readonly RecipeRecord[]
}

export interface ReleaseRequest extends ReleaseInput {
  reviewer: string
  accept: readonly AcceptableFlag[]
}

export interface ReleaseEntry {
  slug: string
  version: number
}

export interface ReleaseReport {
  published: ReleaseEntry[]
  alreadyPublished: ReleaseEntry[]
  held: (ReleaseEntry & { flags: AttentionFlag[] })[]
  notImported: ReleaseEntry[]
  failed: (ReleaseEntry & { message: string })[]
}

export function loadReleaseManifest(path: string) {
  return releaseManifestSchema.parse(JSON.parse(readFileSync(path, 'utf8')))
}

export function selectReleaseRecords({
  manifest,
  foods,
  recipes,
}: ReleaseInput) {
  const foodsByKey = new Map(foods.map((food) => [food.key, food]))
  if (foodsByKey.size !== manifest.foods) {
    throw new Error(
      `The release has ${manifest.foods} foods, the food file ${foodsByKey.size}`,
    )
  }
  const recordsBySlug = new Map(recipes.map((record) => [record.slug, record]))
  const problems: string[] = []
  const selected = manifest.recipes.flatMap(({ slug, version, inputHash }) => {
    const record = recordsBySlug.get(slug)
    if (!record) {
      problems.push(`${slug}: missing from the recipe folder`)
      return []
    }
    if (record.version !== version) {
      problems.push(`${slug}: version ${record.version}, release ${version}`)
      return []
    }
    const validation = validateRecipe(record, foodsByKey)
    if (validation.blockers.length > 0) {
      problems.push(
        `${slug}: blocked by ${validation.blockers.length} check(s)`,
      )
      return []
    }
    if (validation.inputHash !== inputHash) {
      problems.push(
        `${slug}: input hash ${validation.inputHash}, release ${inputHash}`,
      )
      return []
    }
    return [record]
  })
  if (problems.length > 0) {
    throw new Error(
      `The release does not match its data:\n${problems.join('\n')}`,
    )
  }
  return { selected, foodsByKey }
}

type Decision =
  | { kind: 'notImported' }
  | { kind: 'alreadyPublished' }
  | { kind: 'held'; flags: AttentionFlag[] }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; status: 'DRAFT' | 'REVIEWED' }

export function decide(
  inputHash: string,
  version: BatchVersion | undefined,
  accept: readonly AcceptableFlag[],
): Decision {
  if (!version) return { kind: 'notImported' }
  if (version.inputHash !== inputHash) {
    return {
      kind: 'failed',
      message: `stored input hash ${version.inputHash ?? 'none'}, release ${inputHash}`,
    }
  }
  if (version.status === 'PUBLISHED') return { kind: 'alreadyPublished' }
  if (version.status !== 'DRAFT' && version.status !== 'REVIEWED') {
    return { kind: 'failed', message: `the version is ${version.status}` }
  }
  const flags = toBatchRow(version)?.flags ?? []
  if (!isAccepted(flags, accept)) return { kind: 'held', flags }
  return { kind: 'ready', status: version.status }
}

async function loadReleaseVersions(
  prisma: PrismaClient,
  manifest: ReleaseManifest,
) {
  const versions = await prisma.recipeVersion.findMany({
    where: {
      OR: manifest.recipes.map(({ slug, version }) => ({
        version,
        recipe: { slug },
      })),
    },
    include: BATCH_VERSION_INCLUDE,
  })
  return new Map(versions.map((version) => [version.recipe.slug, version]))
}

async function settleRelease(
  prisma: PrismaClient,
  manifest: ReleaseManifest,
  accept: readonly AcceptableFlag[],
  publish:
    | ((
        entry: ReleaseEntry,
        status: 'DRAFT' | 'REVIEWED',
        inputHash: string,
      ) => Promise<void>)
    | null,
): Promise<ReleaseReport> {
  const versions = await loadReleaseVersions(prisma, manifest)
  const report: ReleaseReport = {
    published: [],
    alreadyPublished: [],
    held: [],
    notImported: [],
    failed: [],
  }
  for (const { slug, version, inputHash } of manifest.recipes) {
    const entry = { slug, version }
    const decision = decide(inputHash, versions.get(slug), accept)
    if (decision.kind === 'held') {
      report.held.push({ ...entry, flags: decision.flags })
      continue
    }
    if (decision.kind === 'failed') {
      report.failed.push({ ...entry, message: decision.message })
      continue
    }
    if (decision.kind !== 'ready') {
      report[decision.kind].push(entry)
      continue
    }
    try {
      await publish?.(entry, decision.status, inputHash)
      report.published.push(entry)
    } catch (error) {
      report.failed.push({
        ...entry,
        message: error instanceof Error ? error.message : 'Unknown error',
      })
    }
  }
  return report
}

export async function checkRelease(
  prisma: PrismaClient,
  { accept, ...input }: Omit<ReleaseRequest, 'reviewer'>,
) {
  selectReleaseRecords(input)
  return settleRelease(prisma, input.manifest, accept, null)
}

export async function publishRelease(
  prisma: PrismaClient,
  { reviewer, accept, ...input }: ReleaseRequest,
) {
  const { selected, foodsByKey } = selectReleaseRecords(input)
  const foodReport = await importFoods(prisma, input.foods)
  if (foodReport.conflicts.length > 0 || foodReport.changedDrafts.length > 0) {
    throw new Error(
      `Food conflicts: ${[...foodReport.conflicts, ...foodReport.changedDrafts]
        .map(({ key, revision }) => `${key}#${revision}`)
        .join(', ')}`,
    )
  }
  const recipeReport = await importRecipes(prisma, selected, foodsByKey)
  if (recipeReport.conflicts.length > 0) {
    throw new Error(
      `Recipe conflicts: ${recipeReport.conflicts
        .map(({ slug, version, status }) => `${slug} v${version} is ${status}`)
        .join(', ')}`,
    )
  }
  return settleRelease(
    prisma,
    input.manifest,
    accept,
    async ({ slug, version }, status, inputHash) => {
      const inputHashPrefix = inputHash.slice(0, INPUT_HASH_PREFIX_LENGTH)
      if (status === 'DRAFT') {
        await approveRecipe(prisma, {
          slug,
          version,
          reviewer,
          inputHashPrefix,
        })
      }
      await publishRecipe(prisma, { slug, version, inputHashPrefix })
    },
  )
}

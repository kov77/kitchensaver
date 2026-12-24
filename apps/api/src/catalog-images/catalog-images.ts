import { createHash } from 'node:crypto'
import { readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

import * as zod from 'zod'

import { FOOD_KEY_PATTERN } from '../catalog/constants.js'
import type { PrismaClient } from '../generated/prisma/client.js'
import { IMAGE_CONTENT_TYPE, MAX_IMAGE_BYTES } from './constants.js'
import type {
  ImageCandidate,
  ImageOwner,
  ImageStorage,
  ImageUploadReport,
  StoredObject,
} from './types.js'
import { webpSize } from './webp.js'

const FILE_NAME_PATTERN = /^[a-z0-9][a-z0-9.-]*\.webp$/
const FOOD_KEY_PREFIX = 'food:'

const manifestImageSchema = zod.object({
  key: zod.string().min(1),
  version: zod.number().int().min(1),
  path: zod.string().min(1),
  sha256: zod.string().regex(/^[0-9a-f]{64}$/),
  visualReviewed: zod.literal(true),
})

export const imageManifestSchema = zod.object({
  recipes: zod.array(
    manifestImageSchema.extend({
      key: zod.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    }),
  ),
  foods: zod.array(
    manifestImageSchema.extend({
      key: zod.string().regex(FOOD_KEY_PATTERN),
    }),
  ),
})

export type ImageManifest = zod.infer<typeof imageManifestSchema>

export function objectKeyOf(owner: ImageOwner, sha256: string, width: number) {
  const folder =
    owner.kind === 'recipe'
      ? `recipes/${owner.slug}/${owner.version}`
      : `foods/${owner.foodKey.slice(FOOD_KEY_PREFIX.length)}/${owner.revision}`
  return `catalog/v1/${folder}/${sha256}-${width}.webp`
}

function describeOwner(owner: ImageOwner) {
  return owner.kind === 'recipe'
    ? `${owner.slug} v${owner.version}`
    : `${owner.foodKey}#${owner.revision}`
}

function readImage(
  releaseRoot: string,
  kind: 'recipe' | 'food',
  { path, sha256 }: { path: string; sha256: string },
) {
  const fileName = basename(path)
  if (!FILE_NAME_PATTERN.test(fileName)) {
    throw new Error(`Unsafe file name ${path}`)
  }
  const absolute = realpathSync(join(releaseRoot, path))
  if (dirname(absolute) !== realpathSync(join(releaseRoot, 'assets', kind))) {
    throw new Error(`Image outside its release folder ${path}`)
  }
  const bytes = readFileSync(absolute)
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error(`Image too large ${path}`)
  const size = webpSize(bytes)
  if (!size) throw new Error(`Not a WebP image ${path}`)
  if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
    throw new Error(`Checksum mismatch ${path}`)
  }
  return { bytes, ...size }
}

function assertUnique(values: readonly string[], label: string) {
  const seen = new Set<string>()
  for (const value of values) {
    if (seen.has(value)) throw new Error(`Duplicate ${label} ${value}`)
    seen.add(value)
  }
}

export function loadImageCandidates(
  releaseRoot: string,
  manifest: ImageManifest,
): ImageCandidate[] {
  const root = realpathSync(releaseRoot)
  assertUnique(
    manifest.recipes.map(({ key, version }) => `${key}@${version}`),
    'recipe image',
  )
  assertUnique(
    manifest.foods.map(({ key, version }) => `${key}#${version}`),
    'food image',
  )
  assertUnique(
    [...manifest.recipes, ...manifest.foods].map(({ path }) => basename(path)),
    'file name',
  )
  const candidates = [
    ...manifest.recipes.map((entry) => ({
      entry,
      kind: 'recipe' as const,
      owner: {
        kind: 'recipe',
        slug: entry.key,
        version: entry.version,
      } as const,
    })),
    ...manifest.foods.map((entry) => ({
      entry,
      kind: 'food' as const,
      owner: {
        kind: 'food',
        foodKey: entry.key,
        revision: entry.version,
      } as const,
    })),
  ].map(({ entry, kind, owner }) => {
    const { bytes, width, height } = readImage(root, kind, entry)
    return {
      owner,
      bytes,
      sha256: entry.sha256,
      width,
      height,
      objectKey: objectKeyOf(owner, entry.sha256, width),
    }
  })
  assertUnique(
    candidates.map(({ objectKey }) => objectKey),
    'object key',
  )
  return candidates
}

async function findOwnerId(prisma: PrismaClient, owner: ImageOwner) {
  if (owner.kind === 'food') {
    const food = await prisma.foodItem.findUnique({
      where: {
        foodKey_revision: { foodKey: owner.foodKey, revision: owner.revision },
      },
      select: { foodKey: true },
    })
    return food
      ? { foodKey: owner.foodKey, foodRevision: owner.revision }
      : null
  }
  const version = await prisma.recipeVersion.findFirst({
    where: { version: owner.version, recipe: { slug: owner.slug } },
    select: { id: true },
  })
  return version ? { recipeVersionId: version.id } : null
}

export async function storeObject(storage: ImageStorage, object: StoredObject) {
  const outcome = await storage.put(object)
  if (outcome === 'stored') return
  if ((await storage.findSha256(object.objectKey)) !== object.sha256) {
    throw new Error(
      `${object.objectKey} appeared in the bucket with different content`,
    )
  }
}

export async function uploadImages(
  prisma: PrismaClient,
  storage: ImageStorage,
  candidates: readonly ImageCandidate[],
  { isCheck }: { isCheck: boolean },
): Promise<ImageUploadReport> {
  const report: ImageUploadReport = {
    uploaded: [],
    recorded: [],
    alreadyStored: [],
    missingOwner: [],
    conflicts: [],
  }
  for (const candidate of candidates) {
    const { owner, sha256, width, height, objectKey, bytes } = candidate
    const ownerColumns = await findOwnerId(prisma, owner)
    if (!ownerColumns) {
      report.missingOwner.push(describeOwner(owner))
      continue
    }
    const stored = await prisma.catalogImage.findFirst({
      where: { ...ownerColumns, width },
      select: { sha256: true, objectKey: true },
    })
    if (
      stored &&
      (stored.sha256 !== sha256 || stored.objectKey !== objectKey)
    ) {
      report.conflicts.push({
        objectKey,
        message: `${describeOwner(owner)} already has another ${width} px image ${stored.objectKey}`,
      })
      continue
    }
    const storedSha256 = await storage.findSha256(objectKey)
    if (storedSha256 !== null && storedSha256 !== sha256) {
      report.conflicts.push({
        objectKey,
        message: 'the bucket holds a different object under this key',
      })
      continue
    }
    if (stored && storedSha256 !== null) {
      report.alreadyStored.push(objectKey)
      continue
    }
    if (isCheck) {
      report[storedSha256 === null ? 'uploaded' : 'recorded'].push(objectKey)
      continue
    }
    if (storedSha256 === null) await storeObject(storage, candidate)
    if (!stored) {
      await prisma.catalogImage.create({
        data: {
          ...ownerColumns,
          width,
          height,
          contentType: IMAGE_CONTENT_TYPE,
          byteSize: bytes.length,
          sha256,
          objectKey,
        },
      })
    }
    report[storedSha256 === null ? 'uploaded' : 'recorded'].push(objectKey)
  }
  return report
}

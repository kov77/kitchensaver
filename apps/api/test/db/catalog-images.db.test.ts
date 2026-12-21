import { createHash } from 'node:crypto'

import { describe, expect, test } from 'vitest'

import {
  objectKeyOf,
  uploadImages,
  type ImageCandidate,
  type ImageOwner,
  type ImageStorage,
} from '../../src/catalog-images/catalog-images.js'
import {
  createCatalogClient,
  createFoodItem,
  createRecipeVersion,
} from '../support/catalog.js'

function fakeStorage(initial: Record<string, string> = {}) {
  const objects = new Map(Object.entries(initial))
  const puts: string[] = []
  const storage: ImageStorage = {
    findSha256: async (objectKey) => objects.get(objectKey) ?? null,
    put: async ({ objectKey, sha256 }) => {
      puts.push(objectKey)
      objects.set(objectKey, sha256)
    },
  }
  return { storage, objects, puts }
}

function candidateFor(owner: ImageOwner, seed: string): ImageCandidate {
  const bytes = Buffer.from(seed)
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  return {
    owner,
    bytes,
    sha256,
    width: 288,
    height: 288,
    objectKey: objectKeyOf(owner, sha256, 288),
  }
}

async function world() {
  const prisma = createCatalogClient()
  const version = await createRecipeVersion(prisma)
  const { slug } = await prisma.recipe.findUniqueOrThrow({
    where: { id: version.recipeId },
  })
  const food = await createFoodItem(prisma)
  return {
    prisma,
    recipeOwner: { kind: 'recipe', slug, version: version.version } as const,
    foodOwner: {
      kind: 'food',
      foodKey: food.foodKey,
      revision: food.revision,
    } as const,
    versionId: version.id,
  }
}

describe('uploading catalog images', () => {
  test('uploads each image once and records it for its recipe version or food revision', async () => {
    const { prisma, recipeOwner, foodOwner, versionId } = await world()
    const { storage, puts } = fakeStorage()
    const candidates = [
      candidateFor(recipeOwner, 'dish'),
      candidateFor(foodOwner, 'food'),
    ]

    const report = await uploadImages(prisma, storage, candidates, {
      isCheck: false,
    })

    expect(report.uploaded).toHaveLength(2)
    expect(puts).toHaveLength(2)
    const rows = await prisma.catalogImage.findMany({
      where: {
        objectKey: { in: candidates.map(({ objectKey }) => objectKey) },
      },
      orderBy: { objectKey: 'asc' },
    })
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          recipeVersionId: versionId,
          width: 288,
          height: 288,
          contentType: 'image/webp',
          byteSize: 4,
        }),
        expect.objectContaining({
          foodKey: foodOwner.foodKey,
          foodRevision: foodOwner.revision,
        }),
      ]),
    )
  })

  test('changes nothing on a second run', async () => {
    const { prisma, recipeOwner } = await world()
    const { storage, puts } = fakeStorage()
    const candidates = [candidateFor(recipeOwner, 'dish')]
    await uploadImages(prisma, storage, candidates, { isCheck: false })

    const second = await uploadImages(prisma, storage, candidates, {
      isCheck: false,
    })

    expect(second.alreadyStored).toEqual([candidates[0]?.objectKey])
    expect(puts).toHaveLength(1)
  })

  test('records an object that was uploaded before a crash without uploading it again', async () => {
    const { prisma, recipeOwner } = await world()
    const candidate = candidateFor(recipeOwner, 'dish')
    const { storage, puts } = fakeStorage({
      [candidate.objectKey]: candidate.sha256,
    })

    const report = await uploadImages(prisma, storage, [candidate], {
      isCheck: false,
    })

    expect(report.uploaded).toEqual([candidate.objectKey])
    expect(puts).toEqual([])
    expect(
      await prisma.catalogImage.count({
        where: { objectKey: candidate.objectKey },
      }),
    ).toBe(1)
  })

  test('never replaces the image of an owner with a different one', async () => {
    const { prisma, recipeOwner } = await world()
    const { storage, puts } = fakeStorage()
    await uploadImages(prisma, storage, [candidateFor(recipeOwner, 'dish')], {
      isCheck: false,
    })

    const report = await uploadImages(
      prisma,
      storage,
      [candidateFor(recipeOwner, 'another dish')],
      { isCheck: false },
    )

    expect(report.conflicts).toHaveLength(1)
    expect(puts).toHaveLength(1)
  })

  test('refuses an object key that holds different content in the bucket', async () => {
    const { prisma, recipeOwner } = await world()
    const candidate = candidateFor(recipeOwner, 'dish')
    const { storage, puts } = fakeStorage({
      [candidate.objectKey]: 'f'.repeat(64),
    })

    const report = await uploadImages(prisma, storage, [candidate], {
      isCheck: false,
    })

    expect(report.conflicts).toHaveLength(1)
    expect(puts).toEqual([])
  })

  test('skips an image whose recipe version is not in the database yet', async () => {
    const { prisma } = await world()
    const { storage, puts } = fakeStorage()

    const report = await uploadImages(
      prisma,
      storage,
      [candidateFor({ kind: 'recipe', slug: 'not-imported', version: 3 }, 'x')],
      { isCheck: false },
    )

    expect(report.missingOwner).toEqual(['not-imported v3'])
    expect(puts).toEqual([])
  })

  test('a check reports what it would upload and writes nothing', async () => {
    const { prisma, recipeOwner } = await world()
    const { storage, puts } = fakeStorage()
    const candidate = candidateFor(recipeOwner, 'dish')

    const report = await uploadImages(prisma, storage, [candidate], {
      isCheck: true,
    })

    expect(report.uploaded).toEqual([candidate.objectKey])
    expect(puts).toEqual([])
    expect(
      await prisma.catalogImage.count({
        where: { objectKey: candidate.objectKey },
      }),
    ).toBe(0)
  })

  test('the database refuses an image with two owners or none', async () => {
    const { prisma, versionId, foodOwner } = await world()
    const base = {
      width: 288,
      height: 288,
      contentType: 'image/webp',
      byteSize: 4,
      sha256: 'a'.repeat(64),
    }

    await expect(
      prisma.catalogImage.create({
        data: {
          ...base,
          recipeVersionId: versionId,
          foodKey: foodOwner.foodKey,
          foodRevision: foodOwner.revision,
          objectKey: `catalog/v1/recipes/x/1/${'a'.repeat(64)}-288.webp`,
        },
      }),
    ).rejects.toThrow()
    await expect(
      prisma.catalogImage.create({
        data: {
          ...base,
          objectKey: `catalog/v1/recipes/y/1/${'a'.repeat(64)}-288.webp`,
        },
      }),
    ).rejects.toThrow()
  })
})

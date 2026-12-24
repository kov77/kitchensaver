import { createHash } from 'node:crypto'

import { describe, expect, test } from 'vitest'

import {
  objectKeyOf,
  uploadImages,
} from '../../src/catalog-images/catalog-images.js'
import type {
  ImageCandidate,
  ImageOwner,
  ImageStorage,
} from '../../src/catalog-images/types.js'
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
      if (objects.has(objectKey)) return 'exists'
      puts.push(objectKey)
      objects.set(objectKey, sha256)
      return 'stored'
    },
    hasObjectsUnder: async () => false,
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

    expect(report.recorded).toEqual([candidate.objectKey])
    expect(report.uploaded).toEqual([])
    expect(puts).toEqual([])
    expect(
      await prisma.catalogImage.count({
        where: { objectKey: candidate.objectKey },
      }),
    ).toBe(1)
  })

  test('uploads again an object that is recorded but missing from the bucket', async () => {
    const { prisma, recipeOwner } = await world()
    const candidate = candidateFor(recipeOwner, 'dish')
    const first = fakeStorage()
    await uploadImages(prisma, first.storage, [candidate], { isCheck: false })
    const emptied = fakeStorage()

    const report = await uploadImages(prisma, emptied.storage, [candidate], {
      isCheck: false,
    })

    expect(report.uploaded).toEqual([candidate.objectKey])
    expect(emptied.puts).toEqual([candidate.objectKey])
    expect(
      await prisma.catalogImage.count({
        where: { objectKey: candidate.objectKey },
      }),
    ).toBe(1)
  })

  test('accepts an object that another run stored a moment earlier with the same content', async () => {
    const { prisma, recipeOwner } = await world()
    const candidate = candidateFor(recipeOwner, 'dish')
    let isFirstLookup = true
    const storage: ImageStorage = {
      findSha256: async () => {
        const answer = isFirstLookup ? null : candidate.sha256
        isFirstLookup = false
        return answer
      },
      put: async () => 'exists',
      hasObjectsUnder: async () => false,
    }

    const report = await uploadImages(prisma, storage, [candidate], {
      isCheck: false,
    })

    expect(report.uploaded).toEqual([candidate.objectKey])
    expect(
      await prisma.catalogImage.count({
        where: { objectKey: candidate.objectKey },
      }),
    ).toBe(1)
  })

  test('stops when another run stored different content a moment earlier', async () => {
    const { prisma, recipeOwner } = await world()
    const candidate = candidateFor(recipeOwner, 'dish')
    let isFirstLookup = true
    const storage: ImageStorage = {
      findSha256: async () => {
        const answer = isFirstLookup ? null : 'f'.repeat(64)
        isFirstLookup = false
        return answer
      },
      put: async () => 'exists',
      hasObjectsUnder: async () => false,
    }

    await expect(
      uploadImages(prisma, storage, [candidate], { isCheck: false }),
    ).rejects.toThrow(/different content/)
    expect(
      await prisma.catalogImage.count({
        where: { objectKey: candidate.objectKey },
      }),
    ).toBe(0)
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

  test.each([
    ['two owners', 'two', {}, 'catalog_image_one_owner'],
    ['no owner', 'none', {}, 'catalog_image_one_owner'],
    [
      'a key outside the layout',
      'recipe',
      { objectKey: 'images/x.webp' },
      'catalog_image_object_key',
    ],
    [
      'another content type',
      'recipe',
      { contentType: 'image/png' },
      'catalog_image_content_type',
    ],
    ['a short hash', 'recipe', { sha256: 'abc' }, 'catalog_image_sha256'],
  ] as const)(
    'the database refuses an image with %s',
    async (_name, owners, changes, constraint) => {
      const { prisma, versionId, foodOwner } = await world()
      const ownerColumns = {
        two: {
          recipeVersionId: versionId,
          foodKey: foodOwner.foodKey,
          foodRevision: foodOwner.revision,
        },
        none: {},
        recipe: { recipeVersionId: versionId },
      }[owners]

      await expect(
        prisma.catalogImage.create({
          data: {
            width: 288,
            height: 288,
            contentType: 'image/webp',
            byteSize: 4,
            sha256: 'a'.repeat(64),
            objectKey: `catalog/v1/recipes/x/1/${'a'.repeat(64)}-288.webp`,
            ...ownerColumns,
            ...changes,
          },
        }),
      ).rejects.toThrow(constraint)
    },
  )
})

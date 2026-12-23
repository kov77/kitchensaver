import { randomUUID } from 'node:crypto'

import request from 'supertest'
import { describe, expect, test } from 'vitest'

import { PrismaService } from '../../src/prisma/prisma.service.js'
import { createAccount, createConsentedActor } from '../support/factories.js'
import { publishedRecipeVersion } from '../support/plan-fixtures.js'
import {
  createRecipeMarksClient,
  RECIPE_MARK_PATHS,
} from '../support/recipe-marks-client.js'
import { createTestApp } from '../support/test-app.js'
import { signTestToken } from '../support/test-auth.js'
import { storeCatalogImage } from '../support/catalog.js'

async function setup() {
  const app = await createTestApp()
  const prisma = app.get(PrismaService)
  const server = app.getHttpServer()
  const user = await createConsentedActor(prisma)
  const otherUser = await createConsentedActor(prisma)
  return {
    prisma,
    server,
    user,
    otherUser,
    favorites: createRecipeMarksClient(
      server,
      user,
      RECIPE_MARK_PATHS.favorite,
    ),
    disliked: createRecipeMarksClient(server, user, RECIPE_MARK_PATHS.disliked),
    otherFavorites: createRecipeMarksClient(
      server,
      otherUser,
      RECIPE_MARK_PATHS.favorite,
    ),
    otherDisliked: createRecipeMarksClient(
      server,
      otherUser,
      RECIPE_MARK_PATHS.disliked,
    ),
  }
}

function countMarks(
  prisma: PrismaService,
  kind: 'favorite' | 'disliked',
  accountId: string,
) {
  const where = { accountId }
  return kind === 'favorite'
    ? prisma.favoriteRecipe.count({ where })
    : prisma.dislikedRecipe.count({ where })
}

describe.each([
  ['favorites', 'favorite', 'disliked'],
  ['disliked recipes', 'disliked', 'favorite'],
] as const)('%s', (_name, kind, oppositeKind) => {
  async function clients() {
    const context = await setup()
    return {
      ...context,
      own: context[kind === 'favorite' ? 'favorites' : 'disliked'],
      opposite: context[oppositeKind === 'favorite' ? 'favorites' : 'disliked'],
    }
  }

  test('adds a recipe and returns the card of its published version', async () => {
    const { prisma, own } = await clients()
    const version = await publishedRecipeVersion(prisma)

    const response = await own.add(version.recipeId)

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      recipeId: version.recipeId,
      recipeVersionId: version.id,
      title: 'Test dish',
      summary: 'A test dish',
      mealType: 'DINNER',
      totalMinutes: 25,
      activeMinutes: 10,
      isVegetarian: false,
      isVegan: false,
    })
    expect(typeof response.body.markedAt).toBe('string')
  })

  test('shows the pictures of the published version on the card', async () => {
    const { prisma, own } = await clients()
    const version = await publishedRecipeVersion(prisma)
    const image = await storeCatalogImage(prisma, {
      recipeVersionId: version.id,
    })

    const response = await own.add(version.recipeId)
    const list = await own.list()

    expect(response.body.images).toEqual([image])
    expect(
      list.body.items.find(
        ({ recipeId }: { recipeId: string }) => recipeId === version.recipeId,
      )?.images,
    ).toEqual([image])
  })

  test('adding twice changes nothing and keeps one row', async () => {
    const { prisma, user, own } = await clients()
    const version = await publishedRecipeVersion(prisma)

    const first = await own.add(version.recipeId)
    const second = await own.add(version.recipeId)

    expect(second.status).toBe(200)
    expect(second.body.markedAt).toBe(first.body.markedAt)
    const list = await own.list()
    expect(list.body.items).toHaveLength(1)
    expect(await countMarks(prisma, kind, user.accountId)).toBe(1)
  })

  test('removes a recipe and removing again or an unknown id is still 204', async () => {
    const { prisma, own } = await clients()
    const version = await publishedRecipeVersion(prisma)
    await own.add(version.recipeId)

    expect((await own.remove(version.recipeId)).status).toBe(204)
    expect((await own.remove(version.recipeId)).status).toBe(204)
    expect((await own.remove(randomUUID())).status).toBe(204)
    expect((await own.list()).body.items).toEqual([])
  })

  test('a malformed recipe id in the path is RECIPE_NOT_FOUND', async () => {
    const { own } = await clients()

    const response = await own.remove('not-a-uuid')

    expect(response.status).toBe(404)
    expect(response.body.code).toBe('RECIPE_NOT_FOUND')
  })

  test('refuses an unknown recipe, a recipe whose only version is retired', async () => {
    const { prisma, own } = await clients()
    const retired = await publishedRecipeVersion(prisma)
    await prisma.recipeVersion.update({
      where: { id: retired.id },
      data: {
        status: 'RETIRED',
        retiredAt: new Date(),
        retiredReason: 'SAFETY_DEFECT',
      },
    })

    for (const recipeId of [randomUUID(), retired.recipeId]) {
      const response = await own.add(recipeId)
      expect(response.status).toBe(404)
      expect(response.body.code).toBe('RECIPE_NOT_FOUND')
    }
  })

  test('refuses a component recipe', async () => {
    const { prisma, own } = await clients()
    const version = await publishedRecipeVersion(prisma)
    await prisma.recipe.update({
      where: { id: version.recipeId },
      data: { kind: 'COMPONENT' },
    })

    const response = await own.add(version.recipeId)

    expect(response.status).toBe(404)
  })

  test('validates the body strictly', async () => {
    const { own } = await clients()

    const response = await own.add('not-a-uuid')

    expect(response.status).toBe(422)
    expect(response.body.code).toBe('VALIDATION_FAILED')
  })

  test('switches atomically from the opposite list', async () => {
    const { prisma, own, opposite } = await clients()
    const version = await publishedRecipeVersion(prisma)
    await opposite.add(version.recipeId)

    const response = await own.add(version.recipeId)

    expect(response.status).toBe(200)
    expect((await opposite.list()).body.items).toEqual([])
    expect((await own.list()).body.items).toHaveLength(1)
  })

  test('concurrent opposite requests leave the recipe in one list only', async () => {
    const { prisma, own, opposite } = await clients()
    const version = await publishedRecipeVersion(prisma)

    const responses = await Promise.all(
      Array.from({ length: 6 }, (_unused, index) =>
        (index % 2 === 0 ? own : opposite).add(version.recipeId),
      ),
    )

    expect(responses.map(({ status }) => status)).toEqual(Array(6).fill(200))
    const inOwn = (await own.list()).body.items.length
    const inOpposite = (await opposite.list()).body.items.length
    expect(inOwn + inOpposite).toBe(1)
  })

  test('removes a mark after the recipe lost its published version', async () => {
    const { prisma, user, own } = await clients()
    const version = await publishedRecipeVersion(prisma)
    await own.add(version.recipeId)
    await prisma.recipeVersion.update({
      where: { id: version.id },
      data: {
        status: 'RETIRED',
        retiredAt: new Date(),
        retiredReason: 'SAFETY_DEFECT',
      },
    })
    expect((await own.list()).body.items).toEqual([])

    const response = await own.remove(version.recipeId)

    expect(response.status).toBe(204)
    expect(await countMarks(prisma, kind, user.accountId)).toBe(0)
  })

  test('keeps the lists of accounts apart', async () => {
    const { prisma, own, otherFavorites } = await clients()
    const version = await publishedRecipeVersion(prisma)
    await otherFavorites.add(version.recipeId)

    expect((await own.list()).body.items).toEqual([])
    expect((await own.remove(version.recipeId)).status).toBe(204)
    expect((await otherFavorites.list()).body.items).toHaveLength(1)
  })

  test('switching leaves the other account marks alone', async () => {
    const { prisma, server, own, opposite, otherUser } = await clients()
    const version = await publishedRecipeVersion(prisma)
    const otherAccountOpposite = createRecipeMarksClient(
      server,
      otherUser,
      RECIPE_MARK_PATHS[oppositeKind],
    )
    await otherAccountOpposite.add(version.recipeId)

    await opposite.add(version.recipeId)
    await own.add(version.recipeId)

    expect((await otherAccountOpposite.list()).body.items).toHaveLength(1)
  })

  test('lists newest first with a cursor and hides recipes without a published version', async () => {
    const { prisma, own } = await clients()
    const first = await publishedRecipeVersion(prisma)
    const second = await publishedRecipeVersion(prisma)
    const third = await publishedRecipeVersion(prisma)
    for (const { recipeId } of [first, second, third]) {
      await own.add(recipeId)
    }
    await prisma.recipeVersion.update({
      where: { id: second.id },
      data: {
        status: 'RETIRED',
        retiredAt: new Date(),
        retiredReason: 'SAFETY_DEFECT',
      },
    })

    const recipeIds = (response: { body: { items: { recipeId: string }[] } }) =>
      response.body.items.map(({ recipeId }) => recipeId)
    const page = await own.list('?limit=1')
    expect(recipeIds(page)).toEqual([third.recipeId])
    expect(page.body.nextCursor).not.toBeNull()
    const next = await own.list(`?limit=2&cursor=${page.body.nextCursor}`)
    expect(recipeIds(next)).toEqual([first.recipeId])
    expect(next.body.nextCursor).toBeNull()
  })

  test('rejects a bad limit or cursor', async () => {
    const { own } = await clients()

    expect((await own.list('?limit=0')).status).toBe(422)
    expect((await own.list('?limit=101')).status).toBe(422)
    expect((await own.list('?cursor=abc')).status).toBe(422)
  })

  test('requires a signed in account', async () => {
    const { server } = await clients()
    const anonymous = createRecipeMarksClient(
      server,
      { authorization: '' },
      RECIPE_MARK_PATHS[kind],
    )

    expect((await anonymous.list()).status).toBe(401)
  })
})

describe.each(['favorite', 'disliked'] as const)(
  'consent guard of %s',
  (kind) => {
    test('answers 403 CONSENT_REQUIRED before consent is recorded', async () => {
      const { prisma, server } = await setup()
      const account = await createAccount(prisma)
      const token = await signTestToken({
        subject: account.externalAuthSubject,
      })
      const client = createRecipeMarksClient(
        server,
        { authorization: `Bearer ${token}` },
        RECIPE_MARK_PATHS[kind],
      )

      const response = await client.list()

      expect(response.status).toBe(403)
      expect(response.body.code).toBe('CONSENT_REQUIRED')
    })
  },
)

describe('database guard', () => {
  test('refuses to put a recipe in both lists even with direct writes', async () => {
    const { prisma, user } = await setup()
    const version = await publishedRecipeVersion(prisma)
    await prisma.favoriteRecipe.create({
      data: { accountId: user.accountId, recipeId: version.recipeId },
    })

    await expect(
      prisma.dislikedRecipe.create({
        data: { accountId: user.accountId, recipeId: version.recipeId },
      }),
    ).rejects.toThrow(/favorite and not for me at the same time/)
  })

  test('concurrent direct writes to both tables leave one row', async () => {
    const { prisma, user } = await setup()
    const versions = await Promise.all(
      Array.from({ length: 8 }, () => publishedRecipeVersion(prisma)),
    )

    for (const { recipeId } of versions) {
      const data = { accountId: user.accountId, recipeId }
      const results = await Promise.allSettled([
        prisma.favoriteRecipe.create({ data }),
        prisma.dislikedRecipe.create({ data }),
      ])
      expect(
        results.filter(({ status }) => status === 'fulfilled'),
      ).toHaveLength(1)
    }

    const favorites = await prisma.favoriteRecipe.count({
      where: { accountId: user.accountId },
    })
    const dislikes = await prisma.dislikedRecipe.count({
      where: { accountId: user.accountId },
    })
    expect(favorites + dislikes).toBe(versions.length)
  })

  test('refuses a recipe without a published version', async () => {
    const { prisma, user } = await setup()
    const recipe = await prisma.recipe.create({
      data: { slug: `draft-${randomUUID()}`, kind: 'DISH' },
    })

    await expect(
      prisma.favoriteRecipe.create({
        data: { accountId: user.accountId, recipeId: recipe.id },
      }),
    ).rejects.toThrow(/needs a dish with a published version/)
  })

  test('refuses to move a mark to another recipe or account', async () => {
    const { prisma, user, otherUser } = await setup()
    const first = await publishedRecipeVersion(prisma)
    const second = await publishedRecipeVersion(prisma)
    const mark = await prisma.favoriteRecipe.create({
      data: { accountId: user.accountId, recipeId: first.recipeId },
    })

    await expect(
      prisma.favoriteRecipe.update({
        where: { id: mark.id },
        data: { recipeId: second.recipeId },
      }),
    ).rejects.toThrow(/identity of a recipe mark cannot change/)
    await expect(
      prisma.favoriteRecipe.update({
        where: { id: mark.id },
        data: { accountId: otherUser.accountId },
      }),
    ).rejects.toThrow(/identity of a recipe mark cannot change/)
  })

  test('deleting an account removes its marks', async () => {
    const { prisma, user } = await setup()
    const version = await publishedRecipeVersion(prisma)
    await prisma.favoriteRecipe.create({
      data: { accountId: user.accountId, recipeId: version.recipeId },
    })

    await prisma.account.delete({ where: { id: user.accountId } })

    expect(
      await prisma.favoriteRecipe.count({
        where: { accountId: user.accountId },
      }),
    ).toBe(0)
  })
})

describe('GET /favorites/ids', () => {
  test('lists the favorite recipe ids of the account only, oldest first', async () => {
    const { prisma, server, favorites, disliked, otherFavorites } =
      await setup()
    const first = await publishedRecipeVersion(prisma)
    const second = await publishedRecipeVersion(prisma)
    const notForMe = await publishedRecipeVersion(prisma)
    const othersOnly = await publishedRecipeVersion(prisma)
    await favorites.add(first.recipeId)
    await favorites.add(second.recipeId)
    await disliked.add(notForMe.recipeId)
    await otherFavorites.add(othersOnly.recipeId)

    const own = await favorites.ids()
    const anonymous = await request(server).get('/api/v1/favorites/ids')

    expect(own.status).toBe(200)
    expect(own.body).toEqual({
      recipeIds: [first.recipeId, second.recipeId],
    })
    expect((await otherFavorites.ids()).body).toEqual({
      recipeIds: [othersOnly.recipeId],
    })
    expect(anonymous.status).toBe(401)
  })
})

describe('GET /disliked-recipes/ids', () => {
  test('lists the Not For Me recipe ids of the account only, oldest first', async () => {
    const { prisma, server, favorites, disliked, otherDisliked } = await setup()
    const first = await publishedRecipeVersion(prisma)
    const second = await publishedRecipeVersion(prisma)
    const favorite = await publishedRecipeVersion(prisma)
    const othersOnly = await publishedRecipeVersion(prisma)
    await disliked.add(first.recipeId)
    await disliked.add(second.recipeId)
    await favorites.add(favorite.recipeId)
    await otherDisliked.add(othersOnly.recipeId)

    const own = await disliked.ids()
    const anonymous = await request(server).get('/api/v1/disliked-recipes/ids')

    expect(own.status).toBe(200)
    expect(own.body).toEqual({
      recipeIds: [first.recipeId, second.recipeId],
    })
    expect((await otherDisliked.ids()).body).toEqual({
      recipeIds: [othersOnly.recipeId],
    })
    expect(anonymous.status).toBe(401)
  })

  test('drops a recipe that moves to the favorites', async () => {
    const { prisma, favorites, disliked } = await setup()
    const recipe = await publishedRecipeVersion(prisma)
    await disliked.add(recipe.recipeId)

    await favorites.add(recipe.recipeId)

    expect((await disliked.ids()).body).toEqual({ recipeIds: [] })
    expect((await favorites.ids()).body).toEqual({
      recipeIds: [recipe.recipeId],
    })
  })
})

import type { ProductConfirmation } from '@kitchensaver/nutrition'
import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { CATALOG_IMAGE_SELECT } from '../catalog-images/constants.js'
import { toCatalogImages } from '../catalog-images/image-urls.js'
import type { Env } from '../config/env.js'
import type { Prisma } from '../generated/prisma/client.js'
import { PeopleService } from '../people/people.service.js'
import { PrismaService } from '../prisma/prisma.service.js'
import { foodNotFound } from '../catalog/catalog.errors.js'
import { PLANNING_LANGUAGE } from '../catalog/constants.js'
import { USABLE_FOOD_STATUSES } from './constants.js'
import { toConfirmableFoods } from './confirmable-foods.js'
import type { ConfirmProductRequest } from './product-confirmations.dto.js'
import { foodNotConfirmable } from './product-confirmations.errors.js'
import { allergensWith } from './declarations.js'
import { toProductConfirmation } from './product-confirmations.presenter.js'

const CONFIRMATION_IMAGES = {
  foodItem: { select: { images: CATALOG_IMAGE_SELECT } },
} as const satisfies Prisma.ProductConfirmationInclude

type ConfirmationRow = Prisma.ProductConfirmationGetPayload<{
  include: typeof CONFIRMATION_IMAGES
}>

@Injectable()
export class ProductConfirmationsService {
  private readonly imageBaseUrl: string | undefined

  constructor(
    private readonly prisma: PrismaService,
    private readonly people: PeopleService,
    config: ConfigService<Env, true>,
  ) {
    this.imageBaseUrl = config.get('CATALOG_IMAGE_BASE_URL', { infer: true })
  }

  private present(row: ConfirmationRow) {
    return toProductConfirmation(
      row,
      toCatalogImages(row.foodItem.images, this.imageBaseUrl),
    )
  }

  async list(accountId: string) {
    const rows = await this.prisma.productConfirmation.findMany({
      where: { accountId },
      orderBy: { foodKey: 'asc' },
      include: CONFIRMATION_IMAGES,
    })
    return { items: rows.map((row) => this.present(row)) }
  }

  async listConfirmableFoods() {
    const lines = await this.prisma.recipeIngredient.findMany({
      where: {
        recipeVersion: { status: 'PUBLISHED', recipe: { kind: 'DISH' } },
        foodItem: {
          allergenKnowledge: 'UNKNOWN',
          unknownReason: 'BRAND_DEPENDENT',
        },
      },
      select: { recipeVersionId: true, foodKey: true, foodRevision: true },
    })
    const latestRevisions = await this.prisma.foodItem.findMany({
      where: {
        foodKey: { in: [...new Set(lines.map(({ foodKey }) => foodKey))] },
        status: { in: USABLE_FOOD_STATUSES },
      },
      orderBy: [{ foodKey: 'asc' }, { revision: 'desc' }],
      distinct: ['foodKey'],
      select: {
        foodKey: true,
        revision: true,
        images: CATALOG_IMAGE_SELECT,
        food: {
          select: {
            aliases: {
              where: { language: PLANNING_LANGUAGE },
              orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
              take: 1,
              select: { term: true },
            },
          },
        },
      },
    })
    const confirmable = latestRevisions.map(
      ({ foodKey, revision, food, images }) => ({
        foodKey,
        revision,
        name: food.aliases[0]?.term ?? foodKey,
        images: toCatalogImages(images, this.imageBaseUrl),
      }),
    )
    return { items: toConfirmableFoods(lines, confirmable) }
  }

  async findAll(
    { productConfirmation }: Prisma.TransactionClient,
    accountId: string,
  ): Promise<ProductConfirmation[]> {
    const rows = await productConfirmation.findMany({ where: { accountId } })
    return rows.map(
      ({
        foodKey,
        foodRevision,
        allergens,
        mayContain,
        ingredientsText,
        confirmedAt,
      }) => ({
        foodKey,
        foodRevision,
        allergens,
        mayContain,
        ingredientsText,
        confirmedAt,
      }),
    )
  }

  confirm(
    accountId: string,
    {
      foodKey,
      productName,
      barcode,
      ingredientsText,
      declarations,
    }: ConfirmProductRequest,
  ) {
    return this.people.withAccountLock(accountId, async (tx) => {
      const food = await tx.foodItem.findFirst({
        where: { foodKey, status: { in: USABLE_FOOD_STATUSES } },
        orderBy: { revision: 'desc' },
        select: {
          revision: true,
          allergenKnowledge: true,
          unknownReason: true,
        },
      })
      if (!food) throw foodNotFound()
      if (
        food.allergenKnowledge !== 'UNKNOWN' ||
        food.unknownReason !== 'BRAND_DEPENDENT'
      ) {
        throw foodNotConfirmable()
      }
      const values = {
        foodRevision: food.revision,
        confirmedAt: new Date(),
        productName,
        barcode,
        allergens: allergensWith(declarations, 'CONTAINS'),
        mayContain: allergensWith(declarations, 'MAY_CONTAIN'),
        ingredientsText,
      }
      const row = await tx.productConfirmation.upsert({
        where: { accountId_foodKey: { accountId, foodKey } },
        create: { accountId, foodKey, ...values },
        update: values,
        include: CONFIRMATION_IMAGES,
      })
      return this.present(row)
    })
  }

  async remove(accountId: string, foodKey: string) {
    await this.people.withAccountLock(accountId, ({ productConfirmation }) =>
      productConfirmation.deleteMany({ where: { accountId, foodKey } }),
    )
  }
}

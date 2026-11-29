import { normalizeName } from '@kitchensaver/nutrition'

import type { Prisma, PrismaClient } from '../generated/prisma/client.js'
import type { FoodRecord } from './food-record.schema.js'

const IMPORT_TIMEOUT_MILLISECONDS = 120_000

export interface FoodImportReport {
  created: string[]
  updated: string[]
  unchanged: string[]
  conflicts: { key: string; revision: number; status: string }[]
}

function sourceDescriptionOf({ source, estimate }: FoodRecord) {
  if (!estimate) return source.description
  return `Estimate from a similar product (${estimate.method}). ${estimate.reason} Basis record: ${estimate.basisDescription}`
}

function derivationOf(
  { estimate, source }: FoodRecord,
  derivation: string | null,
) {
  if (!estimate) return derivation
  const prefix = `Estimate from the similar product FDC ${source.fdcId}`
  return derivation ? `${prefix}; ${derivation}` : prefix
}

export function toFoodItemColumns(record: FoodRecord) {
  const { nutrients, source, allergenMetadata, gluten } = record
  const known = allergenMetadata.status === 'KNOWN' ? allergenMetadata : null
  const unknown =
    allergenMetadata.status === 'UNKNOWN' ? allergenMetadata : null
  return {
    form: record.form,
    foodGroup: record.foodGroup,
    kcalPer100g: nutrients.energyKcal.amount,
    kcalDerivation: derivationOf(record, nutrients.energyKcal.derivation),
    kcalSamples: nutrients.energyKcal.samples,
    proteinGPer100g: nutrients.proteinG.amount,
    proteinDerivation: derivationOf(record, nutrients.proteinG.derivation),
    proteinSamples: nutrients.proteinG.samples,
    fatGPer100g: nutrients.fatG.amount,
    fatDerivation: derivationOf(record, nutrients.fatG.derivation),
    fatSamples: nutrients.fatG.samples,
    carbsGPer100g: nutrients.carbsG.amount,
    carbsDerivation: derivationOf(record, nutrients.carbsG.derivation),
    carbsSamples: nutrients.carbsG.samples,
    sourceKind: 'USDA_FDC',
    sourceExternalId: String(source.fdcId),
    sourceDataType: source.dataType,
    sourceRelease: source.release,
    sourceDescription: sourceDescriptionOf(record),
    sourceRetrievedAt: new Date(source.retrievedAt),
    sourceUrl: source.retrievedFrom,
    allergenKnowledge: allergenMetadata.status,
    allergenEvidence: known ? known.evidence : null,
    unknownReason: unknown ? unknown.reason : null,
    allergens: known ? known.allergens : [],
    mayContain: known ? known.mayContain : [],
    otherAllergenLabels: known ? known.otherAllergenLabels : [],
    possibleAllergens: unknown ? unknown.possibleAllergens : [],
    glutenStatus: gluten.status,
    glutenSources: [],
    densityGPerMl: record.densityGPerMl,
  } satisfies Omit<
    Prisma.FoodItemUncheckedCreateInput,
    'foodKey' | 'revision' | 'status'
  >
}

function toUnitWeights({ key, revision, unitWeights }: FoodRecord) {
  return unitWeights.map(({ unit, gramsPerUnit, source }) => ({
    foodKey: key,
    foodRevision: revision,
    unit,
    gramsPerUnit,
    approximate: false,
    source,
    status: 'CONFIRMED' as const,
  }))
}

function atColumnScale(value: number | null) {
  return value === null
    ? null
    : Math.round((value + Number.EPSILON) * 1000) / 1000
}

function canonicalJson(value: unknown) {
  return JSON.stringify(value, (_key, nested: unknown) =>
    nested !== null && typeof nested === 'object' && !Array.isArray(nested)
      ? Object.fromEntries(
          Object.entries(nested).sort(([first], [second]) =>
            first.localeCompare(second),
          ),
        )
      : nested,
  )
}

function comparable(record: FoodRecord) {
  const { sourceRetrievedAt, ...columns } = toFoodItemColumns(record)
  return canonicalJson({
    columns: {
      ...columns,
      kcalPer100g: atColumnScale(columns.kcalPer100g),
      proteinGPer100g: atColumnScale(columns.proteinGPer100g),
      fatGPer100g: atColumnScale(columns.fatGPer100g),
      carbsGPer100g: atColumnScale(columns.carbsGPer100g),
      densityGPerMl: atColumnScale(columns.densityGPerMl),
      sourceRetrievedAt: sourceRetrievedAt.toISOString(),
    },
    unitWeights: toUnitWeights(record)
      .map(
        ({ unit, gramsPerUnit }) =>
          [unit, atColumnScale(gramsPerUnit)] as const,
      )
      .sort(([first], [second]) => first.localeCompare(second)),
  })
}

export async function importFoods(
  prisma: PrismaClient,
  records: readonly FoodRecord[],
): Promise<FoodImportReport> {
  return prisma.$transaction(
    async (transaction) => {
      const report: FoodImportReport = {
        created: [],
        updated: [],
        unchanged: [],
        conflicts: [],
      }
      for (const record of records) {
        const { key, revision } = record
        await transaction.food.upsert({
          where: { key },
          create: { key },
          update: {},
        })
        const existing = await transaction.foodItem.findUnique({
          where: { foodKey_revision: { foodKey: key, revision } },
        })
        const columns = toFoodItemColumns(record)
        if (!existing) {
          await transaction.foodItem.create({
            data: { foodKey: key, revision, status: 'DRAFT', ...columns },
          })
          await transaction.foodUnitWeight.createMany({
            data: toUnitWeights(record),
          })
          report.created.push(key)
        } else {
          const stored = await storedComparable(transaction, record)
          if (stored === comparable(record)) {
            report.unchanged.push(key)
          } else if (existing.status !== 'DRAFT') {
            report.conflicts.push({ key, revision, status: existing.status })
          } else {
            await transaction.foodItem.update({
              where: { foodKey_revision: { foodKey: key, revision } },
              data: columns,
            })
            await transaction.foodUnitWeight.deleteMany({
              where: { foodKey: key, foodRevision: revision },
            })
            await transaction.foodUnitWeight.createMany({
              data: toUnitWeights(record),
            })
            report.updated.push(key)
          }
        }
        await transaction.foodAlias.upsert({
          where: {
            language_normalizedKey_foodKey: {
              language: 'en',
              normalizedKey: normalizeName(record.name.en),
              foodKey: key,
            },
          },
          create: {
            foodKey: key,
            language: 'en',
            term: record.name.en,
            normalizedKey: normalizeName(record.name.en),
          },
          update: {},
        })
      }
      return report
    },
    { timeout: IMPORT_TIMEOUT_MILLISECONDS },
  )
}

async function storedComparable(
  transaction: Prisma.TransactionClient,
  record: FoodRecord,
) {
  const { key, revision } = record
  const row = await transaction.foodItem.findUniqueOrThrow({
    where: { foodKey_revision: { foodKey: key, revision } },
    include: { unitWeights: true },
  })
  const {
    foodKey: _foodKey,
    revision: _revision,
    status: _status,
    reviewedBy: _reviewedBy,
    reviewedAt: _reviewedAt,
    retiredAt: _retiredAt,
    retiredReason: _retiredReason,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    unitWeights,
    ...columns
  } = row
  return canonicalJson({
    columns: {
      ...columns,
      kcalPer100g: toNumber(columns.kcalPer100g),
      proteinGPer100g: toNumber(columns.proteinGPer100g),
      fatGPer100g: toNumber(columns.fatGPer100g),
      carbsGPer100g: toNumber(columns.carbsGPer100g),
      densityGPerMl: toNumber(columns.densityGPerMl),
      sourceRetrievedAt: columns.sourceRetrievedAt.toISOString(),
    },
    unitWeights: unitWeights
      .map(({ unit, gramsPerUnit }) => [unit, toNumber(gramsPerUnit)] as const)
      .sort(([first], [second]) => first.localeCompare(second)),
  })
}

function toNumber(value: { toNumber(): number } | null) {
  return value === null ? null : value.toNumber()
}

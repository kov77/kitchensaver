import { normalizeName } from '@kitchensaver/nutrition'

import { Prisma, type PrismaClient } from '../generated/prisma/client.js'
import { ESTIMATE_SOURCE_PREFIX } from './constants.js'
import type { FoodRecord } from './food-record.schema.js'
import { sourceColumnsOf, sourceDetailsOf } from './food-source.js'

const IMPORT_TIMEOUT_MILLISECONDS = 120_000

export interface FoodImportOptions {
  updateDrafts?: boolean
}

export interface FoodImportReport {
  created: string[]
  updated: string[]
  unchanged: string[]
  changedDrafts: { key: string; revision: number; fields: string[] }[]
  conflicts: { key: string; revision: number; status: string }[]
}

function sourceDescriptionOf(record: FoodRecord) {
  const { estimate, selectionNote } = record
  if (estimate) {
    return `${ESTIMATE_SOURCE_PREFIX} (${estimate.method}). ${estimate.reason} Basis record: ${estimate.basisDescription}`
  }
  const details = sourceDetailsOf(record)
  return selectionNote
    ? `${details}. Selection note: ${selectionNote}`
    : details
}

function derivationOf(
  { estimate, source }: FoodRecord,
  derivation: string | null,
) {
  if (!estimate || source.kind !== 'USDA_FDC') return derivation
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
    ...sourceColumnsOf(record),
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
    : new Prisma.Decimal(value).toDecimalPlaces(3).toNumber()
}

function canonicalJson(value: unknown) {
  return JSON.stringify(value, (_key, nested: unknown) =>
    nested !== null && typeof nested === 'object' && !Array.isArray(nested)
      ? Object.fromEntries(
          Object.entries(nested).sort(([first], [second]) =>
            first < second ? -1 : first > second ? 1 : 0,
          ),
        )
      : nested,
  )
}

interface Comparable {
  columns: Record<string, unknown>
  unitWeights: (readonly [string, number | null])[]
}

function sortedUnitWeights(
  weights: readonly (readonly [string, number | null])[],
) {
  return [...weights].sort(([first], [second]) =>
    first < second ? -1 : first > second ? 1 : 0,
  )
}

function comparable(record: FoodRecord): Comparable {
  const { sourceRetrievedAt, ...columns } = toFoodItemColumns(record)
  return {
    columns: {
      ...columns,
      kcalPer100g: atColumnScale(columns.kcalPer100g),
      proteinGPer100g: atColumnScale(columns.proteinGPer100g),
      fatGPer100g: atColumnScale(columns.fatGPer100g),
      carbsGPer100g: atColumnScale(columns.carbsGPer100g),
      densityGPerMl: atColumnScale(columns.densityGPerMl),
      sourceRetrievedAt: sourceRetrievedAt.toISOString(),
    },
    unitWeights: sortedUnitWeights(
      toUnitWeights(record).map(
        ({ unit, gramsPerUnit }) =>
          [unit, atColumnScale(gramsPerUnit)] as const,
      ),
    ),
  }
}

function differingFields(stored: Comparable, wanted: Comparable) {
  const fields = Object.keys(wanted.columns).filter(
    (name) =>
      canonicalJson(stored.columns[name]) !==
      canonicalJson(wanted.columns[name]),
  )
  if (canonicalJson(stored.unitWeights) !== canonicalJson(wanted.unitWeights)) {
    fields.push('unitWeights')
  }
  return fields
}

type StoredFoodItem = Prisma.FoodItemGetPayload<{
  include: { unitWeights: true }
}>

function idOf({ key, revision }: { key: string; revision: number }) {
  return `${key}#${revision}`
}

export async function importFoods(
  prisma: PrismaClient,
  records: readonly FoodRecord[],
  { updateDrafts = false }: FoodImportOptions = {},
): Promise<FoodImportReport> {
  return prisma.$transaction(
    async (transaction) => {
      const report: FoodImportReport = {
        created: [],
        updated: [],
        unchanged: [],
        changedDrafts: [],
        conflicts: [],
      }
      const stored = new Map(
        (
          await transaction.foodItem.findMany({
            where: {
              OR: records.map(({ key, revision }) => ({
                foodKey: key,
                revision,
              })),
            },
            include: { unitWeights: true },
          })
        ).map((item) => [
          idOf({ key: item.foodKey, revision: item.revision }),
          item,
        ]),
      )
      await transaction.food.createMany({
        data: records.map(({ key }) => ({ key })),
        skipDuplicates: true,
      })
      const created: FoodRecord[] = []
      const aliased: FoodRecord[] = []
      for (const record of records) {
        const { key, revision } = record
        const existing = stored.get(idOf(record))
        if (!existing) {
          created.push(record)
          aliased.push(record)
          continue
        }
        const fields = differingFields(
          storedComparable(existing, record),
          comparable(record),
        )
        if (fields.length === 0) {
          report.unchanged.push(key)
        } else if (existing.status !== 'DRAFT') {
          report.conflicts.push({ key, revision, status: existing.status })
          continue
        } else if (!updateDrafts) {
          report.changedDrafts.push({ key, revision, fields })
        } else {
          await transaction.foodItem.update({
            where: { foodKey_revision: { foodKey: key, revision } },
            data: toFoodItemColumns(record),
          })
          await transaction.foodUnitWeight.deleteMany({
            where: { foodKey: key, foodRevision: revision },
          })
          await transaction.foodUnitWeight.createMany({
            data: toUnitWeights(record),
          })
          report.updated.push(key)
        }
        aliased.push(record)
      }
      await transaction.foodItem.createMany({
        data: created.map((record) => ({
          foodKey: record.key,
          revision: record.revision,
          status: 'DRAFT' as const,
          ...toFoodItemColumns(record),
        })),
      })
      await transaction.foodUnitWeight.createMany({
        data: created.flatMap(toUnitWeights),
      })
      report.created.push(...created.map(({ key }) => key))
      await transaction.foodAlias.createMany({
        data: aliased.map(({ key, name }) => ({
          foodKey: key,
          language: 'en',
          term: name.en,
          normalizedKey: normalizeName(name.en),
        })),
        skipDuplicates: true,
      })
      return report
    },
    { timeout: IMPORT_TIMEOUT_MILLISECONDS },
  )
}

function storedComparable(row: StoredFoodItem, record: FoodRecord): Comparable {
  const { unitWeights, ...stored } = row
  const wanted = Object.keys(toFoodItemColumns(record))
  const picked = Object.fromEntries(
    Object.entries(stored).filter(([name]) => wanted.includes(name)),
  )
  return {
    columns: {
      ...picked,
      kcalPer100g: toNumber(stored.kcalPer100g),
      proteinGPer100g: toNumber(stored.proteinGPer100g),
      fatGPer100g: toNumber(stored.fatGPer100g),
      carbsGPer100g: toNumber(stored.carbsGPer100g),
      densityGPerMl: toNumber(stored.densityGPerMl),
      sourceRetrievedAt: stored.sourceRetrievedAt.toISOString(),
    },
    unitWeights: sortedUnitWeights(
      unitWeights.map(
        ({ unit, gramsPerUnit }) => [unit, toNumber(gramsPerUnit)] as const,
      ),
    ),
  }
}

function toNumber(value: { toNumber(): number } | null) {
  return value === null ? null : value.toNumber()
}

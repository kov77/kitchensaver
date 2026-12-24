import { useState } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePlanReplacements } from '@/api/queries/usePlanReplacements'
import { useSelectMenu } from '@/api/queries/useSelectMenu'
import type { MenuSlot, PlanMeal } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { CatalogImage } from '@/components/atoms/CatalogImage'
import { Checkbox } from '@/components/atoms/Checkbox'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { BottomSheet } from '@/components/molecules/BottomSheet'
import { FormMessage } from '@/components/molecules/FormMessage'
import { LoadFailure } from '@/components/molecules/LoadFailure'
import { SCENARIO } from '@/core/constants'
import { startScenario } from '@/core/scenarioTimings'
import { showToast } from '@/core/toast/toastStore'
import { useScenarioReady } from '@/core/useScenarioReady'
import { formatDisplayDay, parseIsoDate } from '@/utils/dates'
import { getErrorMessage, isRevisionConflictError } from '@/utils/errors'
import { toggleInSet } from '@/utils/sets'

import { CandidateWarnings } from './CandidateWarnings'
import {
  MAX_EXCLUDED_CANDIDATES_PER_SLOT,
  MEAL_LABEL_KEYS,
  UNFILLED_REASON_LABEL_KEYS,
} from './constants'
import { styles } from './ReplacementsSheet.styles'
import { toChoiceKey, toSlotKey } from './utils'

type SlotRef = Pick<MenuSlot, 'mealDate' | 'mealType'>

type ReplacementsSheetProps = {
  planId: string
  revision: number
  title: string
  targets: readonly SlotRef[]
  meals: readonly PlanMeal[]
  onPlanChanged: () => void
  onApplied: (slots: readonly SlotRef[]) => void
  onClose: () => void
}

export function ReplacementsSheet({
  planId,
  revision,
  title,
  targets,
  meals,
  onPlanChanged,
  onApplied,
  onClose,
}: ReplacementsSheetProps) {
  const { t } = useTranslation('plan')
  const [excludedBySlot, setExcludedBySlot] = useState<
    Readonly<Record<string, readonly string[]>>
  >({})
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set())
  const selectMenu = useSelectMenu()
  const previewRevision =
    selectMenu.isPending || selectMenu.isSuccess
      ? selectMenu.variables.body.revision
      : revision
  const { data, error, isFetching, refetch } = usePlanReplacements(planId, {
    revision: previewRevision,
    targetSlots: targets.map((slot) => ({
      ...slot,
      excludedCandidateIds: [...(excludedBySlot[toSlotKey(slot)] ?? [])],
    })),
  })
  useScenarioReady(data !== undefined, [SCENARIO.PLAN_REPLACE])
  const recipesById = new Map(
    (data?.recipes ?? []).map((recipe) => [recipe.recipeVersionId, recipe]),
  )
  const currentByKey = new Map(meals.map((meal) => [toSlotKey(meal), meal]))
  const changes = (data?.slots ?? []).flatMap((slot) =>
    slot.status === 'FILLED' ? [slot] : [],
  )
  const chosen = changes.filter((change) => !skipped.has(toChoiceKey(change)))

  const showOthers = () => {
    startScenario(SCENARIO.PLAN_REPLACE)
    setExcludedBySlot((previous) =>
      Object.fromEntries([
        ...Object.entries(previous),
        ...changes.map((change) => {
          const key = toSlotKey(change)
          return [
            key,
            [...(previous[key] ?? []), change.candidateId].slice(
              -MAX_EXCLUDED_CANDIDATES_PER_SLOT,
            ),
          ]
        }),
      ]),
    )
  }

  const apply = () => {
    if (!data) return
    selectMenu.mutate(
      {
        planId,
        body: {
          revision: data.revision,
          meals: chosen.map(({ mealDate, mealType, candidateId }) => ({
            mealDate,
            mealType,
            candidateId,
          })),
        },
      },
      {
        onSuccess: () => {
          showToast({ message: t('replace-applied') })
          onApplied(chosen)
        },
        onError: (applyError) => {
          if (isRevisionConflictError(applyError)) onPlanChanged()
        },
      },
    )
  }

  return (
    <BottomSheet
      title={title}
      closeLabel={t('swap-close')}
      isBusy={selectMenu.isPending}
      onClose={onClose}
      footer={
        <>
          {selectMenu.error ? (
            <FormMessage message={getErrorMessage(selectMenu.error)} />
          ) : null}
          <Button
            title={t('replace-apply', { count: chosen.length })}
            isDisabled={chosen.length === 0 || isFetching}
            isLoading={selectMenu.isPending}
            onPress={apply}
          />
          <Button
            title={t('replace-others')}
            variant="secondary"
            isDisabled={
              changes.length === 0 || isFetching || selectMenu.isPending
            }
            onPress={showOthers}
          />
        </>
      }
    >
      {!data && error ? (
        <LoadFailure
          message={getErrorMessage(error)}
          retryLabel={t('retry')}
          isRetrying={isFetching}
          onRetry={() => {
            if (isRevisionConflictError(error)) {
              onPlanChanged()
              return
            }
            void refetch()
          }}
        />
      ) : null}
      {!data && !error ? <Spinner /> : null}
      {data ? (
        <View style={styles.list}>
          {data.slots.map((slot) => {
            const key = toSlotKey(slot)
            const place = `${formatDisplayDay(parseIsoDate(slot.mealDate))} · ${t(MEAL_LABEL_KEYS[slot.mealType])}`
            const current = currentByKey.get(key)?.recipe.title
            if (slot.status === 'UNFILLED') {
              return (
                <View key={key} style={styles.slot}>
                  <Text variant="label" color="textMuted">
                    {place}
                  </Text>
                  <Text variant="subtitle" color="textMuted">
                    {t(UNFILLED_REASON_LABEL_KEYS[slot.reason])}
                  </Text>
                  {current ? (
                    <Text variant="subtitle">
                      {t('replace-kept', { title: current })}
                    </Text>
                  ) : null}
                </View>
              )
            }
            const proposed = recipesById.get(slot.candidateId)
            const currentTitle = current ?? t('replace-nothing')
            return (
              <View key={key} style={[styles.slot, styles.card]}>
                <Checkbox
                  label={t('replace-change', {
                    place,
                    current: currentTitle,
                    proposed: proposed?.title ?? '',
                  })}
                  isChecked={!skipped.has(toChoiceKey(slot))}
                  onChange={() =>
                    setSkipped((previous) =>
                      toggleInSet(previous, toChoiceKey(slot)),
                    )
                  }
                >
                  <CatalogImage images={proposed?.images ?? []} size="dish" />
                  <View style={styles.text}>
                    <Text variant="label" color="textMuted">
                      {place}
                    </Text>
                    <Text variant="button">{proposed?.title ?? ''}</Text>
                    <Text variant="subtitle" color="textMuted">
                      {t('replace-instead', { title: currentTitle })}
                    </Text>
                  </View>
                </Checkbox>
                <View style={styles.underText}>
                  <CandidateWarnings
                    portions={slot.portions}
                    warnings={slot.warnings}
                  />
                </View>
              </View>
            )
          })}
        </View>
      ) : null}
    </BottomSheet>
  )
}

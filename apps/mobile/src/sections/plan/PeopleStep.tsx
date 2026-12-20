import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePeople } from '@/api/queries/usePeople'
import type { PersonListItem } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { BackHeader } from '@/components/molecules/BackHeader'
import { FormCheckbox } from '@/components/molecules/FormCheckbox'
import { FormMessage } from '@/components/molecules/FormMessage'
import { FormStepperField } from '@/components/molecules/FormStepperField'
import { getErrorMessage } from '@/utils/errors'
import { useHardwareBack } from '@/utils/useHardwareBack'

import { MAX_EXTRA_PORTIONS, PLAN_STEP } from './constants'
import { ParticipantCard } from './ParticipantCard'
import { styles } from './PlanSteps.styles'
import { StepHeader } from './StepHeader'
import { peopleSchema, type PeopleValues } from './schemas'
import type { PeopleDraft } from './types'
import { toPeopleDraft } from './utils'

type PeopleFormProps = {
  people: PersonListItem[]
  initialPeople: PeopleDraft
  onNext: (people: PeopleDraft) => void
}

function PeopleForm({
  people,
  initialPeople: { participants, hasExtraPortions, extraPortions },
  onNext,
}: PeopleFormProps) {
  const { t } = useTranslation('plan')
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<PeopleValues>({
    resolver: zodResolver(peopleSchema),
    defaultValues: {
      people: people.map(({ id, planReadiness }) => ({
        personId: id,
        isSelected:
          planReadiness.ready && (participants[id]?.isSelected ?? false),
        kcal: participants[id]?.kcal ?? '',
      })),
      hasExtraPortions,
      extraPortions,
    },
  })
  const [isExtraOn, selections] = useWatch({
    control,
    name: ['hasExtraPortions', 'people'],
  })
  const hasSelection = selections.some(({ isSelected }) => isSelected)
  const selectionError = hasSelection
    ? undefined
    : (errors.people?.root?.message ?? errors.people?.message)

  const submit = handleSubmit((values) => onNext(toPeopleDraft(values)))

  return (
    <>
      {people.length === 0 ? (
        <Text variant="body" color="textMuted">
          {t('people-empty')}
        </Text>
      ) : null}
      <View style={styles.list}>
        {people.map((person, index) => (
          <ParticipantCard
            key={person.id}
            control={control}
            index={index}
            person={person}
          />
        ))}
      </View>
      {selectionError ? <FormMessage message={selectionError} /> : null}
      <FormCheckbox
        control={control}
        name="hasExtraPortions"
        label={t('extra-toggle')}
      />
      {isExtraOn ? (
        <>
          <FormStepperField
            control={control}
            name="extraPortions"
            label={t('extra-label')}
            min={1}
            max={MAX_EXTRA_PORTIONS}
            decreaseLabel={t('extra-decrease')}
            increaseLabel={t('extra-increase')}
          />
          <Text variant="subtitle" color="textMuted">
            {t('extra-hint')}
          </Text>
        </>
      ) : null}
      <Button title={t('next')} onPress={() => void submit()} />
    </>
  )
}

type PeopleStepProps = {
  initialPeople: PeopleDraft
  exitLabel: string
  onNext: (people: PeopleDraft) => void
  onExit: () => void
}

export function PeopleStep({
  initialPeople,
  exitLabel,
  onNext,
  onExit,
}: PeopleStepProps) {
  const { t } = useTranslation('plan')
  const {
    data: people,
    error,
    isFetching,
    isPending,
    refetch,
  } = usePeople({ status: 'active' })

  useHardwareBack(() => {
    onExit()
    return true
  })

  return (
    <>
      <BackHeader label={exitLabel} onBack={onExit} />
      <StepHeader
        step={PLAN_STEP.PEOPLE}
        title={t('people-title')}
        subtitle={t('people-subtitle')}
      />
      {isPending ? <Spinner /> : null}
      {error && !people ? (
        <>
          <FormMessage message={getErrorMessage(error)} />
          <Button
            title={t('people-retry')}
            variant="secondary"
            isLoading={isFetching}
            onPress={() => void refetch()}
          />
        </>
      ) : null}
      {people ? (
        <PeopleForm
          key={people.map(({ id }) => id).join()}
          people={people}
          initialPeople={initialPeople}
          onNext={onNext}
        />
      ) : null}
    </>
  )
}

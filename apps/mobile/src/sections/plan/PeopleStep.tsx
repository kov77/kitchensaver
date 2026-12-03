import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePeople } from '@/api/queries/usePeople'
import type { PersonListItem } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { FormMessage } from '@/components/molecules/FormMessage'
import { getErrorMessage } from '@/utils/errors'

import { PLAN_STEP } from './constants'
import { ParticipantCard } from './ParticipantCard'
import { styles } from './PlanSteps.styles'
import { StepHeader } from './StepHeader'
import { peopleSchema, type PeopleValues } from './schemas'
import type { ParticipantDrafts } from './types'

type PeopleFormProps = {
  people: PersonListItem[]
  initialParticipants: ParticipantDrafts
  onNext: (participants: ParticipantDrafts) => void
}

function PeopleForm({ people, initialParticipants, onNext }: PeopleFormProps) {
  const { t } = useTranslation('plan')
  const { control, handleSubmit } = useForm<PeopleValues>({
    resolver: zodResolver(peopleSchema),
    defaultValues: {
      people: people.map(({ id, planReadiness }) => ({
        personId: id,
        isSelected:
          planReadiness.ready && (initialParticipants[id]?.isSelected ?? false),
        kcal: initialParticipants[id]?.kcal ?? '',
      })),
    },
  })

  const submit = handleSubmit(({ people: values }) =>
    onNext(
      Object.fromEntries(
        values.map(({ personId, isSelected, kcal }) => [
          personId,
          { isSelected, kcal },
        ]),
      ),
    ),
  )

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
      <Button title={t('next')} onPress={() => void submit()} />
    </>
  )
}

type PeopleStepProps = {
  initialParticipants: ParticipantDrafts
  onNext: (participants: ParticipantDrafts) => void
  onExit: () => void
}

export function PeopleStep({
  initialParticipants,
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

  return (
    <>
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
          initialParticipants={initialParticipants}
          onNext={onNext}
        />
      ) : null}
      <Button title={t('cancel')} variant="secondary" onPress={onExit} />
    </>
  )
}

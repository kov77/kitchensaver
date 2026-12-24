import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { bodyParametersQuery } from '@/api/queries/useBodyParameters'
import { exclusionsQuery } from '@/api/queries/useExclusions'
import { usePeople } from '@/api/queries/usePeople'
import { usePerson } from '@/api/queries/usePerson'
import { preferencesQuery } from '@/api/queries/usePreferences'
import { getPersonKey } from '@/api/queryKeys'
import { Button } from '@/components/atoms/Button'
import { Spinner } from '@/components/atoms/Spinner'
import { FormMessage } from '@/components/molecules/FormMessage'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
import { SCENARIO } from '@/core/constants'
import { useLeaveScreen } from '@/core/useLeaveScreen'
import { usePersonRemoval } from '@/core/usePersonRemoval'
import { useScenarioReady } from '@/core/useScenarioReady'
import { getErrorMessage } from '@/utils/errors'

import { EditProfile } from './EditProfile'
import { PersonDetails } from './PersonDetails'

export function PersonScreen() {
  const { t } = useTranslation('person')
  const { personId } = useLocalSearchParams<{ personId: string }>()
  const removal = usePersonRemoval(personId)
  const { isRemoved, isBusy } = removal
  const {
    data: person,
    error,
    isFetching,
    isPending,
    refetch,
  } = usePerson({ personId, enabled: !isRemoved })
  const queryClient = useQueryClient()
  useEffect(() => {
    void queryClient.prefetchQuery(bodyParametersQuery(personId))
    void queryClient.prefetchQuery(exclusionsQuery(personId))
    void queryClient.prefetchQuery(preferencesQuery(personId))
  }, [queryClient, personId])
  const { data: listedPeople } = usePeople({ enabled: false })
  const listedName = listedPeople?.find(({ id }) => id === personId)?.name
  const loadingPersonQueries = useIsFetching({
    queryKey: getPersonKey(personId),
  })
  useScenarioReady(person !== undefined && loadingPersonQueries === 0, [
    SCENARIO.PERSON_OPEN,
  ])

  const { goBack, leave } = useLeaveScreen('/people', { isBlocked: isBusy })

  if (isRemoved) return null

  return (
    <AppScreen>
      <ScreenHeader
        title={person?.name ?? listedName}
        back={{ label: t('back'), onPress: goBack, isDisabled: isBusy }}
        actions={
          person ? <EditProfile person={person} isDisabled={isBusy} /> : null
        }
      />
      {isPending && !error ? <Spinner /> : null}
      {error && !person ? (
        <>
          <FormMessage message={getErrorMessage(error)} />
          <Button
            title={t('retry')}
            variant="secondary"
            isLoading={isFetching}
            onPress={() => void refetch()}
          />
        </>
      ) : null}
      {person ? (
        <PersonDetails person={person} removal={removal} onRemoved={leave} />
      ) : null}
    </AppScreen>
  )
}

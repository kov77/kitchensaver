import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { usePeople } from '@/api/queries/usePeople'
import { Button } from '@/components/atoms/Button'
import { Spinner } from '@/components/atoms/Spinner'
import { Text } from '@/components/atoms/Text'
import { FooterLink } from '@/components/molecules/FooterLink'
import { FormMessage } from '@/components/molecules/FormMessage'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { AppScreen } from '@/components/templates/AppScreen'
import { SCENARIO } from '@/core/constants'
import { startScenario } from '@/core/scenarioTimings'
import { getErrorMessage } from '@/utils/errors'

import { styles } from './PeopleScreen.styles'
import { PersonRow } from './PersonRow'

export function PeopleScreen() {
  const { t } = useTranslation('people')
  const router = useRouter()
  const { data: people, error, isFetching, isPending, refetch } = usePeople()

  return (
    <AppScreen>
      <ScreenHeader title={t('title')} info={t('info')} />
      {isPending ? <Spinner /> : null}
      {error && !people ? (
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
      {people?.length === 0 ? (
        <Text variant="body" color="textMuted">
          {t('empty')}
        </Text>
      ) : null}
      {people ? (
        <View style={styles.list}>
          {people.map((person) => (
            <PersonRow
              key={person.id}
              person={person}
              onOpen={() => {
                startScenario(SCENARIO.PERSON_OPEN)
                router.push({
                  pathname: '/person/[personId]',
                  params: { personId: person.id },
                })
              }}
            />
          ))}
        </View>
      ) : null}
      {people ? (
        <Button
          title={t('add-person')}
          onPress={() => router.push('/add-person')}
        />
      ) : null}
      <FooterLink
        prompt={t('account-prompt')}
        linkLabel={t('account-link')}
        href="/account"
      />
    </AppScreen>
  )
}

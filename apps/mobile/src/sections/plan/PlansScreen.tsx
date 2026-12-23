import { useRouter } from 'expo-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { Tabs } from '@/components/molecules/Tabs'
import { AppScreen } from '@/components/templates/AppScreen'

import { PLAN_LIST_TABS } from './constants'
import { PlanSection } from './PlanSection'

export function PlansScreen() {
  const { t } = useTranslation('plan')
  const router = useRouter()
  const [status, setStatus] = useState<keyof typeof PLAN_LIST_TABS>('saved')

  return (
    <AppScreen>
      <ScreenHeader title={t('list-title')} info={t('list-info')} />
      <Tabs
        tabs={[
          { value: 'saved', label: t(PLAN_LIST_TABS.saved.labelKey) },
          { value: 'drafts', label: t(PLAN_LIST_TABS.drafts.labelKey) },
        ]}
        value={status}
        onChange={setStatus}
      />
      <PlanSection
        key={status}
        status={status}
        emptyText={t(PLAN_LIST_TABS[status].emptyKey)}
      />
      <Button
        title={t('list-create')}
        onPress={() => router.push('/create-plan')}
      />
    </AppScreen>
  )
}

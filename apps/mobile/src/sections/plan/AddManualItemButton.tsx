import { useTranslation } from 'react-i18next'

import { IconButton } from '@/components/atoms/IconButton'

import { AddManualItem } from './AddManualItem'

export function AddManualItemButton({ planId }: { planId: string }) {
  const { t } = useTranslation('plan')

  return (
    <AddManualItem
      planId={planId}
      trigger={(startAdding) => (
        <IconButton
          icon="add"
          accessibilityLabel={t('shopping-own-add')}
          onPress={startAdding}
        />
      )}
    />
  )
}

import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { useRemoveProductConfirmation } from '@/api/queries/useRemoveProductConfirmation'
import type { ConfirmableFood, ProductConfirmation } from '@/api/types'
import { Text } from '@/components/atoms/Text'
import { ConfirmDialog } from '@/components/molecules/ConfirmDialog'
import { FormMessage } from '@/components/molecules/FormMessage'
import { ScreenHeader } from '@/components/molecules/ScreenHeader'
import { getErrorMessage } from '@/utils/errors'
import { useOpenValue } from '@/utils/useOpen'

import { ConfirmedProductCard } from './ConfirmedProductCard'
import { styles } from './ProductCard.styles'
import { getValidity } from './utils'

type ConfirmedProductsSectionProps = {
  confirmations: readonly ProductConfirmation[]
  foods: readonly ConfirmableFood[] | undefined
  onUpdate: (foodKey: string) => void
}

export function ConfirmedProductsSection({
  confirmations,
  foods,
  onUpdate,
}: ConfirmedProductsSectionProps) {
  const { t } = useTranslation('products')
  const removal = useRemoveProductConfirmation()
  const [removing, { open: askToRemove, close: closeRemoval }] = useOpenValue<{
    foodKey: string
    title: string
  }>()
  const now = new Date()

  const remove = () => {
    if (!removing || removal.isPending) return
    removal.reset()
    removal.mutate(removing.foodKey)
    closeRemoval()
  }

  return (
    <>
      <ScreenHeader title={t('confirmed-title')} />
      {removal.error ? (
        <FormMessage message={getErrorMessage(removal.error)} />
      ) : null}
      {confirmations.length === 0 ? (
        <Text variant="body" color="textMuted">
          {t('confirmed-empty')}
        </Text>
      ) : null}
      <View style={styles.list}>
        {confirmations.map((confirmation) => {
          const { foodKey, productName } = confirmation
          const food = foods?.find((item) => item.foodKey === foodKey)
          return (
            <ConfirmedProductCard
              key={foodKey}
              confirmation={confirmation}
              foodName={food?.name}
              validity={getValidity(confirmation, food, now)}
              isDisabled={removal.isPending}
              isRemoving={removal.isPending && removal.variables === foodKey}
              onUpdate={food ? () => onUpdate(foodKey) : undefined}
              onRemove={() =>
                askToRemove({ foodKey, title: food?.name ?? productName })
              }
            />
          )
        })}
      </View>
      {removing ? (
        <ConfirmDialog
          title={t('remove-title')}
          message={t('remove-message', { title: removing.title })}
          confirmLabel={t('remove')}
          cancelLabel={t('remove-cancel')}
          confirmVariant="danger"
          onConfirm={remove}
          onCancel={closeRemoval}
        />
      ) : null}
    </>
  )
}

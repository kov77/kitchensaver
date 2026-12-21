import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import type { ProductConfirmation } from '@/api/types'
import { Button } from '@/components/atoms/Button'
import { Text } from '@/components/atoms/Text'
import { FoodWithThumbnail } from '@/components/molecules/food/FoodWithThumbnail'
import { describeAllergens } from '@/core/allergens'
import { formatDisplayDate } from '@/utils/dates'

import { styles } from './ProductCard.styles'
import type { ConfirmationValidity } from './types'

type ConfirmedProductCardProps = {
  confirmation: ProductConfirmation
  foodName: string | undefined
  validity: ConfirmationValidity
  isRemoving: boolean
  isDisabled: boolean
  onUpdate: (() => void) | undefined
  onRemove: () => void
}

export function ConfirmedProductCard({
  confirmation,
  foodName,
  validity,
  isRemoving,
  isDisabled,
  onUpdate,
  onRemove,
}: ConfirmedProductCardProps) {
  const { t } = useTranslation(['products', 'common'])
  const {
    productName,
    allergens,
    mayContain,
    ingredientsText,
    confirmedAt,
    expiresAt,
  } = confirmation
  const title = foodName ?? productName
  const date = formatDisplayDate(new Date(expiresAt))
  const checked = formatDisplayDate(new Date(confirmedAt))
  const validityMessage = {
    CHECKING: t('products:validity-checking'),
    UNKNOWN: t('products:validity-unknown'),
    CURRENT: t('products:validity-current', { checked, date }),
    EXPIRED: t('products:expired', { date }),
    STALE: t('products:stale'),
  }[validity]
  const isCalm = validity === 'CURRENT' || validity === 'CHECKING'

  return (
    <View style={styles.card}>
      <FoodWithThumbnail images={confirmation.images}>
        <Text variant="button">{productName}</Text>
        {foodName ? (
          <Text variant="subtitle" color="textMuted">
            {foodName}
          </Text>
        ) : null}
      </FoodWithThumbnail>
      <Text variant="subtitle" color={isCalm ? 'textMuted' : 'warning'}>
        {validityMessage}
      </Text>
      {allergens.length > 0 ? (
        <Text variant="subtitle" color="warning">
          {t('common:allergens-contains', {
            list: describeAllergens(allergens),
          })}
        </Text>
      ) : null}
      {mayContain.length > 0 ? (
        <Text variant="subtitle" color="warning">
          {t('common:allergens-may-contain', {
            list: describeAllergens(mayContain),
          })}
        </Text>
      ) : null}
      <Text variant="subtitle" color="textMuted">
        {t('products:ingredients-printed', { text: ingredientsText })}
      </Text>
      <View style={styles.actions}>
        {onUpdate ? (
          <Button
            title={t('products:update')}
            accessibilityLabel={t('products:update-label', { title })}
            variant="secondary"
            isDisabled={isDisabled}
            onPress={onUpdate}
          />
        ) : null}
        <Button
          title={t('products:remove')}
          accessibilityLabel={t('products:remove-label', { title })}
          variant="secondary"
          isDisabled={isDisabled}
          isLoading={isRemoving}
          onPress={onRemove}
        />
      </View>
    </View>
  )
}

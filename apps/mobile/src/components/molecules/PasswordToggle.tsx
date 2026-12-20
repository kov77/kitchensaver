import { Pressable } from 'react-native'
import { useTranslation } from 'react-i18next'

import { Text } from '@/components/atoms/Text'
import { spacing } from '@/theme/spacing'

import { styles } from './PasswordToggle.styles'

type PasswordToggleProps = {
  isHidden: boolean
  onToggle: () => void
}

export function PasswordToggle({ isHidden, onToggle }: PasswordToggleProps) {
  const { t } = useTranslation('common')

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        isHidden
          ? t('password-toggle-labels-show')
          : t('password-toggle-labels-hide')
      }
      hitSlop={spacing.sm}
      onPress={onToggle}
      style={styles.toggle}
    >
      <Text variant="label" color="brandPrimary">
        {isHidden ? t('password-toggle-show') : t('password-toggle-hide')}
      </Text>
    </Pressable>
  )
}

import { View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { Chip } from '@/components/atoms/Chip'
import { Text } from '@/components/atoms/Text'
import { ALLERGEN_CODES } from '@/components/organisms/allergy/constants'
import { ALLERGEN_LABEL_KEYS } from '@/core/constants'
import type { AllergenCode } from '@/core/types'

import { styles } from './DeclarationGroup.styles'

type DeclarationGroupProps = {
  label: string
  selected: readonly AllergenCode[]
  onToggle: (code: AllergenCode) => void
}

export function DeclarationGroup({
  label,
  selected,
  onToggle,
}: DeclarationGroupProps) {
  const { t } = useTranslation(['products', 'common'])

  return (
    <View style={styles.group}>
      <Text variant="label" accessibilityRole="header">
        {label}
      </Text>
      <View style={styles.chips}>
        {ALLERGEN_CODES.map((code) => (
          <Chip
            key={code}
            label={t(ALLERGEN_LABEL_KEYS[code])}
            accessibilityLabel={t('products:chip-label', {
              group: label,
              allergen: t(ALLERGEN_LABEL_KEYS[code]),
            })}
            isSelected={selected.includes(code)}
            onPress={() => onToggle(code)}
          />
        ))}
      </View>
    </View>
  )
}

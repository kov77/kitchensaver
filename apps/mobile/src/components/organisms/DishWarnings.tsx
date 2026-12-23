import { Pressable } from 'react-native'
import { useTranslation } from 'react-i18next'

import { Text } from '@/components/atoms/Text'
import { BottomSheet } from '@/components/molecules/BottomSheet'
import { describeDishWarnings } from '@/core/allergens'
import { useOpen } from '@/utils/useOpen'

import { AllergenLines } from './AllergenLines'
import { styles } from './DishWarnings.styles'

type DishWarningsProps = {
  badges: Parameters<typeof describeDishWarnings>[0]
  notes: readonly string[]
}

export function DishWarnings({ badges, notes }: DishWarningsProps) {
  const { t } = useTranslation('common')
  const [isOpen, { open, close }] = useOpen()
  const label = describeDishWarnings(badges, notes.length)

  if (label === null) return null

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={open}
        style={styles.link}
      >
        <Text variant="link" color="warning" style={styles.linkText}>
          {label}
        </Text>
      </Pressable>
      {isOpen ? (
        <BottomSheet
          title={t('dish-warnings-title')}
          closeLabel={t('dish-warnings-close')}
          onClose={close}
        >
          <AllergenLines badges={badges} />
          {notes.map((note) => (
            <Text key={note} variant="body">
              {note}
            </Text>
          ))}
        </BottomSheet>
      ) : null}
    </>
  )
}

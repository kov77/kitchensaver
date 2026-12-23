import { useTranslation } from 'react-i18next'

import { Text } from '@/components/atoms/Text'
import { BottomSheet } from '@/components/molecules/BottomSheet'
import { TextLink } from '@/components/molecules/TextLink'
import { describeDishWarnings } from '@/core/allergens'
import { useOpen } from '@/utils/useOpen'

import { AllergenLines } from './AllergenLines'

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
      <TextLink label={label} color="warning" onPress={open} />
      {isOpen ? (
        <BottomSheet
          title={t('dish-warnings-title')}
          closeLabel={t('dish-warnings-close')}
          onClose={close}
        >
          <AllergenLines badges={badges} />
          {notes.map((note, index) => (
            <Text key={`${index}-${note}`} variant="body">
              {note}
            </Text>
          ))}
        </BottomSheet>
      ) : null}
    </>
  )
}

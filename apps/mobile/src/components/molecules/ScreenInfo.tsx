import { useTranslation } from 'react-i18next'

import { IconButton } from '@/components/atoms/IconButton'
import { Text } from '@/components/atoms/Text'
import { useOpen } from '@/utils/useOpen'

import { BottomSheet } from './BottomSheet'

type ScreenInfoProps = {
  title: string
  text: string
}

export function ScreenInfo({ title, text }: ScreenInfoProps) {
  const { t } = useTranslation('common')
  const [isOpen, { open, close }] = useOpen()

  return (
    <>
      <IconButton
        icon="info"
        accessibilityLabel={t('screen-info-label')}
        onPress={open}
      />
      {isOpen ? (
        <BottomSheet
          title={title}
          closeLabel={t('screen-info-close')}
          onClose={close}
        >
          <Text variant="body">{text}</Text>
        </BottomSheet>
      ) : null}
    </>
  )
}

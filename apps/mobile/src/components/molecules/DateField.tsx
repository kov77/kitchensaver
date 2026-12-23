import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker'
import { Platform, Pressable, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/atoms/Button'
import { styles as inputStyles } from '@/components/atoms/Input.styles'
import { Text } from '@/components/atoms/Text'
import { colors } from '@/theme/colors'
import { formatDisplayDate } from '@/utils/dates'
import { useOpenValue } from '@/utils/useOpen'

import { BottomSheet } from './BottomSheet'
import { styles } from './DateField.styles'

type DateFieldProps = {
  label?: string
  accessibilityLabel?: string
  placeholder: string
  value: Date | null
  onChange: (date: Date) => void
  minimumDate: Date
  maximumDate: Date
  errorMessage?: string
}

export function DateField({
  label,
  accessibilityLabel,
  placeholder,
  value,
  onChange,
  minimumDate,
  maximumDate,
  errorMessage,
}: DateFieldProps) {
  const { t } = useTranslation('common')
  const [draft, { open: showDraft, close: closePicker }] = useOpenValue<{
    date: Date
    isPicked: boolean
  }>()
  const displayValue = value ? formatDisplayDate(value) : placeholder
  const name = label ?? accessibilityLabel ?? placeholder
  const startDate = value ?? maximumDate

  const openPicker = () => {
    if (Platform.OS !== 'android') {
      showDraft({ date: startDate, isPicked: value !== null })
      return
    }
    DateTimePickerAndroid.open({
      mode: 'date',
      value: startDate,
      minimumDate,
      maximumDate,
      onChange: ({ type }, date) => {
        if (type === 'set' && date) onChange(date)
      },
    })
  }

  const confirm = (date: Date) => {
    onChange(date)
    closePicker()
  }

  return (
    <View style={styles.container}>
      {label ? (
        <Text variant="label" color="textMuted">
          {label}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}: ${displayValue}`}
        onPress={openPicker}
        style={[inputStyles.row, errorMessage && inputStyles.invalid]}
      >
        <Text variant="input" color={value ? 'text' : 'textMuted'}>
          {displayValue}
        </Text>
      </Pressable>
      {errorMessage ? (
        <Text variant="link" color="danger" accessibilityLiveRegion="polite">
          {errorMessage}
        </Text>
      ) : null}
      {draft ? (
        <BottomSheet
          title={name}
          closeLabel={t('date-picker-close')}
          onClose={closePicker}
          footer={
            <Button
              title={t('date-picker-done')}
              isDisabled={!draft.isPicked}
              onPress={() => confirm(draft.date)}
            />
          }
        >
          <DateTimePicker
            mode="date"
            display="spinner"
            themeVariant="light"
            textColor={colors.text}
            value={draft.date}
            minimumDate={minimumDate}
            maximumDate={maximumDate}
            onChange={(_event, date) => {
              if (date) showDraft({ date, isPicked: true })
            }}
            style={styles.picker}
          />
        </BottomSheet>
      ) : null}
    </View>
  )
}

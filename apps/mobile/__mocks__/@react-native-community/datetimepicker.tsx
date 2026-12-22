import { View } from 'react-native'

export default function DateTimePicker(props: object) {
  return <View testID="date-picker" {...props} />
}

export const DateTimePickerAndroid = { open: jest.fn(), dismiss: jest.fn() }

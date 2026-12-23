import { StyleSheet } from 'react-native'

import { fontFamily } from '@/theme/fonts'

export const styles = StyleSheet.create({
  link: {
    alignSelf: 'flex-start',
  },
  text: {
    fontFamily: fontFamily.bold,
    textDecorationLine: 'underline',
  },
})

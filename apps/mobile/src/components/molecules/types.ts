import type { ICON_NAMES } from '@/components/atoms/constants'

export type ActionMenuItem = {
  key: string
  label: string
  icon: keyof typeof ICON_NAMES
  isDisabled?: boolean
  isDestructive?: boolean
  onPress: () => void
}

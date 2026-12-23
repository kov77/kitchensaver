import type Ionicons from '@expo/vector-icons/Ionicons'
import type { ComponentProps } from 'react'

export const CHECK_MARK = '✓'

export const INACTIVE_OPACITY = 0.7

export const REMOVE_SYMBOL = '✕'

export const ICON_NAMES = {
  remove: 'close',
  edit: 'create-outline',
  close: 'close',
  previous: 'chevron-back',
  next: 'chevron-forward',
  favorite: 'heart-outline',
  favoriteOn: 'heart',
  swap: 'swap-horizontal',
  delete: 'trash-outline',
  unlocked: 'lock-open-outline',
  locked: 'lock-closed',
  refresh: 'refresh',
  shuffle: 'shuffle',
  unchecked: 'ellipse-outline',
  checked: 'checkmark-circle',
  expand: 'chevron-down',
  collapse: 'chevron-up',
  info: 'information-circle-outline',
  add: 'add',
} as const satisfies Record<string, ComponentProps<typeof Ionicons>['name']>

export const IMAGE_TRANSITION_MS = 150

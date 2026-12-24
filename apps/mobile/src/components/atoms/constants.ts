import type Ionicons from '@expo/vector-icons/Ionicons'
import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import type { ComponentProps } from 'react'

export const CHECK_MARK = '✓'

export const INACTIVE_OPACITY = 0.7

export const REMOVE_SYMBOL = '✕'

export const ICON_NAMES = {
  edit: 'create-outline',
  close: 'close',
  previous: 'chevron-back',
  next: 'chevron-forward',
  favorite: 'heart-outline',
  favoriteOn: 'heart',
  notForMe: 'thumbs-down-outline',
  notForMeOn: 'thumbs-down',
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
  more: 'ellipsis-horizontal',
  recipe: 'book-outline',
} as const satisfies Record<string, ComponentProps<typeof Ionicons>['name']>

export const IMAGE_TRANSITION_MS = 150

export const CATALOG_IMAGE_FITS = {
  food: 'cover',
  dish: 'cover',
  hero: 'cover',
  step: 'contain',
} as const

export const ILLUSTRATION_NAMES = {
  prepare: 'knife',
  cook: 'stove',
  rest: 'timer-sand',
  serve: 'silverware-fork-knife',
  nutrition: 'food-apple-outline',
} as const satisfies Record<
  string,
  ComponentProps<typeof MaterialCommunityIcons>['name']
>

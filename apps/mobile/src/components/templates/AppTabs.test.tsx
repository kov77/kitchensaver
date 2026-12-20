import { render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { AppTabs } from './AppTabs'

jest.mock('expo-router', () => {
  const { Text: MockText } = jest.requireActual('react-native')
  const Tabs = ({ children }: { children: ReactNode }) => children
  Tabs.Screen = ({
    name,
    options,
  }: {
    name: string
    options: {
      title?: string
      href?: null
      tabBarIcon?: (props: {
        focused: boolean
        color: string
        size: number
      }) => ReactNode
    }
  }) => (
    <>
      <MockText>
        {name}:{options.href === null ? 'hidden' : options.title}
      </MockText>
      {options.tabBarIcon?.({ focused: true, color: '#000', size: 24 })}
      {options.tabBarIcon?.({ focused: false, color: '#000', size: 24 })}
    </>
  )
  return { Tabs }
})

jest.mock('@expo/vector-icons/Ionicons', () => {
  const { Text: MockText } = jest.requireActual('react-native')
  return {
    __esModule: true,
    default: ({ name }: { name: string }) => <MockText>icon {name}</MockText>,
  }
})

describe('AppTabs', () => {
  it('opens on Plans and keeps the old plans address out of the bar', async () => {
    await render(<AppTabs />)

    expect(
      screen.getAllByText(/:/).map((node) => node.props.children.join('')),
    ).toEqual([
      'index:Plans',
      'shopping:Shopping',
      'favorites:Favorites',
      'people:People',
      'plans:hidden',
    ])
  })

  it('gives each tab an outline icon and a filled one when active', async () => {
    await render(<AppTabs />)

    expect(
      screen
        .getAllByText(/^icon /)
        .map((node) => String(node.props.children.join(''))),
    ).toEqual([
      'icon calendar',
      'icon calendar-outline',
      'icon cart',
      'icon cart-outline',
      'icon heart',
      'icon heart-outline',
      'icon people',
      'icon people-outline',
    ])
  })
})

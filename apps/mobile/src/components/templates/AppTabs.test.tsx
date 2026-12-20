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
    options: { title?: string; href?: null }
  }) => (
    <MockText>
      {name}:{options.href === null ? 'hidden' : options.title}
    </MockText>
  )
  return { Tabs }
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
})

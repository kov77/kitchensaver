import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native'

import { DayStrip } from './DayStrip'

const DAYS = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']

async function renderStrip(onSelect = jest.fn()) {
  await render(
    <DayStrip days={DAYS} selectedDay="2026-12-14" onSelect={onSelect} />,
  )
  return screen.getByTestId('day-strip')
}

async function measure(
  strip: ReturnType<typeof screen.getByTestId>,
  width: number,
) {
  await fireEvent(strip, 'layout', { nativeEvent: { layout: { width } } })
  await fireEvent(strip, 'contentSizeChange', 400, 44)
}

async function scrollTo(
  strip: ReturnType<typeof screen.getByTestId>,
  x: number,
) {
  await fireEvent.scroll(strip, { nativeEvent: { contentOffset: { x, y: 0 } } })
}

describe('DayStrip', () => {
  it('shows short day names and selects the pressed day', async () => {
    const onSelect = jest.fn()
    await renderStrip(onSelect)

    await userEvent
      .setup()
      .press(screen.getByRole('radio', { name: 'Tue, Dec 15' }))

    expect(screen.getByRole('radio', { name: 'Mon, Dec 14' })).toBeChecked()
    expect(onSelect).toHaveBeenCalledWith('2026-12-15')
  })

  it('shows no arrows when every day fits', async () => {
    const strip = await renderStrip()

    await measure(strip, 400)

    expect(screen.queryByRole('button', { name: 'Earlier days' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Later days' })).toBeNull()
  })

  it('offers only the arrows that lead to hidden days', async () => {
    const strip = await renderStrip()

    await measure(strip, 200)

    expect(screen.getByRole('button', { name: 'Earlier days' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Later days' })).toBeEnabled()
    await scrollTo(strip, 200)
    expect(screen.getByRole('button', { name: 'Earlier days' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Later days' })).toBeDisabled()
  })
})

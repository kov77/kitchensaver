import { placeMenuAt } from './layout'

const WINDOW = { width: 400, height: 800 }
const GAP = 4

describe('placeMenuAt', () => {
  it('opens under a trigger on the right and keeps the right edges aligned', () => {
    expect(
      placeMenuAt({ x: 340, y: 100, width: 44, height: 44 }, WINDOW, GAP),
    ).toEqual({ right: 16, top: 148 })
  })

  it('opens under a trigger on the left from its left edge', () => {
    expect(
      placeMenuAt({ x: 16, y: 60, width: 180, height: 44 }, WINDOW, GAP),
    ).toEqual({ left: 16, top: 108 })
  })

  it('opens above a trigger low on the screen', () => {
    expect(
      placeMenuAt({ x: 340, y: 700, width: 44, height: 44 }, WINDOW, GAP),
    ).toEqual({ right: 16, bottom: 104 })
  })
})

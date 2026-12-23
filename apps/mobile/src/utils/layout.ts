type Anchor = { x: number; y: number; width: number; height: number }

type Window = { width: number; height: number }

const LOWER_SCREEN_SHARE = 0.6

export function placeMenuAt(
  { x, y, width, height }: Anchor,
  window: Window,
  gap: number,
) {
  const right = window.width - (x + width)
  if (y > window.height * LOWER_SCREEN_SHARE) {
    return { right, bottom: window.height - y + gap }
  }
  return { right, top: y + height + gap }
}

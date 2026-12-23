type Anchor = { x: number; y: number; width: number; height: number }

type Window = { width: number; height: number }

const LOWER_SCREEN_SHARE = 0.6

const HALF = 0.5

export function placeMenuAt(
  { x, y, width, height }: Anchor,
  window: Window,
  gap: number,
) {
  const side =
    x + width * HALF < window.width * HALF
      ? { left: x }
      : { right: window.width - (x + width) }
  if (y > window.height * LOWER_SCREEN_SHARE) {
    return { ...side, bottom: window.height - y + gap }
  }
  return { ...side, top: y + height + gap }
}

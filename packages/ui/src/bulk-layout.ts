export const maxVisible = 5
export const frameSlot = 'frame'
export const fixedSlot = 'fixed'
export const menuSlot = 'menu'

export type WidthSlot = 'frame' | 'fixed' | 'menu' | number

export function visibleActions(
  ordinary: number,
  destructive: number,
  widths: ReadonlyMap<WidthSlot, number>,
) {
  const available = widths.get(frameSlot)
  const fixed = widths.get(fixedSlot)
  const more = widths.get(menuSlot)
  if (available === undefined || fixed === undefined || more === undefined)
    return 0
  let width = fixed
  let count = 0
  for (let index = 0; index < Math.min(maxVisible, ordinary); index++) {
    const action = widths.get(index)
    if (action === undefined) break
    width += action
    // The final action can be narrower than the menu button it replaces.
    const needsMenu = destructive > 0 || index + 1 < ordinary
    if (width + (needsMenu ? more : 0) <= available) count = index + 1
  }
  return count
}

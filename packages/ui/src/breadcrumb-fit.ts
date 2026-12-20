// Each ancestor and the menu include their trailing separator.
export function fitPath(
  frame: number,
  menu: number,
  ancestors: readonly number[],
  current: number,
) {
  let width = ancestors.reduce((sum, w) => sum + w, current)
  if (width <= frame || !ancestors.length)
    return { hidden: 0, clipped: width > frame }
  width += menu
  for (const [index, w] of ancestors.entries()) {
    if (index === 0) continue
    width -= w
    if (width <= frame) return { hidden: index, clipped: false }
  }
  return { hidden: ancestors.length, clipped: menu + current > frame }
}

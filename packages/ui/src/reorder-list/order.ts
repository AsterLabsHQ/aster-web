export function moveItem<T>(items: readonly T[], from: number, to: number) {
  const item = items.at(from)
  if (
    item === undefined ||
    from < 0 ||
    to < 0 ||
    to >= items.length ||
    from === to
  )
    return items
  const copy = items.toSpliced(from, 1)
  copy.splice(to, 0, item)
  return copy
}

// Use the original slots throughout a drag. Transitions must not change hit testing.
export function projectMove(
  heights: readonly number[],
  from: number,
  distance: number,
) {
  const height = heights.at(from)
  if (
    height === undefined ||
    height <= 0 ||
    heights.some((value) => value <= 0)
  )
    return
  const direction = Math.sign(distance)
  let to = from
  let limit = 0
  let slot = 0
  for (
    let i = from + direction;
    direction !== 0 && i >= 0 && i < heights.length;
    i += direction
  ) {
    const next = heights.at(i)
    if (next === undefined) return
    if (Math.abs(distance) >= limit + next / 2) {
      to = i
      slot = (limit + next) * direction
    }
    limit += next
  }
  const offset = Math.min(limit, Math.abs(distance)) * direction
  return {
    to,
    remainder: offset - slot,
    shift(index: number) {
      if (index === from) return slot
      if (index > from && index <= to) return -height
      if (index < from && index >= to) return height
      return 0
    },
  }
}

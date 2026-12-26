import type { WorkItemStatus } from '../types'

// Only colors with matching tag hues can be painted.
const optionHues: readonly WorkItemStatus['hue'][] = [
  'gray',
  'blue',
  'green',
  'orange',
  'purple',
  'teal',
  'red',
  'yellow',
]
export const hueOf = (color: string | undefined) =>
  optionHues.find((hue) => hue === color)

// A published color wins. Pinned workflows can give only the category.
export function statusHue(
  color: string | undefined,
  category: string | undefined,
) {
  return (
    hueOf(color) ??
    (category === 'done'
      ? 'green'
      : category === 'in_progress'
        ? 'blue'
        : 'gray')
  )
}

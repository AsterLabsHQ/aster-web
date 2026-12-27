import { optionHue } from '@aster/ui'

// A published color wins. Pinned workflows can give only the category.
export function statusHue(
  color: string | undefined,
  category: string | undefined,
) {
  return (
    optionHue(color) ??
    (category === 'done'
      ? 'green'
      : category === 'in_progress'
        ? 'blue'
        : 'gray')
  )
}

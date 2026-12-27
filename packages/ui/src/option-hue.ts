import { optionHues } from '@aster/tokens'

// Project choices and workflow states share the same named palette.
export function optionHue(color: string | undefined) {
  return optionHues.find((hue) => hue === color)
}

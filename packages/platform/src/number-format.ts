// Formatting is shared by the draft preview and the field renderers.
export type NumberFormat = {
  readonly decimals?: number
  readonly grouping?: boolean
  readonly style?: 'plain' | 'percent'
  readonly unit?: string
}

function grouped(integer: string) {
  const groups = []
  let end = integer.length
  while (end > 3) {
    groups.push(integer.slice(end - 3, end))
    end -= 3
  }
  groups.push(integer.slice(0, end))
  return groups.reverse().join(',')
}

// A formula can have 24 fractional digits. Move the point and round the
// magnitude in base ten, without a trip through a binary floating point value.
export function formatNumber(value: string, format: NumberFormat | undefined) {
  if (!format || !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value)) return value
  const negative = value.startsWith('-')
  const [wholeInput = '', fraction = ''] = value.replace(/^[+-]/, '').split('.')
  const integer = wholeInput === '' ? '0' : wholeInput
  const percent = format.style === 'percent'
  const point = integer.length + (percent ? 2 : 0)
  const digits = (integer + fraction).padEnd(point, '0')
  const places = format.decimals ?? digits.length - point
  const end = point + places
  const kept = digits.slice(0, end).padEnd(end, '0')
  const rounded =
    digits.charAt(end) >= '5'
      ? (BigInt(kept) + 1n).toString().padStart(places + 1, '0')
      : kept
  const split = rounded.length - places
  const whole = rounded.slice(0, split).replace(/^0+(?=\d)/, '')
  const sign = negative && /[1-9]/.test(rounded) ? '-' : ''
  const amount = format.grouping === true ? grouped(whole) : whole
  const tail = places > 0 ? '.' + rounded.slice(split) : ''
  const unit =
    format.unit === undefined || format.unit === '' ? '' : ' ' + format.unit
  return sign + amount + tail + (percent ? '%' : '') + unit
}

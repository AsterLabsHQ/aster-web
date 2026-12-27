import { isDecimal, type FilterCondition, type ViewFilter } from './model'

// A filter is a JSON number. Only accept input that the request can carry exactly.
const plain = new Intl.NumberFormat('en', {
  useGrouping: false,
  maximumSignificantDigits: 21,
})
export function canSendNumber(value: string) {
  if (!isDecimal(value)) return false
  const [whole = '', fraction = ''] = value.replace(/^[+-]/, '').split('.')
  const integer = whole.replace(/^0+/, '').padStart(1, '0')
  const digits = fraction.replace(/0+$/, '')
  const amount = Math.abs(Number(value))
  return (
    Number.isFinite(amount) &&
    plain.format(amount) === integer + (digits && '.' + digits)
  )
}

// The model keeps arbitrary decimal strings intact. A user editing a filter
// should never publish a different amount through JSON serialization.
export function canSendFilter({ items }: ViewFilter) {
  const fits = (row: FilterCondition) =>
    !('number' in row) || canSendNumber(row.number)
  return items.every((item) =>
    'conditions' in item ? item.conditions.every(fits) : fits(item),
  )
}

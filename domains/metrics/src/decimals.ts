// Rank by decimal point position and significant digits, without expanding exponents.
function parts(text: string) {
  const [base = '', exponent = '0'] = text.replace(/^-/, '').split(/[eE]/)
  const [whole = '', fraction = ''] = base.split('.')
  const all = whole + fraction
  const first = all.search(/[1-9]/)
  if (first === -1) return { sign: 0, power: 0n, digits: '' }
  return {
    sign: text.startsWith('-') ? -1 : 1,
    power: BigInt(whole.length - first) + BigInt(exponent),
    digits: all.slice(first).replace(/0+$/, ''),
  }
}

export function compareDecimals(a: string, b: string) {
  const left = parts(a)
  const right = parts(b)
  if (left.sign !== right.sign) return left.sign - right.sign
  const order =
    left.power < right.power
      ? -1
      : left.power > right.power
        ? 1
        : left.digits < right.digits
          ? -1
          : left.digits > right.digits
            ? 1
            : 0
  return order === 0 ? 0 : left.sign * order
}

// Reject rounding, overflow and underflow. The table still has every original digit.
export function plotDecimal(text: string | null): number | null {
  if (text === null || !/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(text))
    return null
  const value = Number(text)
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
    return null
  if (compareDecimals(text, String(value)) !== 0) return null
  return value === 0 ? 0 : value
}

export function metricFormat(locale: string) {
  const standard = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const small = new Intl.NumberFormat(locale, {
    notation: 'scientific',
    maximumFractionDigits: 2,
  })
  return (value: number) =>
    value !== 0 && Math.abs(value) < 0.01
      ? small.format(value)
      : standard.format(value)
}

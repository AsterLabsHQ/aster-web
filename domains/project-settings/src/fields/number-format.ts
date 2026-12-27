import type { NumberFormat } from '@aster/platform'
import { same } from '../changes'

export const decimalPlaces = [0, 1, 2, 3, 4, 5, 6]
export const example = '12345.6789123'
export const unitLimit = 16

export function invalidUnit(format: NumberFormat | undefined) {
  const unit = format?.unit?.trim() ?? ''
  return (
    Array.from(unit).length > unitLimit ||
    /[\p{Cc}\p{Cs}\u2028\u2029]/u.test(unit)
  )
}

export function changedPlaces(
  { decimals: _decimals, ...rest }: NumberFormat,
  choice: string,
) {
  const decimals = decimalPlaces.find((value) => String(value) === choice)
  return decimals === undefined ? rest : { ...rest, decimals }
}

// Apply just the changed controls to the current draft, including explicit clears.
export function savedFormat(
  opened: NumberFormat | undefined,
  entered: NumberFormat | undefined,
  current: NumberFormat | undefined,
): { readonly numberFormat?: NumberFormat } {
  if (same(opened ?? {}, entered ?? {}))
    return current ? { numberFormat: current } : {}
  const decimals =
    entered?.decimals === opened?.decimals
      ? current?.decimals
      : entered?.decimals
  const grouping =
    entered?.grouping === opened?.grouping
      ? current?.grouping
      : entered?.grouping
  const style =
    entered?.style === opened?.style ? current?.style : entered?.style
  const unit = (
    entered?.unit === opened?.unit ? current?.unit : entered?.unit
  )?.trim()
  const numberFormat = {
    ...(decimals !== undefined && { decimals }),
    ...(grouping === true && { grouping }),
    ...(style !== undefined && { style }),
    ...(unit !== undefined && unit !== '' && { unit }),
  }
  return Object.keys(numberFormat).length === 0 ? {} : { numberFormat }
}

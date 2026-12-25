import type { WorkItemFieldType } from '../types'

type Unit = Extract<WorkItemFieldType, { kind: 'number' }>['unit']

const hours = /^\d{1,4}(?:\.\d{1,2})?$/
// The server counts at most a year.
const mostHours = 8760
const percent = /^(?:100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)$/
// A number of the server holds 15 digits without a loss.
const number = /^-?(?!(?:\.?\d){16})\d{1,15}(?:\.\d{1,6})?$/

export function isAmount(value: string, unit: Unit) {
  switch (unit) {
    case 'hours':
      return hours.test(value) && Number(value) <= mostHours
    case 'percent':
      return percent.test(value)
    case undefined:
      return number.test(value)
  }
}

export function isWebAddress(value: string) {
  return /^https?:\/\/[^\s/?#\\:@[\]]+(?::\d+)?(?:[/?#]\S*)?$/i.test(value)
}

// Two decimals of an hour are finer than a minute, so no minute is lost.
export function hoursOf(minutes: number) {
  return Math.round((minutes * 100) / 60) / 100
}

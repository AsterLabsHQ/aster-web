import * as z from 'zod/mini'

export const dailyMinutes = z.int().check(z.gte(1), z.lte(1440))
export const remainingMinutes = z.int().check(z.gte(0), z.lte(1440))
export const revision = z.int().check(z.nonnegative())

// Dates on the wire are civil dates, including both ends of a range.
export function daysIn({
  startDate,
  endDate,
}: {
  startDate: string
  endDate: string
}) {
  return (Date.parse(endDate) - Date.parse(startDate)) / 86_400_000 + 1
}
export function withinYear(range: { startDate: string; endDate: string }) {
  const days = daysIn(range)
  return days >= 1 && days <= 366
}

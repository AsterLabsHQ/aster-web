import { describe, expect, it } from 'vitest'
import { formatCount } from '../../packages/ui/src/badge'

describe('formatCount', () => {
  const format = (count: number, capped: boolean) =>
    capped ? `over ${String(count)}` : String(count)

  it('returns empty string for zero and non-positive counts', () => {
    expect(formatCount(0, format)).toBe('')
    expect(formatCount(-1, format)).toBe('')
    expect(formatCount(Number.NaN, format)).toBe('')
    expect(formatCount(Number.POSITIVE_INFINITY, format)).toBe('')
  })

  it('formats 1, default max, and default max + 1', () => {
    expect(formatCount(1, format)).toBe('1')
    expect(formatCount(99.5, format)).toBe('99')
    expect(formatCount(100, format)).toBe('over 99')
  })

  it.each([-1, 0, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects cap %s even for a hidden count',
    (max) => {
      expect(() => formatCount(10, format, max)).toThrow(RangeError)
      expect(() => formatCount(0, format, max)).toThrow(RangeError)
    },
  )

  it('respects a custom max', () => {
    expect(formatCount(9, format, 9)).toBe('9')
    expect(formatCount(10, format, 9)).toBe('over 9')
    expect(formatCount(999, format, 999)).toBe('999')
    expect(formatCount(1000, format, 999)).toBe('over 999')
  })
})

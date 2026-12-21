import { describe, expect, it } from 'vitest'
import {
  newEntryIds,
  revealDelta,
} from '../../packages/ui/src/reading-position'

describe('reading-position helpers', () => {
  it('returns entries after the last known id, even when another entry was deleted', () => {
    const known = new Set(['a', 'b', 'c'])
    expect(newEntryIds(['a', 'b', 'c', 'd', 'e'], known)).toEqual(['d', 'e'])
    expect(newEntryIds(['x', 'y', 'a', 'b', 'c'], known)).toEqual([])
    expect(newEntryIds(['x', 'a', 'b', 'c', 'd'], known)).toEqual(['d'])
    expect(newEntryIds(['a', 'c', 'd'], known)).toEqual(['d'])
    expect(newEntryIds(['a', 'b', 'd'], known)).toEqual(['d'])
    expect(newEntryIds(['a', 'c'], known)).toEqual([])
    expect(newEntryIds(['x', 'y'], known)).toEqual([])
  })

  it('computes reveal scroll deltas for hidden, tall, and visible entries', () => {
    expect(revealDelta(400, 100, 80)).toBe(0)
    expect(revealDelta(400, -120, 80)).toBe(-280)
    expect(revealDelta(400, 500, 80)).toBe(340)
    expect(revealDelta(400, 120, 520)).toBe(120)
    expect(revealDelta(0, 120, 80)).toBe(0)
  })
})

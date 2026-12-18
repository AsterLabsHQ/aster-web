import { describe, expect, it, vi } from 'vitest'
import { avatarTints } from '../../packages/tokens/src/index'
import { avatarInitial, avatarTint } from '../../packages/ui/src/avatar'

describe('avatarTint', () => {
  it('rejects a missing tint in the generated inventory', () => {
    const lookup = vi.spyOn(avatarTints, 'at').mockReturnValueOnce(undefined)
    try {
      expect(() => avatarTint('member-1')).toThrow('AVATAR_TINT_INVARIANT')
    } finally {
      lookup.mockRestore()
    }
  })

  it('pins the UTF-16 FNV-1a mapping', () => {
    expect(avatarTint('member-1')).toBe(4)
    expect(avatarTint('🚀')).toBe(3)
  })

  it('returns a stable tint in 1..6 for the same member id', () => {
    const ids = [
      '',
      'member-1',
      'user_abc_123',
      '00000000-0000-4000-8000-000000000001',
      '成员-林徽因',
    ]
    for (const id of ids) {
      const first = avatarTint(id)
      expect(avatarTints).toContain(first)
      expect(avatarTint(id)).toBe(first)
      expect(avatarTint(id)).toBe(first)
    }
  })

  it('distributes 1,000 member ids across all six tints', () => {
    const counts = new Map<number, number>(avatarTints.map((t) => [t, 0]))
    for (let i = 0; i < 1000; i += 1) {
      const tint = avatarTint(`member-${String(i)}`)
      expect(tint).toBeGreaterThanOrEqual(1)
      expect(tint).toBeLessThanOrEqual(6)
      counts.set(tint, (counts.get(tint) ?? 0) + 1)
    }
    for (const tint of avatarTints) {
      const count = counts.get(tint) ?? 0
      expect(count).toBeGreaterThan(100)
      expect(count).toBeLessThan(240)
    }
  })
})

describe('avatarInitial', () => {
  it('keeps CJK characters as-is', () => {
    expect(avatarInitial('林徽因')).toBe('林')
    expect(avatarInitial('张三')).toBe('张')
  })

  it('uppercases Latin letters including diacritics', () => {
    expect(avatarInitial('alice')).toBe('A')
    expect(avatarInitial('Bob')).toBe('B')
    expect(avatarInitial('étoile')).toBe('É')
    expect(avatarInitial('e\u0301toile')).toBe('E\u0301')
  })

  it('preserves full emoji grapheme clusters', () => {
    expect(avatarInitial('🚀 Rocket')).toBe('🚀')
    expect(avatarInitial('👩‍💻 Alice')).toBe('👩‍💻')
  })

  it('returns ? for empty or whitespace-only names', () => {
    expect(avatarInitial('')).toBe('?')
    expect(avatarInitial('   ')).toBe('?')
    expect(avatarInitial('\t\n ')).toBe('?')
  })

  it('trims leading whitespace before reading the first grapheme', () => {
    expect(avatarInitial('  alice')).toBe('A')
    expect(avatarInitial('\n\t 林清浅')).toBe('林')
    expect(avatarInitial('   🚀')).toBe('🚀')
  })
})

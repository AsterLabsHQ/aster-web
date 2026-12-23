import { expect, it } from 'vitest'
import { passwordFault } from '../../domains/identity/src/password'

it('counts characters for the minimum and UTF-8 bytes for the maximum', () => {
  expect(passwordFault('a'.repeat(9))).toBe('short')
  expect(passwordFault('a'.repeat(10))).toBeUndefined()
  expect(passwordFault('😀'.repeat(9))).toBe('short')
  expect(passwordFault('密'.repeat(10))).toBeUndefined()
  expect(passwordFault('a'.repeat(256))).toBeUndefined()
  expect(passwordFault('a'.repeat(257))).toBe('long')
  expect(passwordFault('é'.repeat(128))).toBeUndefined()
  expect(passwordFault('é'.repeat(129))).toBe('long')
  expect(passwordFault('密'.repeat(85))).toBeUndefined()
  expect(passwordFault('密'.repeat(86))).toBe('long')
  expect(passwordFault('😀'.repeat(64))).toBeUndefined()
  expect(passwordFault('😀'.repeat(65))).toBe('long')
})

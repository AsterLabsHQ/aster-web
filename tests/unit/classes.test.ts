import { expect, expectTypeOf, it } from 'vitest'
import { cn } from '../../packages/ui/src/cn'
import { usePrefersReducedMotion } from '../../packages/ui/src/motion'

it('merges named scales independently of semantic foregrounds', () => {
  expect(cn('text-body text-foreground', 'text-title')).toBe(
    'text-foreground text-title',
  )
  expect(
    cn(
      'h-control-xs rounded-type-sm shadow-raised',
      'h-control-lg rounded-xl shadow-floating',
    ),
  ).toBe('h-control-lg rounded-xl shadow-floating')
  expect(
    cn('z-dialog duration-fast ease-enter', 'z-toast duration-base ease-exit'),
  ).toBe('z-toast duration-base ease-exit')
  expect(
    cn('size-control-xs animate-spin', 'size-control-md animate-pulse'),
  ).toBe('size-control-md animate-pulse')
  expect(cn('animate-pulse', 'animate-none')).toBe('animate-none')
  expect(cn('delay-intent', 'delay-150')).toBe('delay-150')
  expect(cn('delay-150', 'delay-intent')).toBe('delay-intent')
})

it('exports usePrefersReducedMotion with a boolean signature', () => {
  expectTypeOf(usePrefersReducedMotion).toEqualTypeOf<() => boolean>()
})

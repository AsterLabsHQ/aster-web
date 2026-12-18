import type { ReactElement } from 'react'
import { expectTypeOf, it } from 'vitest'
import type { TooltipProps } from '../../packages/ui/src/tooltip'

it('requires a name for an icon and preserves a visible text name', () => {
  type Help = { content: string }
  type Icon = Help & { icon: 'Star' }
  expectTypeOf<Help & { children: ReactElement }>().not.toExtend<TooltipProps>()
  expectTypeOf<Icon>().not.toExtend<TooltipProps>()
  expectTypeOf<Icon & { label: string }>().toExtend<TooltipProps>()
  expectTypeOf<Help & { children: string }>().toExtend<TooltipProps>()
  expectTypeOf<
    Help & { children: string; label: string }
  >().not.toExtend<TooltipProps>()
})

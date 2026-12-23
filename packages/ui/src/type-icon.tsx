import type { WorkItemType } from '@aster/tokens'
import {
  Bookmark,
  Bug,
  ChartColumn,
  CircleCheck,
  Flag,
  House,
  ListTodo,
  RefreshCw,
  type IconName,
} from '@aster/ui/icons'
import { cva } from 'class-variance-authority'
import { Glyph } from './glyph'

const glyphs = {
  home: House,
  requirement: CircleCheck,
  defect: Bug,
  task: ListTodo,
  iteration: RefreshCw,
  version: Bookmark,
  topic: Flag,
  chart: ChartColumn,
} satisfies Record<WorkItemType, typeof House>

const tile = cva(
  'inline-flex shrink-0 items-center justify-center text-type-foreground',
  {
    variants: {
      size: {
        sm: 'size-4.5 rounded-type-sm',
        md: 'size-5.5 rounded-sm',
        lg: 'size-6 rounded-sm',
      },
      type: {
        home: 'bg-type-home',
        requirement: 'bg-type-requirement',
        defect: 'bg-type-defect',
        task: 'bg-type-task',
        iteration: 'bg-type-iteration',
        version: 'bg-type-version',
        topic: 'bg-type-topic',
        chart: 'bg-type-chart',
      },
    },
  },
)

type Size = 'sm' | 'md' | 'lg'

export function TypeIcon({
  type,
  size = 'md',
  'aria-label': label,
}: {
  type: WorkItemType
  size?: Size
  'aria-label'?: string
}) {
  const Glyph = glyphs[type]
  const accessible = Boolean(label?.trim())
  return (
    <span
      className={tile({ type, size })}
      role={accessible ? 'img' : undefined}
      aria-label={accessible ? label : undefined}
      aria-hidden={accessible ? undefined : true}
    >
      <Glyph size={size === 'sm' ? 'xs' : 'sm'} />
    </span>
  )
}

// The tile of a space, with the symbol that its people chose.
export function SpaceIcon({ icon }: { icon: IconName }) {
  return (
    <span className={tile({ type: 'home', size: 'lg' })} aria-hidden="true">
      <Glyph name={icon} size="sm" />
    </span>
  )
}

import { User } from '@aster/ui/icons'
import { StatusDot } from './badge'
import { CellAvatar } from './cell-value'
import { Glyph } from './glyph'
import type { BoardColumnData } from './board-data'

export function NobodyAvatar() {
  return (
    <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-dashed text-muted-foreground">
      <User size="xs" />
    </span>
  )
}

export function ColumnMark({ mark }: { mark: BoardColumnData['mark'] }) {
  if (!mark) return null
  switch (mark.kind) {
    case 'option':
      return <StatusDot hue={mark.hue} />
    case 'icon':
      return <Glyph name={mark.icon} />
    case 'person':
      return <CellAvatar person={mark} />
    case 'unassigned':
      return <NobodyAvatar />
  }
}

import { GridHint, CellValue, cellLabel } from '@aster/ui'
import { createContext, use } from 'react'
import type { CellContent } from './types'

export const Editing = createContext(false)

type Props = {
  cell: CellContent
  width: number
  emptyText: string
  pending?: boolean | undefined
}

export function Content({
  active,
  cell,
  width,
  emptyText,
  pending = false,
  errorText,
  onLinkPress,
}: Props & {
  active: boolean
  errorText?: string | undefined
  onLinkPress: (assistive: boolean) => boolean
}) {
  const suppressLink = cell.kind === 'link' && use(Editing)
  function openLink(assistive: boolean) {
    if (cell.kind !== 'link') return
    if (onLinkPress(assistive)) cell.onOpen()
  }
  return (
    <GridHint
      onOpen={cell.kind === 'link' && !suppressLink ? openLink : undefined}
      active={active}
      label={errorText ?? cellLabel(cell, emptyText)}
    >
      <CellValue
        cell={cell}
        width={width}
        emptyText={emptyText}
        pending={pending}
      />
    </GridHint>
  )
}

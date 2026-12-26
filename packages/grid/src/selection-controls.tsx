import { useSelectionRange } from './row-lookup'
import { BulkBar, type GridBulkBar, GridCheckbox } from '@aster/ui'
import { createContext, useContext, useLayoutEffect, useState } from 'react'
import {
  checkboxInterval,
  rowInterval,
  type ClickedRow,
  clearSelection,
  headerState,
  isSelected,
  selectAll,
  setRow,
  setRows,
  type GridSelection,
} from './row-selection'
import type { GridProps } from './types'
import type { CellRange } from './range'

export const PendingCheckbox = createContext<string | undefined>(undefined)
export function RowCheckbox({
  id,
  ...checkbox
}: React.ComponentProps<typeof GridCheckbox> & { id: string }) {
  return (
    <GridCheckbox
      label={checkbox.label}
      checked={checkbox.checked}
      onToggle={checkbox.onToggle}
      busy={useContext(PendingCheckbox) === id}
    />
  )
}

export const SelectionContext = createContext<{
  selection: GridSelection
  checked: boolean | 'mixed'
  bulkBar?: GridBulkBar | undefined
  clear?: () => void
}>({ selection: clearSelection(), checked: false })

export function SelectionBar({ focus }: { focus: () => void }) {
  const { checked, bulkBar, clear } = useContext(SelectionContext)
  if (!bulkBar || !clear) return null
  return (
    <BulkBar
      bar={bulkBar}
      open={checked !== false}
      onReturn={focus}
      onClear={clear}
    />
  )
}

function checkboxState(checked: boolean | 'mixed') {
  return checked === 'mixed' ? 'indeterminate' : checked
}

export function SelectionHeader({
  label,
  disabled,
  toggle,
  project,
}: {
  label: string
  disabled: boolean
  toggle: (shift: boolean) => void
  project: (selection: GridSelection) => void
}) {
  const { selection, checked } = useContext(SelectionContext)
  useLayoutEffect(() => {
    project(selection)
  }, [project, selection])
  return (
    <GridCheckbox
      label={label}
      disabled={disabled}
      checked={checkboxState(checked)}
      onToggle={toggle}
    />
  )
}

function createCommands() {
  let current: Commands | undefined
  function read() {
    if (!current) throw Error('GRID_SELECTION')
    return current
  }
  return {
    publish(next: Commands) {
      current = next
    },
    selection: () => read().selection,
    click: (index: number, id: string, shift: boolean) => {
      read().click(index, id, shift)
    },
    key: (row: number, range: CellRange | undefined, force: boolean) => {
      read().key(row, range, force)
    },
    toggle: () => {
      read().toggle()
    },
    all: () => {
      read().all()
    },
    cancel: () => {
      read().cancel()
    },
  }
}

type Commands = {
  selection: GridSelection
  click: (index: number, id: string, shift: boolean) => void
  key: (row: number, range: CellRange | undefined, force: boolean) => void
  toggle: () => void
  all: () => void
  cancel: () => void
}

// Rows can load while `getRow` stays the same. Only the revision tells.
type Rows<Row> = Pick<GridProps<Row>, 'rowCount' | 'getRow' | 'layoutRevision'>

function* loadedRowIds<Row>({ rowCount, getRow }: Rows<Row>) {
  for (let index = 0; index < rowCount; index++) {
    const row = getRow(index)
    if (row?.kind === 'item') yield row.id
  }
}

export function useRowSelection<Row>(props: GridProps<Row>) {
  const { selection, itemCount, getRow, rowCount } = props
  const { resultKey, layoutRevision } = props
  const rows: Rows<Row> = { rowCount, getRow, layoutRevision }
  const [commands] = useState(createCommands)
  const [pointer] = useState(() => {
    let anchor: ClickedRow | undefined

    return {
      anchor: () => anchor,
      remember(next?: ClickedRow) {
        anchor = next
      },
    }
  })
  const { busy, cancel, change, select } = useSelectionRange(props)
  useLayoutEffect(() => {
    pointer.remember()
  }, [pointer, resultKey])
  useLayoutEffect(() => {
    const anchor = pointer.anchor()
    if (
      anchor &&
      (anchor.index >= rowCount || getRow(anchor.index)?.id !== anchor.id)
    ) {
      pointer.remember()
      cancel()
    }
  }, [pointer, rowCount, getRow, layoutRevision, cancel])
  function all() {
    if (itemCount > 0) change(selectAll())
  }
  const checked = headerState(selection, itemCount, () => loadedRowIds(rows))
  function toggle() {
    if (!itemCount) return
    change(checked === true ? clearSelection() : selectAll())
  }
  function key(row: number, range: CellRange | undefined, force: boolean) {
    if (row < 0) return
    const { ids } = rowInterval(getRow, range?.top ?? row, range?.bottom ?? row)
    if (ids && ids.length > 0)
      change(
        setRows(
          selection,
          ids,
          force || !ids.every((id) => isSelected(selection, id)),
          itemCount,
        ),
      )
  }
  function click(index: number, id: string, shift: boolean) {
    const checked = !isSelected(selection, id)
    const target = { index, id }
    const interval = checkboxInterval(
      getRow,
      shift ? pointer.anchor() : undefined,
      target,
    )
    pointer.remember(target)
    if (!interval) {
      change(setRow(selection, id, checked, itemCount))
      return
    }
    select(interval, id, checked, props.rowIds)
  }
  useLayoutEffect(() => {
    commands.publish({ selection, key, all, toggle, click, cancel })
  })
  return {
    busy,
    commands,
    context: {
      selection,
      bulkBar: props.bulkBar,
      clear: () => {
        change(clearSelection())
      },
      checked,
    },
  }
}

import { GridHeaderLabel, Menu, MenuItem, ResizeHandle } from '@aster/ui'
import type { Track } from './grid-row'
import type { GridView, SurfaceProps } from './use-grid'

// The name of a column, how it sorts, and the ways to make it wider.
export function HeaderCell<Row>({
  props,
  grid,
  track: { definition: c, width },
  column,
  disabled,
  onMenu,
  onResizeEnd,
}: {
  readonly props: Pick<
    SurfaceProps<Row>,
    | 'narrowLabel'
    | 'onColumnResize'
    | 'resizeLabel'
    | 'resizeMenu'
    | 'widenLabel'
  >
  readonly grid: Pick<
    GridView<Row>,
    | 'activeColumn'
    | 'handle'
    | 'menuColumn'
    | 'root'
    | 'setMenuColumn'
    | 'setPreview'
  >
  readonly track: Track<Row>
  readonly column: number
  readonly disabled: boolean
  readonly onMenu: () => void
  readonly onResizeEnd: () => void
}) {
  const { attach: attachHandle } = grid.handle
  function commit(next: number) {
    props.onColumnResize(c.id, next)
  }
  function resize(next: number | undefined) {
    grid.setPreview(next === undefined ? undefined : { id: c.id, width: next })
  }
  function exitResize() {
    onResizeEnd()
  }
  function narrow() {
    commit(Math.max(c.minWidth, width - 8))
  }
  function widen() {
    commit(Math.min(c.maxWidth, width + 8))
  }
  const menu = props.resizeMenu(c.header)
  return (
    <>
      <GridHeaderLabel
        sort={c.sort}
        onSort={c.onSort}
        disabled={disabled}
        align={c.align}
      >
        {c.header}
      </GridHeaderLabel>
      <Menu
        inGrid
        gridRef={grid.root.ref}
        open={grid.menuColumn === c.id}
        onOpenChange={(open) => {
          if (open || grid.menuColumn === c.id) {
            onMenu()
            grid.setMenuColumn(open ? c.id : undefined)
          }
        }}
        label={menu}
        trigger={menu}
      >
        <MenuItem disabled={width <= c.minWidth} onSelect={narrow}>
          {props.narrowLabel}
        </MenuItem>
        <MenuItem disabled={width >= c.maxWidth} onSelect={widen}>
          {props.widenLabel}
        </MenuItem>
      </Menu>
      <ResizeHandle
        ref={column === Math.max(1, grid.activeColumn) ? attachHandle : null}
        width={width}
        min={c.minWidth}
        max={c.maxWidth}
        label={props.resizeLabel(c.header)}
        onPreview={resize}
        onCommit={commit}
        onExit={exitResize}
      />
    </>
  )
}

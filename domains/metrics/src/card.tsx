import { useMessages } from '@aster/i18n/metrics'
import {
  Block,
  Description,
  ErrorMessage,
  FormSkeleton,
  Menu,
  MenuItem,
  MenuSeparator,
  MetricTile,
  useOpening,
  type MenuProps,
  type ReturnFocus,
} from '@aster/ui'
import { useState } from 'react'
import { DeleteDialog } from './confirm'
import type { MetricChart, MetricFailure } from './data/api'
import { useBoardWrites } from './data/writes'
import { placement, reposition, type Tile } from './layout'
import type { BoardContext } from './ports'
import { Report } from './report'
import { useReason } from './reasons'

type CardProps = {
  context: BoardContext
  rows: readonly Tile[]
  index: number
  tile: Tile
  edit: (chart: MetricChart, focus: ReturnFocus) => void
}

function Controls({
  context,
  rows,
  index,
  tile: { chart, layout },
  edit,
  onError,
}: CardProps & {
  onError: (failure?: MetricFailure) => void
}) {
  const { board, api, names } = context
  const t = useMessages()
  const label = t('mbChartMenu', { name: chart.name })
  const [trigger] = useState<NonNullable<MenuProps['triggerRef']>>({
    current: null,
  })
  const { now, start } = useOpening<MetricChart>()
  const [busy, setBusy] = useState(false)
  const { saveChart, removeChart } = useBoardWrites(
    api,
    names.projectId,
    board.id,
  )
  function place(action: 'width' | 'up' | 'down') {
    const next = placement(rows, index, action)
    const input = next && reposition(chart, next)
    if (!input || busy) return
    onError()
    setBusy(true)
    void saveChart(chart, input).then((result) => {
      setBusy(false)
      if (result && typeof result.saved === 'string') onError(result.saved)
    })
  }
  return (
    <>
      <Menu
        label={label}
        triggerRef={trigger}
        align="end"
        trigger={{ iconOnly: true, icon: 'Ellipsis', label, disabled: busy }}
      >
        {chart.available && (
          <>
            <MenuItem
              onSelect={() => {
                edit(chart, trigger)
              }}
            >
              {t('mbEdit')}
            </MenuItem>
            {chart.query && chart.source && chart.display && (
              <>
                <MenuItem
                  onSelect={() => {
                    place('width')
                  }}
                >
                  {layout.wide ? t('mbHalf') : t('mbWide')}
                </MenuItem>
                <MenuItem
                  disabled={!placement(rows, index, 'up')}
                  onSelect={() => {
                    place('up')
                  }}
                >
                  {t('reorderUp')}
                </MenuItem>
                <MenuItem
                  disabled={!placement(rows, index, 'down')}
                  onSelect={() => {
                    place('down')
                  }}
                >
                  {t('reorderDown')}
                </MenuItem>
              </>
            )}
            <MenuSeparator />
          </>
        )}
        <MenuItem
          tone="destructive"
          onSelect={() => {
            start(chart, trigger)
          }}
        >
          {t('mbDelete')}
        </MenuItem>
      </Menu>
      {now && (
        <DeleteDialog
          key={now.number}
          opening={now}
          title={t('mbDeleteChart')}
          item={now.value}
          remove={removeChart}
        />
      )}
    </>
  )
}

export function ChartCard({ context, rows, index, tile, edit }: CardProps) {
  const t = useMessages()
  const reason = useReason()
  const [error, setError] = useState<MetricFailure>()
  const { chart, layout } = tile
  return (
    <MetricTile
      wide={layout.wide}
      placeholder={
        <Block title={chart.name}>
          <FormSkeleton label={t('placesLoading')} />
        </Block>
      }
    >
      <Block
        title={chart.name}
        actions={
          context.board.canEdit && (
            <Controls
              context={context}
              rows={rows}
              index={index}
              tile={tile}
              edit={edit}
              onError={setError}
            />
          )
        }
      >
        {error && <ErrorMessage>{reason(error)}</ErrorMessage>}
        {chart.available && chart.display ? (
          <Report context={context} chart={chart} />
        ) : (
          <Description>{t('mbUnavailable')}</Description>
        )}
      </Block>
    </MetricTile>
  )
}

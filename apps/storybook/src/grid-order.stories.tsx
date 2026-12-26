import { Grid, isSelected, type DisplayRow } from '@aster/grid'
import { useMessages } from '@aster/i18n/stories'
import { Scope } from '@aster/ui'
import { useReorderLabels } from '@aster/work-items'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, waitFor, within } from 'storybook/test'
import { formArgs, type FormArgs } from './form-examples'
import { useRowSelection } from './grid-selection'
import { StoryLocale, useCountFormat, useRangeLabels } from './story-locale'

const titles = ['gridPlan', 'gridDashboard', 'gridFilters'] as const
type Title = (typeof titles)[number]

function ManualGrid() {
  const t = useMessages()
  const labels = useReorderLabels()
  const [items, setItems] = useState<readonly Title[]>(titles)
  const [collapsed, setCollapsed] = useState(false)
  const [width, setWidth] = useState(300)
  const { selection, onSelectionChange } = useRowSelection('planned')
  function getRow(index: number): DisplayRow<string> | undefined {
    if (index === 0)
      return {
        kind: 'group',
        id: 'planned',
        label: t('gridPlanned'),
        hue: 'blue',
        count: items.length,
        countLabel: t('gridItems', { count: items.length }),
        collapsed,
      }
    const id = items.at(index - 1)
    if (id !== undefined)
      return {
        kind: 'item',
        id,
        groupId: 'planned',
        row: t(id),
        expanded: false,
        depth: 0,
        expandable: false,
      }
  }
  return (
    <Grid
      label={t('gridByStatus')}
      columns={[
        {
          id: 'title',
          header: t('gridTitle'),
          rowHeader: true,
          width,
          minWidth: 180,
          maxWidth: 560,
          cell: (text: string) => ({ kind: 'text', text }),
        },
      ]}
      resultKey="planned"
      layoutRevision={items.join(',') + String(collapsed)}
      onColumnResize={(_id, size) => {
        setWidth(size)
      }}
      ordering={{
        labels,
        name: (row) => row,
        onMove: (chosen, place) => {
          const moving = items.filter((id) => isSelected(chosen, id))
          const others = items.filter((id) => !isSelected(chosen, id))
          const before = 'beforeId' in place
          const at = others.findIndex(
            (id) => id === (before ? place.beforeId : place.afterId),
          )
          others.splice(before ? at : at + 1, 0, ...moving)
          setItems(others)
          return Promise.resolve()
        },
      }}
      rowCount={collapsed ? 1 : items.length + 1}
      itemCount={items.length}
      getRow={getRow}
      rowIds={(start, end) =>
        Promise.resolve(items.slice(Math.max(0, start - 1), end - 1))
      }
      onRangeChange={() => undefined}
      onGroupToggle={() => {
        setCollapsed(!collapsed)
      }}
      onExpandToggle={() => undefined}
      selection={selection}
      onSelectionChange={onSelectionChange}
      selectRowLabel={(title) => t('gridSelectRow', { title })}
      selectAllLabel={t('gridSelectAll')}
      resizeLabel={(header) => t('gridResize', { header })}
      resizeMenu={(header) => t('gridColumnMenu', { header })}
      narrowLabel={t('gridNarrow')}
      widenLabel={t('gridWiden')}
      formatCount={useCountFormat()}
      formatRowNumber={(value) => t('metricNumber', { value })}
      emptyText={t('gridBlank')}
      rangeLabels={useRangeLabels()}
    />
  )
}

function Example({ locale, theme, density }: FormArgs) {
  return (
    <StoryLocale locale={locale}>
      <Scope theme={theme} density={density}>
        <ManualGrid />
      </Scope>
    </StoryLocale>
  )
}
const meta = {
  title: 'UI/GridOrder',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta

export const Grouped: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const name = zh ? '制定发布计划' : 'Prepare the release plan'
    const row = await canvas.findByRole('row', {
      name: /制定发布计划|Prepare the release plan/,
    })
    const grid = canvas.getByRole('grid')
    await userEvent.click(within(row).getByText(name))
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}')
    await waitFor(async () => {
      await expect(within(grid).getAllByRole('row').at(3)).toBe(row)
    })
    await userEvent.click(
      within(row).getByRole('button', {
        name: zh ? '移动' + name : 'Move ' + name,
      }),
    )
    await userEvent.click(
      await canvas.findByRole('menuitem', { name: zh ? '上移' : 'Move up' }),
    )
    await waitFor(async () => {
      await expect(within(grid).getAllByRole('row').at(2)).toBe(row)
      await expect(grid).toHaveFocus()
    })
  },
}

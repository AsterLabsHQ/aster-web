import { useState } from 'react'
import { StoryLocale, useCountFormat } from './story-locale'
import { useMessages } from '@aster/i18n'
import { Button, Scope, Stack, Tab, TabList, TabPanel, Tabs } from '@aster/ui'
import { Panel, ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor, within } from 'storybook/test'

function TabsExamples({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const formatCount = useCountFormat()
  const [view, setView] = useState<string | null>('table')
  const title = t('foundationPanel', {
    section: t('tabs'),
    theme: t(theme),
    density: t(density),
  })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <Stack className="gap-6">
          <Tabs value={view} onValueChange={setView} variant="view">
            <Stack className="gap-3">
              <TabList label={t('tabsViewList')}>
                <Tab
                  value="table"
                  count={0}
                  countLabel={t('tabCount', { count: 0 })}
                  formatCount={formatCount}
                >
                  {t('tabTable')}
                </Tab>
                <Tab
                  value="board"
                  count={3}
                  countLabel={t('tabCount', { count: 3 })}
                  formatCount={formatCount}
                >
                  {t('tabBoard')}
                </Tab>
                <Tab value="timeline">{t('tabTimeline')}</Tab>
                <Tab value="metrics" disabled>
                  {t('tabMetrics')}
                </Tab>
              </TabList>
              <TabPanel value="table">
                <p>{t('tabPanelTable')}</p>
              </TabPanel>
              <TabPanel value="board">
                <p>{t('tabPanelBoard')}</p>
              </TabPanel>
              <TabPanel value="timeline">
                <p>{t('tabPanelTimeline')}</p>
              </TabPanel>
            </Stack>
          </Tabs>
          <Tabs defaultValue="details" variant="section">
            <Stack className="gap-3">
              <TabList label={t('tabsSectionList')}>
                <Tab value="details">{t('tabDetails')}</Tab>
                <Tab
                  value="activity"
                  count={123}
                  countLabel={t('tabCount', { count: 123 })}
                  formatCount={formatCount}
                >
                  {t('tabActivity')}
                </Tab>
                <Tab
                  value="comments"
                  count={1}
                  countLabel={t('tabCount', { count: 1 })}
                  formatCount={formatCount}
                >
                  {t('tabComments')}
                </Tab>
              </TabList>
              <TabPanel value="details">
                <p>{t('tabPanelDetails')}</p>
              </TabPanel>
              <TabPanel value="activity">
                <p>{t('tabPanelActivity')}</p>
              </TabPanel>
              <TabPanel value="comments">
                <p>{t('tabPanelComments')}</p>
              </TabPanel>
            </Stack>
          </Tabs>
        </Stack>
      </Panel>
    </Scope>
  )
}

function Specimen() {
  return (
    <ThemePair>
      <StoryLocale locale="en">
        <TabsExamples theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <TabsExamples theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/Tabs',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    for (const name of ['Comments 1 item', '讨论评论 1 项']) {
      const tab = canvas.getByRole('tab', { name })
      await expect(within(tab).getByText('1')).toHaveAttribute(
        'aria-hidden',
        'true',
      )
    }
    for (const [
      table,
      board,
      timeline,
      metrics,
      boardPanel,
      timelinePanel,
      details,
      activity,
      activityPanel,
    ] of [
      [
        'Table',
        'Board 3 items',
        'Timeline',
        'Metrics',
        'Board view content',
        'Timeline view content',
        'Details',
        'Activity 123 items',
        'Activity stream content',
      ],
      [
        '表格',
        '看板 3 项',
        '时间线',
        '指标',
        '看板视图内容',
        '时间线视图内容',
        '基本信息',
        '动态记录 123 项',
        '动态流内容',
      ],
    ] as const) {
      const tableTab = canvas.getByRole('tab', { name: table })
      const boardTab = canvas.getByRole('tab', { name: board })
      await expect(within(boardTab).getByText('3')).toBeVisible()
      await expect(within(tableTab).queryByText('0')).toBeNull()
      const timelineTab = canvas.getByRole('tab', { name: timeline })
      const metricsTab = canvas.getByRole('tab', { name: metrics })
      await expect(tableTab).toHaveAttribute('aria-selected', 'true')
      await expect(tableTab).toHaveAttribute('data-active')
      await expect(metricsTab).toHaveAttribute('data-disabled')
      await userEvent.click(tableTab)
      await userEvent.keyboard('{ArrowRight}')
      await expect(boardTab).toHaveFocus()
      await userEvent.keyboard('{Enter}')
      await expect(boardTab).toHaveAttribute('aria-selected', 'true')
      await expect(boardTab).toHaveAttribute('data-active')
      await expect(canvas.getByText(boardPanel)).toBeVisible()
      await userEvent.click(timelineTab)
      await expect(timelineTab).toHaveAttribute('aria-selected', 'true')
      await expect(canvas.getByText(timelinePanel)).toBeVisible()

      const detailsTab = canvas.getByRole('tab', { name: details })
      const activityTab = canvas.getByRole('tab', { name: activity })
      await expect(within(activityTab).getByText('99+')).toBeVisible()
      await expect(detailsTab).toHaveAttribute('data-active')
      await userEvent.click(detailsTab)
      await userEvent.keyboard('{ArrowRight}')
      await expect(activityTab).toHaveFocus()
      await userEvent.keyboard('{Enter}')
      await expect(activityTab).toHaveAttribute('aria-selected', 'true')
      await expect(activityTab).toHaveAttribute('data-active')
      await expect(canvas.getByText(activityPanel)).toBeVisible()
    }
  },
}

function ShortTabs() {
  const t = useMessages()
  return (
    <Scope theme="dark" density="compact">
      <Tabs defaultValue="details" variant="section">
        <TabList label={t('tabsSectionList')}>
          <Tab value="details">{t('tabDetails')}</Tab>
          <Tab value="short">{t('tabShort')}</Tab>
        </TabList>
        <TabPanel value="details">{t('tabPanelDetails')}</TabPanel>
        <TabPanel value="short">{t('tabPanelComments')}</TabPanel>
      </Tabs>
    </Scope>
  )
}

export const ShortLabel: StoryObj<typeof meta> = {
  render: () => (
    <StoryLocale locale="en">
      <ShortTabs />
    </StoryLocale>
  ),
}

function ChangingList() {
  const t = useMessages()
  const [state, setState] = useState<'enabled' | 'disabled' | 'removed'>(
    'enabled',
  )
  const [selection, setSelection] = useState<string | null>('board')
  return (
    <Scope theme="light" density="comfortable">
      <Stack className="gap-3">
        <Button
          onClick={() => {
            setState('removed')
          }}
        >
          {t('tabRemove')}
        </Button>
        <Button
          onClick={() => {
            setState('disabled')
          }}
        >
          {t('tabDisable')}
        </Button>
        <Button
          onClick={() => {
            setState('enabled')
          }}
        >
          {t('tabRestore')}
        </Button>
        <Tabs defaultValue="board" onValueChange={setSelection}>
          <TabList label={t('tabsViewList')}>
            {state !== 'removed' && (
              <Tab value="board" disabled={state === 'disabled'}>
                {t('tabBoard')}
              </Tab>
            )}
          </TabList>
          <TabPanel value="board">{t('tabPanelBoard')}</TabPanel>
        </Tabs>
        <output>{selection === null ? t('tabNone') : t('tabBoard')}</output>
      </Stack>
    </Scope>
  )
}

export const NoSelection: StoryObj<typeof meta> = {
  render: () => (
    <StoryLocale locale="en">
      <ChangingList />
    </StoryLocale>
  ),
  play: async ({ canvas, userEvent }) => {
    const status = canvas.getByRole('status')
    for (const action of ['Remove tab', 'Disable tab']) {
      await expect(canvas.getByRole('tab', { name: 'Board' })).toHaveAttribute(
        'aria-selected',
        'true',
      )
      await userEvent.click(canvas.getByRole('button', { name: action }))
      await waitFor(async () => {
        await expect(status).toHaveTextContent('No selection')
        await expect(canvas.queryByRole('tabpanel')).toBeNull()
      })
      await userEvent.click(canvas.getByRole('button', { name: 'Restore tab' }))
      await userEvent.click(await canvas.findByRole('tab', { name: 'Board' }))
      await expect(status).toHaveTextContent('Board')
      await expect(canvas.getByRole('tabpanel')).toHaveTextContent(
        'Board view content',
      )
    }
  },
}

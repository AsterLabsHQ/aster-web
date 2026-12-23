import { useState } from 'react'
import { StoryLocale, useCountFormat } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import {
  Button,
  Scope,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  usePrefersReducedMotion,
} from '@aster/ui'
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
          <div data-testid={theme + '-tabs-view'}>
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
          </div>
          <div data-testid={theme + '-tabs-section'}>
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
          </div>
          <div data-testid={theme + '-tabs-segmented'}>
            <Tabs defaultValue="split" variant="segmented">
              <Stack className="gap-3">
                <TabList label={t('tabsSegmentedList')}>
                  <Tab value="table">{t('timelineModeTable')}</Tab>
                  <Tab value="split">{t('timelineModeSplit')}</Tab>
                  <Tab value="timeline">{t('timelineModeTimeline')}</Tab>
                </TabList>
                <TabPanel value="table" focusable={false}>
                  <p>{t('tabPanelTable')}</p>
                </TabPanel>
                <TabPanel value="split" focusable={false}>
                  <p>{t('tabPanelBoard')}</p>
                </TabPanel>
                <TabPanel value="timeline" focusable={false}>
                  <p>{t('tabPanelTimeline')}</p>
                </TabPanel>
              </Stack>
            </Tabs>
          </div>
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
      themeKey,
      viewList,
      sectionList,
      segmentedList,
      table,
      board,
      timeline,
      metrics,
      boardPanel,
      timelinePanel,
      details,
      activity,
      activityPanel,
      modeTable,
      modeSplit,
      modeTimeline,
    ] of [
      [
        'light',
        'View tabs',
        'Section tabs',
        'Layout modes',
        'Table',
        'Board 3 items',
        'Timeline',
        'Metrics',
        'Board view content',
        'Timeline view content',
        'Details',
        'Activity 123 items',
        'Activity stream content',
        'Table',
        'Table + Timeline',
        'Timeline',
      ],
      [
        'dark',
        '视图切换',
        '分区切换',
        '布局模式',
        '表格',
        '看板 3 项',
        '时间线',
        '指标',
        '看板视图内容',
        '时间线视图内容',
        '基本信息',
        '动态记录 123 项',
        '动态流内容',
        '仅表格',
        '表格与时间线',
        '仅时间线',
      ],
    ] as const) {
      const viewScope = within(canvas.getByTestId(themeKey + '-tabs-view'))
      const sectionScope = within(
        canvas.getByTestId(themeKey + '-tabs-section'),
      )
      const segmentedScope = within(
        canvas.getByTestId(themeKey + '-tabs-segmented'),
      )
      const viewTabList = viewScope.getByRole('tablist', { name: viewList })
      const sectionTabList = sectionScope.getByRole('tablist', {
        name: sectionList,
      })
      const segmentedTabList = segmentedScope.getByRole('tablist', {
        name: segmentedList,
      })
      await expect(
        within(viewTabList).queryByTestId('tabs-indicator'),
      ).toBeNull()
      await expect(
        within(sectionTabList).queryByTestId('tabs-indicator'),
      ).toBeNull()
      const indicator = within(segmentedTabList).getByTestId('tabs-indicator')
      await expect(indicator).toHaveAttribute('data-tabs-indicator', '')

      const tableTab = within(viewTabList).getByRole('tab', { name: table })
      const boardTab = within(viewTabList).getByRole('tab', { name: board })
      await expect(within(boardTab).getByText('3')).toBeVisible()
      await expect(within(tableTab).queryByText('0')).toBeNull()
      const timelineTab = within(viewTabList).getByRole('tab', {
        name: timeline,
      })
      const metricsTab = within(viewTabList).getByRole('tab', { name: metrics })
      await expect(tableTab).toHaveAttribute('aria-selected', 'true')
      await expect(tableTab).toHaveAttribute('data-active')
      await expect(metricsTab).toHaveAttribute('data-disabled')
      await userEvent.click(tableTab)
      await userEvent.keyboard('{ArrowRight}')
      await expect(boardTab).toHaveFocus()
      await userEvent.keyboard('{Enter}')
      await expect(boardTab).toHaveAttribute('aria-selected', 'true')
      await expect(boardTab).toHaveAttribute('data-active')
      await expect(
        viewScope.getByRole('tabpanel', { name: board }),
      ).toHaveTextContent(boardPanel)
      await userEvent.click(timelineTab)
      await expect(timelineTab).toHaveAttribute('aria-selected', 'true')
      await expect(
        viewScope.getByRole('tabpanel', { name: timeline }),
      ).toHaveTextContent(timelinePanel)

      const detailsTab = within(sectionTabList).getByRole('tab', {
        name: details,
      })
      const activityTab = within(sectionTabList).getByRole('tab', {
        name: activity,
      })
      await expect(within(activityTab).getByText('99+')).toBeVisible()
      await expect(detailsTab).toHaveAttribute('data-active')
      await userEvent.click(detailsTab)
      await userEvent.keyboard('{ArrowRight}')
      await expect(activityTab).toHaveFocus()
      await userEvent.keyboard('{Enter}')
      await expect(activityTab).toHaveAttribute('aria-selected', 'true')
      await expect(activityTab).toHaveAttribute('data-active')
      await expect(
        sectionScope.getByRole('tabpanel', { name: activity }),
      ).toHaveTextContent(activityPanel)

      const segTable = within(segmentedTabList).getByRole('tab', {
        name: modeTable,
      })
      const segSplit = within(segmentedTabList).getByRole('tab', {
        name: modeSplit,
      })
      const segTimeline = within(segmentedTabList).getByRole('tab', {
        name: modeTimeline,
      })
      await expect(segSplit).toHaveAttribute('aria-selected', 'true')
      await expect(segSplit).toHaveAttribute('data-active')
      const splitPanel = segmentedScope.getByRole('tabpanel', {
        name: modeSplit,
      })
      await expect(splitPanel).toHaveAttribute('tabindex', '-1')
      await expect(splitPanel).toHaveTextContent(boardPanel)
      await userEvent.click(segTable)
      await expect(segTable).toHaveAttribute('aria-selected', 'true')
      await userEvent.keyboard('{ArrowRight}{ArrowRight}')
      await expect(segTimeline).toHaveFocus()
      await userEvent.keyboard('{Enter}')
      await expect(segTimeline).toHaveAttribute('aria-selected', 'true')
      const segTimelinePanel = segmentedScope.getByRole('tabpanel', {
        name: modeTimeline,
      })
      await expect(segTimelinePanel).toHaveAttribute('tabindex', '-1')
      await expect(segTimelinePanel).toHaveTextContent(timelinePanel)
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

function MotionPreferenceProbe() {
  const t = useMessages()
  const reduced = usePrefersReducedMotion()
  return (
    <Scope theme="light" density="comfortable">
      <output>{t(reduced ? 'motionReduced' : 'motionStandard')}</output>
    </Scope>
  )
}

export const ReducedMotion: StoryObj<typeof meta> = {
  render: () => (
    <StoryLocale locale="en">
      <MotionPreferenceProbe />
    </StoryLocale>
  ),
  play: async ({ canvas }) => {
    const status = canvas.getByRole('status')
    await expect(status).toHaveTextContent(/Standard motion|Reduced motion/)
  },
}

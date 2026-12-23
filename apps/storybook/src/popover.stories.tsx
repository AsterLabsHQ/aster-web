import { useState } from 'react'
import { StoryLocale } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import { Box, Button, Inline, Popover, Scope, Stack } from '@aster/ui'
import { Panel, ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'

function PopoverExamples({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState<'idle' | 'applied' | 'reset'>('idle')
  const title = t('foundationPanel', {
    section: t('popovers'),
    theme: t(theme),
    density: t(density),
  })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <Stack className="gap-4">
          <Inline className="items-center gap-2">
            <Popover
              trigger={{
                label: t('popoverTrigger'),
                variant: 'outline',
                size: 'sm',
                icon: 'Funnel',
              }}
              title={t('popoverTitle')}
              open={open}
              onOpenChange={setOpen}
            >
              <Stack className="gap-3">
                <p>{t('popoverDescription')}</p>
                <Inline className="gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setStatus('applied')
                      setOpen(false)
                    }}
                  >
                    {t('popoverApply')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setStatus('reset')
                    }}
                  >
                    {t('popoverReset')}
                  </Button>
                </Inline>
              </Stack>
            </Popover>
            <Popover
              trigger={t('popoverHiddenTrigger')}
              title={t('popoverHiddenTitle')}
              titleHidden
              side="right"
            >
              <p>{t('popoverHiddenBody')}</p>
            </Popover>
            <Popover
              trigger={{
                icon: 'Settings',
                label: t('popoverIconTrigger'),
                iconOnly: true,
                variant: 'outline',
                size: 'xs',
              }}
              title={t('popoverIconTitle')}
              align="end"
            >
              <p>{t('popoverDescription')}</p>
            </Popover>
          </Inline>
          <output>
            {status === 'applied'
              ? t('popoverStatusApplied')
              : status === 'reset'
                ? t('popoverStatusReset')
                : t('popoverStatusIdle')}
          </output>
        </Stack>
      </Panel>
    </Scope>
  )
}

function Specimen() {
  return (
    <ThemePair>
      <StoryLocale locale="en">
        <PopoverExamples theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <PopoverExamples theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/Popover',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    for (const [
      triggerName,
      titleName,
      applyName,
      resetName,
      resetText,
      appliedText,
      hiddenTriggerName,
      hiddenTitleName,
    ] of [
      [
        'Filter options',
        'Filter workspace',
        'Apply filter',
        'Reset filter',
        'Filter reset',
        'Filter applied',
        'Quick info',
        'View metadata',
      ],
      [
        '筛选设置',
        '筛选工作区',
        '应用筛选',
        '重置筛选',
        '已重置筛选',
        '已应用筛选',
        '快捷信息',
        '视图元信息',
      ],
    ] as const) {
      const trigger = canvas.getByRole('button', { name: triggerName })
      await userEvent.click(trigger)
      const dialog = await canvas.findByRole('dialog', { name: titleName })
      await waitFor(async () => {
        await expect(dialog).toBeVisible()
      })
      const applyButton = canvas.getByRole('button', { name: applyName })
      const resetButton = canvas.getByRole('button', { name: resetName })
      await waitFor(async () => {
        await expect(applyButton).toHaveFocus()
      })
      await userEvent.tab()
      await expect(resetButton).toHaveFocus()
      await userEvent.keyboard('{Enter}')
      await expect(canvas.getByText(resetText)).toBeVisible()
      await userEvent.keyboard('{Escape}')
      await waitFor(async () => {
        await expect(
          canvas.queryByRole('dialog', { name: titleName }),
        ).toBeNull()
      })
      await waitFor(async () => {
        await expect(trigger).toHaveFocus()
      })

      await userEvent.keyboard('{Enter}')
      const reopened = await canvas.findByRole('dialog', { name: titleName })
      await waitFor(async () => {
        await expect(
          canvas.getByRole('button', { name: applyName }),
        ).toHaveFocus()
      })
      await userEvent.keyboard('{Enter}')
      await expect(canvas.getByText(appliedText)).toBeVisible()
      await waitFor(async () => {
        await expect(reopened).not.toBeInTheDocument()
      })
      await waitFor(async () => {
        await expect(trigger).toHaveFocus()
      })

      const hiddenTrigger = canvas.getByRole('button', {
        name: hiddenTriggerName,
      })
      await userEvent.click(hiddenTrigger)
      const hiddenDialog = await canvas.findByRole('dialog', {
        name: hiddenTitleName,
      })
      await waitFor(async () => {
        await expect(hiddenDialog).toBeVisible()
      })
      await userEvent.keyboard('{Escape}')
      await waitFor(async () => {
        await expect(hiddenTrigger).toHaveFocus()
      })
    }
  },
}
function OpenPopover({ controlled }: { controlled: boolean }) {
  const t = useMessages()
  const [open, setOpen] = useState(true)
  return (
    <Scope theme="dark" density="compact">
      <Popover
        trigger={t('popoverTrigger')}
        title={t('popoverTitle')}
        defaultOpen={controlled ? undefined : true}
        open={controlled ? open : undefined}
        onOpenChange={controlled ? setOpen : undefined}
      >
        <Button>{t('popoverApply')}</Button>
        {Array.from({ length: 40 }, (_, i) => (
          <Box key={i}>
            <p>{t('popoverDescription')}</p>
          </Box>
        ))}
        <Button>{t('popoverReset')}</Button>
      </Popover>
    </Scope>
  )
}

function Nested({ controlled }: { controlled: boolean }) {
  return (
    <Scope density="comfortable" theme="light">
      <StoryLocale locale="zh-CN">
        <OpenPopover controlled={controlled} />
      </StoryLocale>
    </Scope>
  )
}

const verifyOpen: NonNullable<StoryObj<typeof meta>['play']> = async ({
  canvas,
  userEvent,
}) => {
  const popup = await canvas.findByRole('dialog', { name: '筛选工作区' })
  const trigger = canvas.getByRole('button', { name: '筛选设置', hidden: true })
  await waitFor(async () => {
    await expect(popup).toBeVisible()
  })
  await waitFor(async () => {
    await expect(canvas.getByRole('button', { name: '应用筛选' })).toHaveFocus()
  })
  await userEvent.tab()
  await expect(canvas.getByRole('button', { name: '重置筛选' })).toHaveFocus()
  await userEvent.keyboard('{Escape}')
  await waitFor(async () => {
    await expect(popup).not.toBeInTheDocument()
    await expect(trigger).toHaveFocus()
  })
}

export const InitiallyOpen: StoryObj<typeof meta> = {
  render: () => <Nested controlled={false} />,
  play: verifyOpen,
}

export const ControlledOpen: StoryObj<typeof meta> = {
  render: () => <Nested controlled />,
  play: verifyOpen,
}

import { useState } from 'react'
import { StoryLocale } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import { IconButton, Inline, Scope, Stack } from '@aster/ui'
import { Panel, ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor, within } from 'storybook/test'

function IconButtonExamples({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const [following, setFollowing] = useState(false)
  const [copied, setCopied] = useState(false)
  const title = t('foundationPanel', {
    section: t('iconButtons'),
    theme: t(theme),
    density: t(density),
  })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <Stack className="gap-4">
          <Inline className="items-center gap-2">
            <IconButton
              icon="Star"
              label={t('iconButtonFollow')}
              variant="ghost"
              size="sm"
              pressed={following}
              onClick={() => {
                setFollowing((current) => !current)
              }}
            />
            <IconButton
              icon="Link"
              pressed={copied}
              onClick={() => {
                setCopied((value) => !value)
              }}
              label={t('iconButtonCopyLink')}
              variant="ghost"
              size="xs"
            />
            <IconButton
              icon="Ellipsis"
              label={t('iconButtonMore')}
              variant="ghost"
              size="md"
            />
          </Inline>
          <Inline className="items-center gap-2">
            <IconButton
              icon="Search"
              label={t('iconButtonSearch')}
              variant="outline"
              size="xs"
            />
            <IconButton
              icon="Maximize2"
              label={t('iconButtonExpand')}
              variant="outline"
              size="sm"
            />
            <IconButton
              icon="Pin"
              label={t('iconButtonNoTooltip')}
              variant="outline"
              size="md"
              tooltip={false}
            />
            <IconButton
              icon="Settings"
              label={t('iconButtonDisabled')}
              variant="outline"
              size="sm"
              disabled
              onClick={() => {
                setFollowing(true)
              }}
            />
          </Inline>
        </Stack>
      </Panel>
    </Scope>
  )
}

function Specimen() {
  return (
    <ThemePair>
      <StoryLocale locale="en">
        <IconButtonExamples theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <IconButtonExamples theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/IconButton',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByRole('img')).toBeNull()
    for (const [follow, disabled, plain] of [
      ['Follow item', 'Locked action', 'Pin view'],
      ['关注工作项', '已锁定操作', '固定视图'],
    ] as const) {
      const toggle = canvas.getByRole('button', { name: follow })
      await expect(toggle).toHaveAccessibleName(follow)
      await expect(
        canvas.getByRole('button', { name: plain }),
      ).toHaveAccessibleName(plain)
      await expect(toggle).toHaveAttribute('aria-pressed', 'false')
      await userEvent.click(toggle)
      await expect(toggle).toHaveAttribute('aria-pressed', 'true')
      await expect(
        within(toggle).getByText('', { selector: 'span' }),
      ).toHaveStyle({ borderWidth: '2px' })
      await userEvent.click(toggle)
      await expect(toggle).toHaveAttribute('aria-pressed', 'false')

      const locked = canvas.getByRole('button', { name: disabled })
      await expect(locked).toHaveAttribute('data-disabled')
      await userEvent.click(locked)
      await expect(toggle).toHaveAttribute('aria-pressed', 'false')
      await expect(toggle).not.toHaveAttribute('aria-describedby')
      await userEvent.hover(toggle)
      await expect(await canvas.findByRole('tooltip')).toHaveTextContent(follow)
      await userEvent.unhover(toggle)
      await waitFor(async () => {
        await expect(canvas.queryByRole('tooltip')).toBeNull()
      })
    }
  },
}

function HintControls() {
  const t = useMessages()
  return (
    <Scope theme="light" density="comfortable">
      <Inline className="items-center gap-2">
        <IconButton
          icon="Star"
          label={t('iconButtonFollow')}
          variant="ghost"
          size="sm"
        />
        <IconButton
          icon="Pin"
          label={t('iconButtonNoTooltip')}
          variant="outline"
          size="md"
          tooltip={false}
        />
      </Inline>
    </Scope>
  )
}

export const HintDelay: StoryObj<typeof meta> = {
  render: () => (
    <StoryLocale locale="en">
      <HintControls />
    </StoryLocale>
  ),
  play: async ({ canvas, userEvent }) => {
    const enabled = canvas.getByRole('button', { name: 'Follow item' })
    const optedOut = canvas.getByRole('button', { name: 'Pin view' })
    await userEvent.tab()
    await expect(enabled).toHaveFocus()
    await expect(await canvas.findByRole('tooltip')).toHaveTextContent(
      'Follow item',
    )
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByRole('tooltip')).toBeNull()
    })
    await userEvent.tab()
    await expect(optedOut).toHaveFocus()
    await expect(canvas.queryByRole('tooltip')).toBeNull()
  },
}

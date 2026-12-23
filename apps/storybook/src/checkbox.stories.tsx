import { useState } from 'react'
import { StoryLocale } from './story-locale'
import { useMessages } from '@aster/i18n/stories'
import { Checkbox, Inline, Scope, Stack } from '@aster/ui'
import { Panel, ThemePair } from '@aster/ui/foundations'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'

function CheckboxExamples({
  theme,
  density,
}: {
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
}) {
  const t = useMessages()
  const [selectAll, setSelectAll] = useState<boolean | 'indeterminate'>(
    'indeterminate',
  )
  const title = t('foundationPanel', {
    section: t('checkboxes'),
    theme: t(theme),
    density: t(density),
  })
  return (
    <Scope density={density} theme={theme}>
      <Panel title={title}>
        <Stack className="gap-3">
          <Checkbox label={t('checkboxUnchecked')} />
          <Checkbox label={t('checkboxChecked')} defaultChecked />
          <Checkbox
            label={t('checkboxIndeterminate')}
            checked={selectAll}
            onCheckedChange={setSelectAll}
          />
          <Checkbox
            label={t('checkboxDisabled')}
            disabled
            onCheckedChange={setSelectAll}
          />
          <Checkbox
            label={t('checkboxDisabledChecked')}
            defaultChecked
            disabled
          />
          <Inline className="items-center gap-2">
            <Checkbox label={t('checkboxHiddenLabel')} labelHidden />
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
        <CheckboxExamples theme="light" density="comfortable" />
      </StoryLocale>
      <StoryLocale locale="zh-CN">
        <CheckboxExamples theme="dark" density="compact" />
      </StoryLocale>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/Checkbox',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta

export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    for (const [unchecked, indeterminate, disabled, hidden] of [
      [
        'Include archived items',
        'Select all visible rows',
        'Locked by workflow rule',
        'Select row 1',
      ],
      [
        '包含已归档工作项',
        '全选当前可见行',
        '已由工作流规则锁定',
        '选择第 1 行',
      ],
    ] as const) {
      const box = canvas.getByRole('checkbox', { name: unchecked })
      await expect(box).toHaveAttribute('aria-checked', 'false')
      await expect(box).toHaveAttribute('data-unchecked')
      await userEvent.click(box)
      await expect(box).toHaveAttribute('aria-checked', 'true')
      await expect(box).toHaveAttribute('data-checked')
      await userEvent.click(box)
      await expect(box).toHaveAttribute('aria-checked', 'false')

      await userEvent.click(canvas.getByText(unchecked))
      await expect(box).toBeChecked()
      const mixed = canvas.getByRole('checkbox', { name: indeterminate })
      await expect(mixed).toHaveAttribute('aria-checked', 'mixed')
      await expect(mixed).toHaveAttribute('data-indeterminate')
      await userEvent.click(mixed)
      await expect(mixed).toHaveAttribute('aria-checked', 'true')
      await expect(mixed).toHaveAttribute('data-checked')
      await userEvent.click(mixed)
      await expect(mixed).toHaveAttribute('aria-checked', 'false')

      const locked = canvas.getByRole('checkbox', { name: disabled })
      await expect(locked).toHaveAttribute('data-disabled')
      await userEvent.click(locked)
      await expect(mixed).not.toBeChecked()

      const iconOnly = canvas.getByRole('checkbox', { name: hidden })
      await expect(iconOnly).toHaveAttribute('aria-checked', 'false')
      await userEvent.click(iconOnly)
      await expect(iconOnly).toHaveAttribute('aria-checked', 'true')
      await expect(iconOnly).toHaveFocus()
      await userEvent.keyboard(' ')
      await expect(iconOnly).not.toBeChecked()
      await expect(iconOnly).toHaveStyle({ width: '24px', height: '24px' })
    }
  },
}

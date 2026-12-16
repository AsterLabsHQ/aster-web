import { useState } from 'react'
import { LocaleProvider, useMessages } from '@aster/i18n'
import {
  Box,
  Button,
  Dialog,
  Grid,
  Inline,
  Input,
  Scope,
  Stack,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'

function Controls() {
  const t = useMessages()
  const [name, setName] = useState('')
  return (
    <Grid className="gap-4">
      <Box>
        <Input
          label={t('label')}
          value={name}
          error={name ? '' : t('invalid')}
          onChange={setName}
        />
      </Box>
      <Inline className="gap-2">
        <Button disabled>{t('title')}</Button>
        <Dialog
          trigger={t('about')}
          title={t('about')}
          description={t('description')}
          close={t('close')}
        />
      </Inline>
    </Grid>
  )
}
function Specimen() {
  return (
    <Stack className="gap-6">
      <LocaleProvider locale="en">
        <Scope density="comfortable" theme="light">
          <Controls />
        </Scope>
      </LocaleProvider>
      <LocaleProvider locale="zh-CN">
        <Scope density="compact" theme="dark">
          <Controls />
        </Scope>
      </LocaleProvider>
    </Stack>
  )
}
const meta = {
  title: 'UI/Foundation',
  component: Specimen,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Specimen>
export default meta
export const Overlay: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    for (const [label, open, title, error, height] of [
      [
        'Workspace name',
        'About Aster',
        'Workspace',
        'Enter a workspace name.',
        '40px',
      ],
      ['工作区名称', '关于 Aster', '工作区', '请输入工作区名称。', '32px'],
    ] as const) {
      const input = canvas.getByRole('textbox', { name: label })
      const trigger = canvas.getByRole('button', { name: open })
      const disabled = canvas.getByRole('button', { name: title })
      await expect(disabled).toHaveAttribute('data-disabled')
      await expect(input).toHaveAttribute('aria-invalid', 'true')
      await expect(input).toHaveAccessibleDescription(error)
      await userEvent.type(input, 'A')
      await expect(input).toHaveValue('A')
      await expect(input).toHaveAttribute('aria-invalid', 'false')
      await expect(input).not.toHaveAttribute('aria-describedby')
      await expect(canvas.queryByText(error)).toBeNull()
      await userEvent.click(trigger)
      const dialog = await canvas.findByRole('dialog', { name: open })
      await expect(dialog.closest('[data-overlay-host]')).not.toBeNull()
      await expect(dialog.closest('[data-theme]')).toBe(
        trigger.closest('[data-theme]'),
      )
      await expect(
        getComputedStyle(dialog).getPropertyValue('--row-h').trim(),
      ).toBe(height)
      await userEvent.keyboard('{Escape}')
      await waitFor(async () => {
        await expect(trigger).toHaveFocus()
      })
    }
  },
}

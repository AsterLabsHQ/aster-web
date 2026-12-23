import { useMessages } from '@aster/i18n/stories'
import {
  type ButtonProps,
  type ConfirmDialogProps,
  boardHold,
  Button,
  ConfirmDialog,
  Scope,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect, useState } from 'react'
import { expect, waitFor, within } from 'storybook/test'
import { formArgs, type FormArgs } from './form-examples'
import { StoryLocale } from './story-locale'

function Example({
  destructive = false,
  failing = false,
}: {
  destructive?: boolean
  failing?: boolean
}) {
  const t = useMessages()
  const [trigger, setTrigger] = useState<
    NonNullable<ConfirmDialogProps['returnFocus']>
  >({
    current: null,
  })
  const [open, setOpen] = useState(false)
  const [request, setRequest] = useState<'idle' | 'pending' | 'failed'>('idle')
  const label = destructive ? t('runCancel') : t('confirmPublishAction')
  useEffect(() => {
    if (request !== 'pending') return
    return boardHold(() => {
      setRequest('failed')
    })
  }, [request])
  const show: ButtonProps['onClick'] = (event) => {
    setTrigger({ current: event.currentTarget })
    setRequest('idle')
    setOpen(true)
  }
  function confirm() {
    if (failing && request === 'idle') setRequest('pending')
    else setOpen(false)
  }
  return (
    <>
      <Button onClick={show}>{label}</Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        returnFocus={trigger}
        title={destructive ? t('runConfirm') : t('confirmPublish')}
        description={destructive ? t('runChanges') : t('confirmAudience')}
        tone={destructive ? 'destructive' : 'primary'}
        cancelLabel={destructive ? t('runKeep') : t('confirmDraft')}
        confirmLabel={label}
        pending={request === 'pending' ? t('confirmPublishing') : undefined}
        error={request === 'failed' ? t('confirmRefusal') : undefined}
        onConfirm={confirm}
      />
    </>
  )
}

const meta = {
  title: 'UI/Confirm dialog',
  parameters: { layout: 'centered' },
  args: formArgs,
  decorators: [
    (Story, { args }) => (
      <StoryLocale key={args.locale} locale={args.locale}>
        <Scope theme={args.theme} density={args.density}>
          <Story />
        </Scope>
      </StoryLocale>
    ),
  ],
} satisfies Meta<FormArgs>
export default meta
type Story = StoryObj<FormArgs>

export const Primary: Story = {
  render: () => <Example />,
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole('button')
    await userEvent.click(trigger)
    const dialog = within(await canvas.findByRole('alertdialog'))
    await waitFor(async () => {
      await expect(
        dialog.getByRole('button', { name: /Publish|发布/ }),
      ).toHaveFocus()
    })
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(trigger).toHaveFocus()
    })
  },
}

export const Destructive: Story = {
  render: () => <Example destructive />,
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole('button')
    await userEvent.click(trigger)
    const dialog = within(await canvas.findByRole('alertdialog'))
    await waitFor(async () => {
      await expect(
        dialog.getByRole('button', { name: /Keep running|继续运行/ }),
      ).toHaveFocus()
    })
    await userEvent.keyboard('{Enter}')
    await waitFor(async () => {
      await expect(trigger).toHaveFocus()
    })
  },
}

export const Failing: Story = {
  render: () => <Example failing />,
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole('button')
    await userEvent.click(trigger)
    const dialog = within(await canvas.findByRole('alertdialog'))
    const publish = dialog.getByRole('button', { name: /Publish|发布/ })
    await userEvent.click(publish)
    await expect(await dialog.findByRole('alert')).toHaveTextContent(
      /Try again|请重试/,
    )
    await userEvent.click(publish)
    await waitFor(async () => {
      await expect(trigger).toHaveFocus()
    })
  },
}

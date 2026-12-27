import { useMessages } from '@aster/i18n/stories'
import { Select } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor, within } from 'storybook/test'
import { useState } from 'react'
import {
  formArgs,
  FormExample,
  popupGone,
  useFormChoices,
  type FormArgs,
} from './form-examples'

function Selects() {
  const t = useMessages()
  const { options, statuses } = useFormChoices()
  const [status, setStatus] = useState('active')
  const [stage, setStage] = useState('review')
  const [approval, setApproval] = useState('confirm')
  return (
    <>
      <Select
        label={t('gridStatus')}
        options={options.map((option) => ({
          ...option,
          hue: statuses.find(({ id }) => id === option.value)?.hue,
        }))}
        value={status}
        onValueChange={setStatus}
      />
      <Select
        label={t('formRouting')}
        options={[
          { value: 'confirm', label: t('formLong') },
          { value: 'review', label: t('gridReview') },
        ]}
        size="sm"
        value={approval}
        onValueChange={setApproval}
      />
      <Select
        label={t('formHistory')}
        options={options}
        value="done"
        disabled
        onValueChange={setStatus}
      />
      <Select
        label={t('gridStage')}
        labelHidden
        options={options}
        value={stage}
        error={t('formUnavailable')}
        onValueChange={setStage}
      />
    </>
  )
}

function Examples(settings: FormArgs) {
  return (
    <FormExample settings={settings}>
      <Selects />
    </FormExample>
  )
}
const meta = {
  title: 'UI/Select',
  component: Examples,
  args: formArgs,
} satisfies Meta<typeof Examples>
export default meta
export const All: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const trigger = canvas.getByRole('combobox', {
      name: zh ? '状态' : 'Status',
    })
    await userEvent.click(trigger)
    const selected = await canvas.findByRole('option', {
      name: zh ? '进行中' : 'In progress',
      selected: true,
    })
    await waitFor(async () => {
      await expect(selected).toBeVisible()
    })
    await expect(
      within(selected).getByText(zh ? '进行中' : 'In progress', {
        selector: '[data-subtle-tag="blue"] span',
      }),
    ).toBeVisible()
    await userEvent.keyboard('{End}{ArrowUp}{ArrowUp}{Enter}')
    await waitFor(async () => {
      await expect(trigger).toHaveFocus()
    })
    await expect(trigger).toHaveTextContent(zh ? '评审中' : 'In review')
    await expect(
      within(trigger).getByText(zh ? '评审中' : 'In review', {
        selector: '[data-subtle-tag="purple"] span',
      }),
    ).toBeVisible()
    await userEvent.keyboard('{Enter}')
    await canvas.findByRole('listbox')
    await userEvent.keyboard('{Home}{Escape}')
    await waitFor(async () => {
      await expect(trigger).toHaveFocus()
    })
    await expect(trigger).toHaveTextContent(zh ? '评审中' : 'In review')
    await userEvent.keyboard(zh ? '待' : 'p')
    await waitFor(async () => {
      await expect(trigger).toHaveTextContent(zh ? '待开始' : 'Planned')
    })
    await popupGone(canvas)
  },
}

function OpenStatus() {
  const t = useMessages()
  const { options } = useFormChoices()
  const [status, setStatus] = useState('active')
  const [open, setOpen] = useState(true)
  return open ? (
    <Select
      defaultOpen
      label={t('gridStatus')}
      options={options}
      value={status}
      onValueChange={setStatus}
      onOpenChange={setOpen}
    />
  ) : (
    <span>{options.find((option) => option.value === status)?.label}</span>
  )
}
export const Open: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings}>
      <OpenStatus />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const label = args.locale === 'zh-CN' ? '评审中' : 'In review'
    const option = await canvas.findByRole('option', { name: label })
    await userEvent.click(option)
    await waitFor(async () => {
      await expect(canvas.queryByRole('combobox')).toBeNull()
    })
    await expect(canvas.getByText(label)).toBeVisible()
  },
}

import { useMessages } from '@aster/i18n/stories'
import { OrderedList, type OrderedRow } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, fn, userEvent, waitFor } from 'storybook/test'
import { formArgs, FormExample, type FormArgs } from './form-examples'

const onAction = fn()
const onRemove = fn()
const save = fn((finish: () => void) => {
  finish()
})

function Entries() {
  const t = useMessages()
  const [ids, setIds] = useState<readonly string[]>(['tasks', 'stories'])
  const [busy, setBusy] = useState(false)
  function row(id: string): OrderedRow {
    const name = id === 'tasks' ? t('gridTask') : t('partType')
    return {
      id,
      name,
      icon: id === 'tasks' ? 'SquareCheck' : 'Layers',
      details: [t('entryHidden'), t('entryGroups')],
      actionLabel: t('fieldChange'),
      actionAriaLabel: t('fieldEdit', { name }),
      onAction,
      removeLabel: t('optionRemove', { name }),
      onRemove,
    }
  }
  return (
    <OrderedList
      label={t('entries')}
      rows={ids.map(row)}
      busy={busy}
      error={t('definitionFailed')}
      labels={{
        move: (name) => t('reorderMove', { name }),
        position: (name, position, total) =>
          t('reorderPosition', { name, position, total }),
        up: t('reorderUp'),
        down: t('reorderDown'),
      }}
      onReorder={(next) => {
        setIds(next)
        setBusy(true)
        save(() => {
          setBusy(false)
        })
      }}
    />
  )
}

function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="details">
      <Entries />
    </FormExample>
  )
}

const meta = {
  title: 'UI/OrderedList',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta

export const Default: StoryObj<typeof meta> = {
  play: async ({ canvas, args }) => {
    const zh = args.locale === 'zh-CN'
    const list = canvas.getByRole('region', {
      name: zh ? '导航入口' : 'Entries',
    })
    const grip = canvas.getByRole('button', {
      name: zh ? '移动任务' : 'Move Task',
    })
    save.mockImplementationOnce(() => undefined)
    await userEvent.tab()
    await expect(grip).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    await expect(canvas.getAllByRole('button').at(3)).toBe(grip)
    await expect(grip).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}{Enter}')
    await expect(canvas.queryByRole('menu')).toBeNull()
    await expect(save).toHaveBeenCalledOnce()
    await expect(canvas.getAllByRole('button').at(3)).toBe(grip)
    const [finish] = save.mock.calls[0] ?? []
    if (!finish) throw new Error('No order to save')
    finish()
    await waitFor(async () => {
      await expect(grip).not.toHaveAttribute('aria-disabled')
    })
    await expect(grip).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}')
    await expect(canvas.getAllByRole('button').at(0)).toBe(grip)
    await expect(grip).toHaveFocus()
    await userEvent.click(
      canvas.getByRole('button', {
        name: zh ? '编辑“任务”' : 'Edit “Task”',
      }),
    )
    await expect(onAction).toHaveBeenCalledOnce()
    await expect(list).toContainElement(canvas.getByRole('alert'))
  },
}

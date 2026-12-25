import { useMessages } from '@aster/i18n/stories'
import { OrderedList } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, fn, userEvent } from 'storybook/test'
import { formArgs, FormExample, type FormArgs } from './form-examples'

const onAction = fn()
const onRemove = fn()
const symbols = { tasks: 'SquareCheck', stories: 'Layers' } as const

function Entries() {
  const t = useMessages()
  const [ids, setIds] = useState<readonly string[]>(['tasks', 'stories'])
  const names = new Map([
    ['tasks', t('partTask')],
    ['stories', t('partType')],
  ])
  return (
    <OrderedList
      label={t('entries')}
      rows={ids.map((id) => {
        const name = names.get(id) ?? ''
        return {
          id,
          name,
          icon: id === 'tasks' ? symbols.tasks : symbols.stories,
          details: [t('entryHidden'), t('entryGroups')],
          actionLabel: t('fieldChange'),
          actionAriaLabel: t('fieldEdit', { name }),
          onAction,
          removeLabel: t('optionRemove', { name }),
          onRemove,
        }
      })}
      busy={false}
      error={t('definitionFailed')}
      labels={{
        move: (name) => t('reorderMove', { name }),
        position: (name, position, total) =>
          t('reorderPosition', { name, position, total }),
        up: t('reorderUp'),
        down: t('reorderDown'),
      }}
      onReorder={setIds}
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
    await userEvent.tab()
    await userEvent.keyboard('{ArrowDown}')
    // The focus stays with the row that moved.
    await expect(canvas.getAllByRole('button').at(3)).toHaveFocus()
    await userEvent.click(
      canvas.getByRole('button', {
        name: zh ? '编辑“任务”' : 'Edit “Task”',
      }),
    )
    await expect(onAction).toHaveBeenCalledOnce()
    await expect(list).toContainElement(canvas.getByRole('alert'))
  },
}

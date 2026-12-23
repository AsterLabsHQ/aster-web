import { useMessages } from '@aster/i18n/stories'
import { useViewLabels } from '@aster/work-items'
import { Scope } from '@aster/ui'
import {
  ViewToolbar,
  type ViewQuery,
  type PeopleSource,
} from '@aster/view-query'
import { useCallback, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor } from 'storybook/test'
import { useDateConfig } from './date-examples'
import {
  formArgs,
  popupGone,
  useLateAnswer,
  type FormArgs,
} from './form-examples'
import { useFields } from './view-examples'
import { StoryLocale } from './story-locale'
import { WorkItemView } from './work-item-view'

type Args = FormArgs & {
  example: 'grid' | 'panel' | 'narrow' | 'unknown' | 'empty' | 'saved'
}

function ToolbarStory({ theme, density, locale, example }: Args) {
  return (
    <StoryLocale locale={locale}>
      <div className="min-w-0">
        <Scope theme={theme} density={density}>
          <WorkItemView
            key={example + locale}
            locale={locale}
            example={example}
          />
        </Scope>
      </div>
    </StoryLocale>
  )
}

const meta = {
  title: 'UI/ViewToolbar',
  parameters: { layout: 'fullscreen' },
  component: ToolbarStory,
  args: formArgs,
} satisfies Meta<typeof ToolbarStory>
export default meta
type Story = StoryObj<typeof meta>

export const Empty: Story = {
  args: { example: 'empty' },
  play: async ({ canvas, args, userEvent }) => {
    const zh = args.locale === 'zh-CN'
    for (const name of zh
      ? ['筛选', '排序', '分组']
      : ['Filter', 'Sort', 'Group']) {
      const trigger = canvas.getByRole('button', { name })
      await userEvent.click(trigger)
      const search = await canvas.findByRole('combobox', {
        name: zh ? '搜索字段' : 'Search fields',
      })
      await waitFor(async () => {
        await expect(search).toHaveFocus()
        await expect(canvas.getByRole('dialog', { name })).toContainElement(
          search,
        )
        await expect(canvas.getAllByRole('dialog')).toHaveLength(1)
      })
      await userEvent.keyboard('{Escape}')
      await popupGone(canvas)
      await waitFor(async () => {
        await expect(trigger).toHaveFocus()
      })
    }
  },
}

export const SavedView: Story = { args: { example: 'saved' } }

export const WithGrid: Story = {
  args: { example: 'grid' },
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const filter = canvas.getByRole('button', {
      name: zh ? /^筛选/ : /^Filter/,
    })
    await userEvent.click(filter)
    await userEvent.click(
      await canvas.findByRole('option', { name: zh ? '状态' : 'Status' }),
    )
    await userEvent.click(
      await canvas.findByRole('option', { name: zh ? '已完成' : 'Done' }),
    )
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByRole('listbox')).toBeNull()
    })
    await userEvent.keyboard('{Escape}')
    await popupGone(canvas)
    await waitFor(async () => {
      await expect(canvas.getByRole('grid')).toHaveAttribute(
        'aria-rowcount',
        '101',
      )
    })
    const chip = canvas.getByRole('button', {
      name: zh ? '状态 是 已完成' : 'Status is Done',
    })
    await userEvent.click(chip)
    await waitFor(async () => {
      await expect(
        canvas.getByRole('combobox', {
          name: zh ? /状态.*运算符/ : /Status operator/,
        }),
      ).toBeVisible()
    })
    await userEvent.keyboard('{Escape}')
    await popupGone(canvas)
    await userEvent.keyboard('{Delete}')
    await waitFor(async () => {
      await expect(filter).toHaveFocus()
    })
  },
}

export const Panel: Story = {
  args: { example: 'panel' },
  play: async ({ canvas, args, userEvent }) => {
    const zh = args.locale === 'zh-CN'
    await userEvent.click(
      canvas.getByRole('button', { name: zh ? /^筛选/ : /^Filter/ }),
    )
    await userEvent.click(
      await canvas.findByRole('button', {
        name: zh ? '全部清除' : 'Clear all',
      }),
    )
    await userEvent.keyboard('{Escape}')
    await popupGone(canvas)
    await expect(
      canvas.getByRole('button', { name: zh ? '筛选' : 'Filter' }),
    ).toHaveFocus()
    await userEvent.click(
      canvas.getByRole('button', { name: zh ? '排序' : 'Sort' }),
    )
    await userEvent.click(
      await canvas.findByRole('option', { name: zh ? '状态' : 'Status' }),
    )
    const direction = await canvas.findByRole('combobox', {
      name: zh ? '状态的排序方向' : 'Direction for Status',
    })
    await waitFor(async () => {
      await expect(direction).toHaveFocus()
    })
    await userEvent.click(direction)
    await userEvent.click(
      await canvas.findByRole('option', {
        name: zh ? '按选项逆序' : 'Last to first',
      }),
    )
    await waitFor(async () => {
      await expect(canvas.queryByRole('listbox')).toBeNull()
    })
    await userEvent.keyboard('{Escape}')
    await popupGone(canvas)
    await expect(
      canvas.getByRole('button', {
        name: zh ? '排序 1 个字段' : 'Sort 1 field',
      }),
    ).toHaveFocus()
    await userEvent.click(
      canvas.getByRole('button', { name: zh ? '分组' : 'Group' }),
    )
    await userEvent.click(
      await canvas.findByRole('option', { name: zh ? '负责人' : 'Assignee' }),
    )
    await waitFor(async () => {
      await expect(canvas.queryByRole('listbox')).toBeNull()
      await expect(
        canvas.getByRole('button', { name: zh ? '添加分组' : 'Add group' }),
      ).toHaveFocus()
    })
    await userEvent.keyboard('{Escape}')
    await popupGone(canvas)
    await expect(
      canvas.getByRole('button', { name: zh ? '分组 1 层' : 'Group 1 level' }),
    ).toHaveFocus()
    await userEvent.click(
      canvas.getByRole('button', {
        name: zh ? '排序 1 个字段' : 'Sort 1 field',
      }),
    )
    await expect(
      await canvas.findByRole('combobox', {
        name: zh ? '状态的排序方向' : 'Direction for Status',
      }),
    ).toHaveTextContent(zh ? '按选项逆序' : 'Last to first')
    await userEvent.keyboard('{Escape}')
    await popupGone(canvas)
  },
}

export const Narrow: Story = {
  args: { example: 'narrow' },
  play: async ({ canvas, args, userEvent }) => {
    const zh = args.locale === 'zh-CN'
    const search = canvas.getByRole('button', {
      name: zh ? '搜索工作项' : 'Search work items',
    })
    await userEvent.click(search)
    await expect(await canvas.findByRole('searchbox')).toHaveFocus()
    await userEvent.keyboard('WEB-4{Enter}{Escape}')
    await expect(canvas.getByRole('searchbox')).toHaveValue('')
    await userEvent.keyboard('{Escape}')
    await expect(
      canvas.getByRole('button', {
        name: zh ? '搜索工作项' : 'Search work items',
      }),
    ).toHaveFocus()
  },
}

export const Unknown: Story = {
  args: { example: 'unknown' },
  play: async ({ canvas, args, userEvent }) => {
    const zh = args.locale === 'zh-CN'
    const first = canvas.getByRole('button', {
      name: zh ? /^未知字段/ : /^Unknown field/,
    })
    await userEvent.click(first)
    await canvas.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    await popupGone(canvas)
    await waitFor(async () => {
      await expect(first).toHaveFocus()
    })
    await userEvent.keyboard('{Backspace}')
    await expect(
      canvas.getByRole('button', {
        name: zh ? /^状态.*未知/ : /^Status.*Unknown/,
      }),
    ).toHaveFocus()
  },
}

function DelayedPanel({
  locale,
  search,
}: Pick<FormArgs, 'locale'> & { search?: PeopleSource['search'] }) {
  const t = useMessages()
  const { fields } = useFields()
  const answer = useLateAnswer<ViewQuery>({
    filter: { match: 'all', items: [] },
    text: '',
    sort: [],
    group: [],
  })
  const first = answer.sent.filter.items[0]
  return (
    <>
      <ViewToolbar
        label={t('viewToolbar')}
        fields={fields.map((field) =>
          search && field.type.kind === 'people'
            ? {
                ...field,
                type: {
                  ...field.type,
                  people: { ...field.type.people, search },
                },
              }
            : field,
        )}
        query={answer.received}
        onQueryChange={answer.submit}
        labels={useViewLabels()}
        dates={useDateConfig(locale)}
        maxConditions={8}
      />
      <output>{first && 'text' in first && first.text}</output>
    </>
  )
}

export const LateAnswer: Story = {
  args: { example: 'panel' },
  render: ({ locale, theme, density }) => (
    <StoryLocale locale={locale}>
      <Scope theme={theme} density={density}>
        <DelayedPanel key={locale} locale={locale} />
      </Scope>
    </StoryLocale>
  ),
  play: async ({ canvas, args, userEvent }) => {
    const zh = args.locale === 'zh-CN'
    await userEvent.click(
      canvas.getByRole('button', { name: zh ? /^筛选/ : /^Filter/ }),
    )
    await userEvent.click(
      await canvas.findByRole('option', { name: zh ? '标题' : 'Title' }),
    )
    const input = await canvas.findByRole('textbox', {
      name: zh ? '标题的值' : 'Title value',
    })
    await userEvent.type(input, 'a')
    await canvas.findByText(/^a$/)
    await userEvent.keyboard('b')
    await canvas.findByText(/^ab$/)
    await waitFor(async () => {
      await expect(
        canvas.getByRole('button', {
          name: zh ? '标题 包含 ab' : 'Title contains ab',
        }),
      ).toBeVisible()
    })
    await expect(input).toHaveValue('ab')
    await expect(input).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await popupGone(canvas)
    const chip = canvas.getByRole('button', {
      name: zh ? /^标题 包含/ : /^Title contains/,
    })
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}')
    await expect(chip).toHaveFocus()
    await userEvent.keyboard('{Delete}')
    await expect(chip).not.toBeInTheDocument()
    await expect(
      canvas.getByRole('button', { name: zh ? '筛选' : 'Filter' }),
    ).toHaveFocus()
  },
}

export const ChangedDirectory: Story = {
  args: { example: 'empty' },
  play: async ({ mount, args, userEvent }) => {
    const zh = args.locale === 'zh-CN'
    const query = zh ? '林' : 'L'
    const oldName = zh ? '周明远' : 'Maya Patel'
    const newName = zh ? '林予安' : 'Leo Park'
    const aborted = fn()
    let release: (() => void) | undefined
    const replacement: PeopleSource['search'] = (text) =>
      new Promise((resolve) => {
        release = () => {
          resolve(
            text === query
              ? [{ kind: 'person', id: 'leo', label: newName }]
              : [],
          )
        }
      })
    function Directory() {
      const [replaced, setReplaced] = useState(false)
      const previous = useCallback<PeopleSource['search']>((text, signal) => {
        if (text !== '') {
          signal.addEventListener('abort', aborted)
          setReplaced(true)
        }
        return Promise.resolve([{ kind: 'person', id: 'maya', label: oldName }])
      }, [])
      return (
        <DelayedPanel
          locale={args.locale}
          search={replaced ? replacement : previous}
        />
      )
    }
    const canvas = await mount(
      <StoryLocale locale={args.locale}>
        <Scope theme={args.theme} density={args.density}>
          <Directory />
        </Scope>
      </StoryLocale>,
    )
    await userEvent.click(
      canvas.getByRole('button', { name: zh ? '筛选' : 'Filter' }),
    )
    await userEvent.click(
      await canvas.findByRole('option', { name: zh ? '负责人' : 'Assignee' }),
    )
    await canvas.findByRole('option', { name: oldName })
    await userEvent.type(
      canvas.getByRole('combobox', { name: zh ? '搜索人员' : 'Search people' }),
      query,
    )
    await expect(aborted).toHaveBeenCalledTimes(1)
    await expect(canvas.queryByRole('option', { name: oldName })).toBeNull()
    release?.()
    await userEvent.click(await canvas.findByRole('option', { name: newName }))
    await waitFor(async () => {
      await expect(
        canvas.getByRole('button', {
          name: zh ? /^负责人 是 林予安/ : /^Assignee is Leo Park/,
        }),
      ).toBeVisible()
    })
  },
}

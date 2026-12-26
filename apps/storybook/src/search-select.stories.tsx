import { useMessages } from '@aster/i18n/stories'
import {
  Button,
  SearchSelect,
  timeZone,
  timeZones,
  type Choice,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { useState } from 'react'
import {
  formArgs,
  FormExample,
  popupGone,
  useFormChoices,
  type FormArgs,
} from './form-examples'

function Searches({ held = false }: { held?: boolean }) {
  const [released, setReleased] = useState(false)
  const t = useMessages()
  const { people, directory, labels, statuses } = useFormChoices()
  const [status, setStatus] = useState<Choice | null>(statuses[0])
  const [reviewers, setReviewers] = useState<readonly Choice[]>([
    people[1],
    people[3],
  ])
  const [assignee, setAssignee] = useState<Choice | null>(null)
  const [query, setQuery] = useState('')
  const [tags, setTags] = useState<readonly Choice[]>(statuses)
  const [type, setType] = useState<Choice | null>(null)
  const kinds = [
    { kind: 'option', id: 'task', icon: 'ListTodo', label: t('gridTask') },
    { kind: 'option', id: 'bug', icon: 'Bug', label: t('gridBug') },
    { kind: 'option', id: 'feature', label: t('gridFeature') },
  ] as const
  const phase =
    query === '!'
      ? 'failed'
      : !released && (held ? query.length > 0 : query.length === 1)
        ? 'searching'
        : 'ready'
  const results =
    phase === 'ready'
      ? people.filter((person) =>
          person.label.toLowerCase().includes(query.toLowerCase()),
        )
      : people
  return (
    <>
      <SearchSelect
        label={t('gridStatus')}
        labels={labels}
        placeholder={t('formEmpty')}
        items={statuses}
        value={status}
        onValueChange={setStatus}
        allowClear
      />
      <SearchSelect
        multiple
        label={t('gridReviewers')}
        labels={directory}
        placeholder={t('formEmpty')}
        items={people}
        value={reviewers}
        onValueChange={setReviewers}
        allowClear
      />
      <SearchSelect
        label={t('gridOwner')}
        labels={directory}
        placeholder={t('formEmpty')}
        items={results}
        search={{ query, onQueryChange: setQuery, phase }}
        value={assignee}
        onValueChange={setAssignee}
        allowClear
      />
      {held && (
        <Button
          onClick={() => {
            setReleased(true)
          }}
        >
          {t('gridReleaseLatest')}
        </Button>
      )}
      <SearchSelect
        multiple
        label={t('gridTags')}
        size="sm"
        labels={labels}
        placeholder={t('formEmpty')}
        items={statuses}
        value={tags}
        onValueChange={setTags}
      />
      <SearchSelect
        label={t('gridType')}
        size="sm"
        labels={labels}
        placeholder={t('formEmpty')}
        items={kinds}
        value={type}
        onValueChange={setType}
        error={t('formRequired')}
      />
      <SearchSelect
        label={t('gridCreator')}
        labelHidden
        disabled
        labels={directory}
        placeholder={t('formEmpty')}
        items={people}
        value={people[3]}
        onValueChange={setAssignee}
      />
    </>
  )
}

function Examples(settings: FormArgs) {
  return (
    <FormExample settings={settings}>
      <Searches />
    </FormExample>
  )
}
const meta = {
  title: 'UI/SearchSelect',
  component: Examples,
  args: formArgs,
} satisfies Meta<typeof Examples>
export default meta
type Story = StoryObj<typeof meta>
export const All: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const trigger = canvas.getByRole('combobox', {
      name: zh ? '状态' : 'Status',
    })
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(trigger)
    const input = await canvas.findByRole('combobox', {
      name: zh ? '筛选选项' : 'Filter options',
    })
    await waitFor(async () => {
      await expect(input).toHaveFocus()
    })
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await userEvent.keyboard('zzz')
    await waitFor(async () => {
      await expect(
        canvas.getByText(zh ? '无匹配结果' : 'No matches'),
      ).toBeVisible()
    })
    await userEvent.clear(input)
    await userEvent.keyboard(zh ? '完成' : 'don')
    await canvas.findByRole('option', { name: zh ? '已完成' : 'Done' })
    await userEvent.keyboard('{Enter}')
    await waitFor(async () => {
      await expect(trigger).toHaveFocus()
    })
    await expect(trigger).toHaveTextContent(zh ? '已完成' : 'Done')
    await userEvent.click(trigger)
    await userEvent.click(
      await canvas.findByRole('button', {
        name: zh ? '清空选择' : 'Clear selection',
      }),
    )
    await waitFor(async () => {
      await expect(trigger).toHaveTextContent(zh ? '待填' : 'To fill in')
    })
    await popupGone(canvas)
  },
}

export const Multiple: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const trigger = canvas.getByRole('combobox', {
      name: zh ? '评审人' : 'Reviewers',
    })
    await userEvent.click(trigger)
    const input = await canvas.findByRole('combobox', {
      name: zh ? '搜索成员' : 'Search people',
    })
    await waitFor(async () => {
      await expect(input).toHaveFocus()
    })
    const [leo, agent, maya] = canvas.getAllByRole('option')
    await expect(leo).toHaveAccessibleName(zh ? '林予安' : 'Leo Park')
    await expect(agent).toHaveAccessibleName(zh ? '发布助手' : 'Release agent')
    await expect(maya).toHaveAccessibleName(zh ? '周明远' : 'Maya Patel')
    await userEvent.keyboard('{Backspace}')
    await expect(agent).toHaveAttribute('aria-selected', 'false')
    await userEvent.click(
      canvas.getByRole('option', { name: zh ? '周明远' : 'Maya Patel' }),
    )
    await expect(canvas.getAllByRole('option')[2]).toBe(maya)
    await expect(maya).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(trigger).toHaveFocus()
    })
    await expect(trigger).toHaveTextContent(zh ? '周明远' : 'Maya Patel')
    const tags = canvas.getByRole('combobox', { name: zh ? '标签' : 'Labels' })
    await userEvent.click(tags)
    const blocked = await canvas.findByRole('option', {
      name: zh ? '受阻' : 'Blocked',
      selected: true,
    })
    await userEvent.click(blocked)
    await expect(blocked).toHaveAttribute('aria-disabled', 'true')
    await expect(blocked).toHaveAttribute('aria-selected', 'false')
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(tags).toHaveFocus()
    })
    await popupGone(canvas)
  },
}

export const Directory: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    const trigger = canvas.getByRole('combobox', {
      name: zh ? '负责人' : 'Assignee',
    })
    await userEvent.click(trigger)
    const input = await canvas.findByRole('combobox', {
      name: zh ? '搜索成员' : 'Search people',
    })
    await waitFor(async () => {
      await expect(input).toHaveFocus()
    })
    await userEvent.keyboard('!')
    await waitFor(async () => {
      await expect(
        canvas.getByText(zh ? '无法搜索成员' : 'Could not search for people'),
      ).toBeVisible()
    })
    await userEvent.clear(input)
    const first = await canvas.findByRole('option', {
      name: zh ? '周明远' : 'Maya Patel',
    })
    await userEvent.keyboard(zh ? '陈' : 'a')
    await expect(
      await canvas.findByRole('status', {
        name: zh ? '正在搜索…' : 'Searching…',
      }),
    ).toBeVisible()
    await userEvent.keyboard('{Enter}')
    await expect(first).toBeVisible()
    await expect(input).toHaveFocus()
    await userEvent.keyboard(zh ? '佳' : 'me')
    await canvas.findByRole('option', { name: zh ? '陈佳宁' : 'Amelia Chen' })
    await userEvent.keyboard('{Enter}')
    await waitFor(async () => {
      await expect(trigger).toHaveFocus()
    })
    await expect(trigger).toHaveTextContent(zh ? '陈佳宁' : 'Amelia Chen')
    await popupGone(canvas)
  },
}

export const Pending: Story = {
  render: (settings) => (
    <FormExample settings={settings}>
      <Searches held />
    </FormExample>
  ),
}

function ZoneChoice() {
  const t = useMessages()
  const { labels } = useFormChoices()
  const [zone, setZone] = useState<string>()
  return (
    <SearchSelect
      label={t('settingsTimeZone')}
      labels={{ ...labels, search: t('settingsTimeZoneSearch') }}
      placeholder={t('settingsTimeZoneChoose')}
      items={timeZones(zone ?? 'UTC')}
      value={zone === undefined ? null : timeZone(zone)}
      onValueChange={(choice) => {
        setZone(choice?.id)
      }}
    />
  )
}

export const TimeZone: Story = {
  render: (settings) => (
    <FormExample settings={settings}>
      <ZoneChoice />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const trigger = canvas.getByRole('combobox', {
      name: args.locale === 'zh-CN' ? '时区' : 'Time zone',
    })
    await userEvent.click(trigger)
    await userEvent.keyboard('Singapore')
    const match = await canvas.findByRole('option', { name: /Asia\/Singapore/ })
    await userEvent.click(match)
    await expect(trigger).toHaveTextContent('Asia/Singapore (GMT+08:00)')
    await popupGone(canvas)
  },
}

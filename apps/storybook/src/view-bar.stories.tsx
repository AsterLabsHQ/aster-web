import { useMessages } from '@aster/i18n/stories'
import {
  Menu,
  MenuItem,
  QuickFilterChips,
  TextBody,
  ViewBar,
  type ViewBarProps,
} from '@aster/ui'
import { usePickerLabels } from '@aster/work-items'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, waitFor } from 'storybook/test'
import {
  FormExample,
  formArgs,
  popupGone,
  type FormArgs,
} from './form-examples'

function SavedViews({ long }: { long: boolean }) {
  const t = useMessages()
  const { labels } = usePickerLabels()
  const [value, setValue] = useState(long ? 'research' : 'sprint')
  const [added, setAdded] = useState<ViewBarProps['items']>([])
  const [selected, setSelected] = useState<readonly string[]>([])
  const [focusRequest, setFocusRequest] = useState<object>()
  const items: ViewBarProps['items'] = [
    { id: 'all', name: t('savedAll') },
    { id: 'sprint', name: t('shellSprint') },
    { id: 'release', name: t('shellRelease'), stale: true },
    { id: 'planned', name: t('gridPlanned') },
    { id: 'status', name: t('shellByStatus') },
    { id: 'checklist', name: t('formLongTitle') },
    { id: 'design', name: t('flowVisual') },
    { id: 'privacy', name: t('flowAudit') },
    { id: 'done', name: t('gridDone') },
    { id: 'assigned', name: t('shellAssigned'), personal: true },
    { id: 'research', name: t('shellLong'), personal: true },
    { id: 'review', name: t('shellReview'), personal: true },
    ...added,
  ]
  const current = items.find((item) => item.id === value)
  const filters = [
    { id: 'urgent', name: t('tagUrgent') },
    { id: 'blocked', name: t('gridBlocked') },
    { id: 'review', name: t('formLong') },
  ]
  function switchTo(id: string) {
    setValue(id)
    setSelected([])
  }
  function add(name: string) {
    const id = String(added.length)
    setAdded([...added, { id, name, personal: true }])
    setFocusRequest({})
    switchTo(id)
  }
  function toggle(id: string) {
    setSelected(
      selected.includes(id)
        ? selected.filter((item) => item !== id)
        : [...selected, id],
    )
  }
  if (!current) throw new Error('Missing view')
  const { name } = current
  const actions = t('shellViewActions', { name })
  return (
    <ViewBar
      items={items}
      value={value}
      focusRequest={focusRequest}
      onValueChange={switchTo}
      onCreate={() => {
        add(t('savedNew'))
      }}
      labels={{
        label: t('savedViews'),
        more: t('savedMore'),
        create: t('savedNew'),
        personal: t('savedPrivate'),
        stale: t('savedStale'),
        search: { ...labels, search: t('savedSearch') },
      }}
      actions={
        value !== 'all' && (
          <Menu
            label={actions}
            trigger={{ icon: 'Ellipsis', iconOnly: true, label: actions }}
          >
            <MenuItem
              onSelect={() => {
                add(t('shellSaved', { name }))
              }}
            >
              {t('copyFieldCopy')}
            </MenuItem>
          </Menu>
        )
      }
    >
      {value !== 'all' && (
        <QuickFilterChips
          label={t('savedQuick')}
          items={filters}
          selected={selected}
          onToggle={toggle}
        />
      )}
      <TextBody>
        <output>
          {[
            name,
            ...filters
              .filter((item) => selected.includes(item.id))
              .map((item) => item.name),
          ].join(' ')}
        </output>
      </TextBody>
    </ViewBar>
  )
}

function Example({ long, ...settings }: FormArgs & { long: boolean }) {
  return (
    <FormExample settings={settings} width="details">
      <SavedViews long={long} />
    </FormExample>
  )
}

const meta = {
  title: 'UI/ViewBar',
  component: Example,
  args: { ...formArgs, long: false },
} satisfies Meta<typeof Example>
export default meta
type Story = StoryObj<typeof meta>

export const Many: Story = {}
export const LongNames: Story = {
  args: { locale: 'zh-CN', theme: 'dark', density: 'compact', long: true },
}

export const SwitchAndFilter: Story = {
  play: async ({ canvas, args, userEvent }) => {
    const zh = args.locale === 'zh-CN'
    const first = canvas.getByRole('tab', { name: zh ? '全部' : 'All' })
    const sprint = canvas.getByRole('tab', {
      name: zh ? '当前迭代' : 'This sprint',
    })
    await userEvent.click(sprint)
    await userEvent.keyboard('{Home}')
    await expect(first).toHaveFocus()
    await expect(sprint).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Enter}')
    await expect(canvas.getByRole('status')).toHaveTextContent(
      zh ? '全部' : 'All',
    )
    await userEvent.click(
      canvas.getByRole('button', { name: zh ? '更多' : 'More' }),
    )
    const search = await canvas.findByRole('combobox')
    await waitFor(async () => {
      await expect(search).toHaveFocus()
    })
    const review = zh ? '待我评审' : 'Waiting for my review'
    await userEvent.type(search, review)
    await expect(canvas.getAllByRole('option')).toHaveLength(1)
    await userEvent.keyboard('{Enter}')
    await popupGone(canvas)
    await waitFor(async () => {
      await expect(
        canvas.getByRole('tab', { name: new RegExp(review) }),
      ).toHaveFocus()
    })
    const urgent = zh ? '紧急' : 'Urgent'
    const chip = canvas.getByRole('button', { name: urgent })
    await userEvent.click(chip)
    await expect(chip).toHaveAttribute('aria-pressed', 'true')
    await expect(canvas.getByRole('status')).toHaveTextContent(
      review + ' ' + urgent,
    )
    await userEvent.keyboard(' ')
    await expect(canvas.getByRole('status')).not.toHaveTextContent(urgent)
  },
}

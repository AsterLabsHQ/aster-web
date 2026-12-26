import { useMessages } from '@aster/i18n/stories'
import { GroupedLinkList, type GroupedLinkRow } from '@aster/ui'
import { ThemePair } from '@aster/ui/foundations'
import { Bookmark, CircleCheck } from '@aster/ui/icons'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, waitFor } from 'storybook/test'
import { FormExample } from './form-examples'

function Links() {
  const t = useMessages()
  const [opened, setOpened] = useState<string>()
  const code = t('activityItemKey')
  const title = t('activityCutValue')
  const project = t('shellLong')
  const type = t('gridTask')
  const status = t('gridReview')
  const late = t('gridLate', { count: 4 })
  const preview = t('boardTitle')
  const complete = t('gridDatesTask')
  function link(id: string, name: string) {
    return {
      id,
      title: name,
      to: {
        href: '#' + id,
        onFollow: () => {
          setOpened(name)
        },
      },
    }
  }
  const reviews: GroupedLinkRow = {
    ...link('reviews', title),
    code,
    mark: <Bookmark />,
    facts: [type, t('linkListReviews'), project],
    tag: { hue: 'purple', label: status },
    end: {
      tone: 'danger',
      text: t('activityDueOld'),
      full: t('activityDueOld') + ' ' + late,
    },
    finished: false,
    hint: [code, title, type, status, project, t('linkListReviewDates')].join(
      ' ',
    ),
  }
  return (
    <GroupedLinkList
      groups={[
        {
          id: 'late',
          title: t('mineOverdue'),
          count: t('mineCount', { count: 1 }),
          rows: [reviews],
        },
        {
          id: 'today',
          title: t('inboxToday'),
          count: t('mineCount', { count: 2 }),
          rows: [
            {
              ...link('preview', preview),
              mark: <Bookmark />,
              facts: [type, t('drawerProject')],
              end: {
                tone: 'strong',
                text: t('activityDueNew'),
                full: t('gridToday'),
              },
              finished: false,
              hint: [preview, type, t('drawerProject'), t('gridToday')].join(
                ' ',
              ),
            },
            {
              ...link('dates', complete),
              mark: <CircleCheck aria-label={t('gridDone')} />,
              facts: [type, t('drawerProject')],
              tag: {
                hue: 'green',
                label: t('activityCutTag'),
                variant: 'solid',
              },
              end: {
                tone: 'quiet',
                text: t('activityDueNew'),
                full: t('activityDueNew'),
              },
              finished: true,
              hint: [
                complete,
                type,
                t('drawerProject'),
                t('activityCutTag'),
                t('activityDueNew'),
              ].join(' '),
            },
          ],
        },
      ]}
      footer={
        opened !== undefined && (
          <output>{t('gridOpened', { title: opened })}</output>
        )
      }
    />
  )
}

function Example() {
  return (
    <ThemePair>
      <FormExample
        settings={{ theme: 'light', locale: 'en', density: 'comfortable' }}
        width="sheet"
      >
        <Links />
      </FormExample>
      <FormExample
        settings={{ theme: 'dark', locale: 'zh-CN', density: 'compact' }}
        width="control"
      >
        <Links />
      </FormExample>
    </ThemePair>
  )
}

const meta = {
  title: 'UI/GroupedLinkList',
  component: Example,
} satisfies Meta<typeof Example>
export default meta

export const Rows: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    const first = canvas.getByRole('link', { name: /WEB-1042.*4 days overdue/ })
    await userEvent.tab()
    await expect(first).toHaveFocus()
    const hint = await canvas.findByRole('tooltip')
    await waitFor(async () => {
      await expect(hint).toBeVisible()
    })
    await expect(hint).toHaveTextContent('Accessibility review due Dec 22')
    await userEvent.keyboard('{Escape}{Enter}')
    await expect(canvas.getByRole('status')).toHaveTextContent(
      'Opened Cross-platform keyboard navigation',
    )
    await userEvent.tab()
    await expect(
      canvas.getByRole('link', { name: /Show a preview.*Due today/ }),
    ).toHaveFocus()
    await expect(
      canvas.getByRole('link', { name: /已完成.*核对日期范围/ }),
    ).toBeVisible()
  },
}

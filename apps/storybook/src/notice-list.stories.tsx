import { useMessages } from '@aster/i18n/stories'
import { AgentAvatar, Avatar, Notice, NoticeGroup, NoticeList } from '@aster/ui'
import { Zap } from '@aster/ui/icons'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect } from 'storybook/test'
import { FormExample, formArgs, type FormArgs } from './form-examples'

function Notices() {
  const t = useMessages()
  const [read, setRead] = useState<readonly string[]>([])
  const [followed, setFollowed] = useState('')
  const maya = t('avatarMaya')
  const space = t('shellSpaces')
  const labels = { unread: t('inboxUnread'), read: t('inboxRead') }
  const time = { text: t('activityYesterday'), full: t('activityFull7') }
  function mark(id: string) {
    setRead((ids) => [...ids, id])
  }
  function readFirst() {
    mark('first')
  }
  function readSecond() {
    mark('second')
  }
  function follow() {
    setFollowed('first')
    readFirst()
  }
  return (
    <>
      <NoticeList>
        <NoticeGroup title={t('inboxToday')}>
          <Notice
            to={{ href: '#first', onFollow: follow }}
            mark={<Avatar memberId="maya" name={maya} size="md" decorative />}
            title={t('inboxAsks', { name: maya, space })}
            details={t('inboxNoneDetail')}
            origin={maya}
            time={time}
            unread={!read.includes('first')}
            labels={labels}
            onRead={readFirst}
          />
          <Notice
            mark={<AgentAvatar name="" size="md" decorative />}
            title={t('inboxAgentAsks')}
            time={time}
            unread={!read.includes('second')}
            labels={labels}
            onRead={readSecond}
          />
        </NoticeGroup>
        <NoticeGroup title={t('inboxEarlier')}>
          <Notice
            mark={<Zap />}
            title={t('inboxAgentDone')}
            origin={t('inboxArchived')}
            time={time}
            unread={false}
            labels={labels}
            onRead={readSecond}
          />
        </NoticeGroup>
      </NoticeList>
      <output data-testid="followed">{followed}</output>
    </>
  )
}
function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="sheet">
      <Notices />
    </FormExample>
  )
}
const meta = {
  title: 'UI/NoticeList',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta

// A message without an address is no link, and reading one keeps the focus.
export const Rows: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent }) => {
    const [link, ...others] = canvas.getAllByRole('link')
    await expect(others).toHaveLength(0)
    const [, second] = canvas.getAllByRole('button', { name: 'Mark as read' })
    if (!link || !second) throw new Error('No message')
    await userEvent.click(second)
    await expect(second).toHaveAttribute('aria-disabled', 'true')
    await expect(second).toHaveFocus()
    await expect(link).toHaveAccessibleName(/^Unread/)
    await userEvent.click(link)
    await expect(canvas.getByTestId('followed')).toHaveTextContent('first')
    await expect(canvas.queryByText('Unread')).toBeNull()
    await expect(
      canvas.getAllByRole('button', { name: 'Mark as read' }),
    ).toHaveLength(1)
  },
}

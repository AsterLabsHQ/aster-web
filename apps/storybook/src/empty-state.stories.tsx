import { useMessages } from '@aster/i18n/stories'
import { Block, EmptyState, Input } from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { useState } from 'react'
import { FormExample, formArgs, type FormArgs } from './form-examples'

function NewItem() {
  const t = useMessages()
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')
  return (
    <Block title={t('gridItemsTitle')} type="requirement">
      {creating ? (
        <Input label={t('gridTitle')} value={title} onChange={setTitle} />
      ) : (
        <EmptyState
          icon="Inbox"
          title={t('gridEmpty')}
          description={t('formEmptyBody')}
          action={{
            label: t('buttonPrimary'),
            icon: 'Plus',
            onClick: () => {
              setCreating(true)
            },
          }}
        />
      )}
    </Block>
  )
}
function Example(settings: FormArgs) {
  return (
    <FormExample settings={settings} width="details">
      <NewItem />
    </FormExample>
  )
}
const meta = {
  title: 'UI/EmptyState',
  component: Example,
  args: formArgs,
} satisfies Meta<typeof Example>
export default meta
export const InsideBlock: StoryObj<typeof meta> = {
  play: async ({ canvas, userEvent, args }) => {
    const zh = args.locale === 'zh-CN'
    await expect(canvas.getByRole('heading', { level: 3 })).toHaveTextContent(
      zh ? '暂无工作项' : 'No work items',
    )
    await userEvent.click(
      canvas.getByRole('button', { name: zh ? '新建工作项' : 'Create item' }),
    )
    const title = canvas.getByRole('textbox', { name: zh ? '标题' : 'Title' })
    await userEvent.type(title, 'A')
    await expect(title).toHaveValue('A')
  },
}
function NoMatches() {
  const t = useMessages()
  return <EmptyState level={2} icon="Search" title={t('gridNoMatches')} />
}
export const Minimal: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings}>
      <NoMatches />
    </FormExample>
  ),
  play: async ({ canvas, args }) => {
    await expect(canvas.getByRole('heading', { level: 2 })).toHaveTextContent(
      args.locale === 'zh-CN' ? '无匹配结果' : 'No matches',
    )
    await expect(canvas.queryByRole('button')).toBeNull()
  },
}

function Archived() {
  const t = useMessages()
  const [opened, setOpened] = useState(false)
  if (opened)
    return <Block title={t('projectArchive')}>{t('archiveEmpty')}</Block>
  const to = {
    href: '/archive',
    onFollow: () => {
      setOpened(true)
    },
  }
  return (
    <EmptyState
      level={2}
      icon="Box"
      title={t('recordInArchive')}
      description={t('recordInArchiveDetail')}
      link={{ to, label: t('projectArchive') }}
    />
  )
}
export const WithLink: StoryObj<typeof meta> = {
  render: (settings) => (
    <FormExample settings={settings}>
      <Archived />
    </FormExample>
  ),
  play: async ({ canvas, userEvent, args }) => {
    const name =
      args.locale === 'zh-CN' ? '归档与回收站' : 'Archive and recycle bin'
    const link = canvas.getByRole('link', { name })
    await expect(link).toHaveAttribute('href', '/archive')
    await userEvent.click(link)
    await expect(canvas.getByRole('heading')).toHaveTextContent(name)
    await expect(canvas.queryByRole('link')).toBeNull()
  },
}

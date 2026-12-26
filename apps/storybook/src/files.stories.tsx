import { useMessages } from '@aster/i18n/stories'
import {
  FileField,
  FileSection,
  ItemBody,
  Scope,
  type FileItem,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, fn, within } from 'storybook/test'
import { formArgs, type FormArgs } from './form-examples'
import { StoryLocale } from './story-locale'

const onOpen = fn()

// Every state of a file, in an item and in a form.
function FilesDemo() {
  const t = useMessages()
  const [added, setAdded] = useState<readonly FileItem[]>([])
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set())
  const remove = (id: string, name: string) => ({
    icon: 'X' as const,
    label: t('fileRemove', { name }),
    onSelect: () => {
      setRemoved(new Set([...removed, id]))
    },
  })
  const all: readonly FileItem[] = [
    {
      id: 'plan',
      name: t('filesLongName'),
      icon: 'Table',
      detail: t('fileMegabytes', { size: 1.2 }),
      actions: [remove('plan', t('filesLongName'))],
    },
    {
      id: 'cover',
      name: t('filesCover'),
      icon: 'Image',
      detail: t('fileKilobytes', { size: 88 }),
      actions: [remove('cover', t('filesCover'))],
    },
    {
      id: 'sending',
      name: t('filesData'),
      icon: 'Archive',
      detail: t('fileSending', {
        sent: t('fileMegabytes', { size: 12 }),
        size: t('fileMegabytes', { size: 30 }),
      }),
      progress: 0.4,
      actions: [remove('sending', t('filesData'))],
    },
    {
      id: 'failed',
      name: t('filesFilm'),
      icon: 'Film',
      detail: t('fileFailed'),
      failed: true,
      actions: [
        {
          icon: 'RefreshCw',
          label: t('fileRetry', { name: t('filesFilm') }),
          onSelect: () => undefined,
        },
        remove('failed', t('filesFilm')),
      ],
    },
  ]
  const adding = {
    label: t('fileAttach'),
    drop: t('fileDrop'),
    onAdd: (files: readonly { readonly name: string }[]) => {
      setAdded([
        ...added,
        ...files.map(({ name }) => ({
          id: name,
          name,
          icon: 'FileText' as const,
          detail: t('fileQueued'),
          actions: [],
        })),
      ])
    },
  }
  return (
    <ItemBody>
      <FileSection
        title={t('fileList')}
        emptyText={t('formEmpty')}
        files={[...all, ...added].filter(({ id }) => !removed.has(id))}
        onOpen={onOpen}
        adding={{ ...adding, label: t('fileAddTo', { field: t('fileList') }) }}
      />
      <FileSection
        title={t('filesReadOnly')}
        emptyText={t('formEmpty')}
        files={[]}
      />
      <FileField
        label={t('filesRequired')}
        error={t('itemsRequired', { field: t('filesRequired') })}
        emptyText={t('formEmpty')}
        files={[]}
        adding={adding}
      />
    </ItemBody>
  )
}

const meta = {
  title: 'UI/Files',
  parameters: { layout: 'fullscreen' },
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

export const States: Story = {
  render: () => <FilesDemo />,
  play: async ({ canvas, userEvent }) => {
    const list = within(canvas.getByRole('list', { name: /^(Files|附件)$/ }))
    await expect(list.getAllByRole('listitem')).toHaveLength(4)
    await expect(list.getByText(/12 MB.*30 MB/)).toBeVisible()
    await userEvent.click(
      list.getByRole('button', { name: /^(cover|封面)\.png/ }),
    )
    await expect(onOpen).toHaveBeenCalledWith('cover')
    const remove = list.getByRole('button', {
      name: /(Remove|移除).*(cover|封面)/,
    })
    await userEvent.click(remove)
    await expect(list.getAllByRole('listitem')).toHaveLength(3)
  },
}

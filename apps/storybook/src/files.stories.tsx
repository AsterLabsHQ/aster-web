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
import { expect, fn, waitFor, within } from 'storybook/test'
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
      name: 'cover.png',
      icon: 'Image',
      detail: t('fileKilobytes', { size: 88 }),
      actions: [remove('cover', 'cover.png')],
    },
    {
      id: 'sending',
      name: 'data.zip',
      icon: 'Archive',
      detail: t('fileSending', {
        sent: t('fileMegabytes', { size: 12 }),
        size: t('fileMegabytes', { size: 30 }),
      }),
      progress: 0.4,
      actions: [remove('sending', 'data.zip')],
    },
    {
      id: 'failed',
      name: 'film.mp4',
      icon: 'Film',
      detail: t('fileFailed'),
      failed: true,
      actions: [
        {
          icon: 'RefreshCw',
          label: t('fileRetry', { name: 'film.mp4' }),
          onSelect: () => undefined,
        },
        remove('failed', 'film.mp4'),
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
    await expect(list.getByRole('progressbar')).toHaveAccessibleName('data.zip')
    await userEvent.click(list.getByRole('button', { name: /^cover\.png/ }))
    await expect(onOpen).toHaveBeenCalledWith('cover')
    const remove = list.getByRole('button', { name: /(Remove|移除) cover/ })
    await userEvent.click(remove)
    await expect(list.getAllByRole('listitem')).toHaveLength(3)
    const file = new File(['a'], 'notes.txt', { type: 'text/plain' })
    const [input] = canvas.getAllByLabelText(/Add files to|添加附件/, {
      selector: 'input',
    })
    if (!input) throw new Error('MISSING_INPUT')
    await userEvent.upload(input, file)
    await waitFor(async () => {
      await expect(list.getAllByRole('listitem')).toHaveLength(4)
    })
  },
}

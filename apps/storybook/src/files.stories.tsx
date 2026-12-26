import { useMessages } from '@aster/i18n/stories'
import {
  Button,
  FileField,
  FileSection,
  FileViewer,
  ItemBody,
  Scope,
  type FileItem,
  type FileView,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, fn, screen, waitFor, within } from 'storybook/test'
import { formArgs, type FormArgs } from './form-examples'
import { picture } from './picture-example'
import { StoryLocale } from './story-locale'

const onOpen = fn()
const onDownload = fn()
const onBroken = fn()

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

// The picture is part of the page that shows it, so nothing has to load.
const views = ['image', 'failed', 'loading'] as const

function ViewerDemo() {
  const t = useMessages()
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  function viewOf(kind: (typeof views)[number]): FileView {
    switch (kind) {
      case 'image':
        return { kind, url: picture }
      case 'failed':
        return {
          kind,
          title: t('fileNotShown'),
          detail: t('fileGone'),
          retry: {
            label: t('drawerRetry'),
            onSelect: () => {
              setAt(0)
            },
          },
        }
      case 'loading':
        return { kind }
    }
  }
  function goTo(index: number) {
    return index < 0 || index >= views.length
      ? undefined
      : () => {
          setAt(index)
        }
  }
  function close() {
    setOpen(false)
  }
  function start() {
    setOpen(true)
  }
  return (
    <ItemBody>
      <Button onClick={start}>{t('filesCover')}</Button>
      <FileViewer
        open={open}
        onClose={close}
        onClosed={onBroken}
        name={t('filesCover')}
        view={viewOf(views.at(at) ?? 'loading')}
        onBroken={onBroken}
        onDownload={onDownload}
        others={{
          place: t('filePlace', { index: at + 1, count: views.length }),
          onPrevious: goTo(at - 1),
          onNext: goTo(at + 1),
        }}
        labels={{
          close: t('close'),
          download: t('fileDownload'),
          previous: t('filePrevious'),
          next: t('fileNext'),
          loading: t('fileOpening'),
        }}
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

export const Viewer: Story = {
  render: () => <ViewerDemo />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button'))
    const image = await screen.findByRole('img')
    await waitFor(() => expect(image).toBeVisible())
    await userEvent.keyboard('{ArrowRight}')
    await expect(await screen.findByRole('alert')).toBeVisible()
    await userEvent.keyboard('{ArrowRight}')
    await expect(
      screen.getByRole('status', { name: /^(Opening|正在打开)/ }),
    ).toBeInTheDocument()
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    await waitFor(() => expect(screen.getByRole('img')).toBeVisible())
  },
}

import { useMessages } from '@aster/i18n/work-items'
import type { FileView } from '@aster/ui'
import { useState } from 'react'
import { useRefusalToast } from '../use-saves'
import type { FileRefusal, FilesApi, RecordFile } from './api'
import { viewOf } from './looks'
import { useFileWords } from './words'

type Opened = {
  // Those that a person can look at, in the order of their list.
  readonly files: readonly RecordFile[]
  readonly file: RecordFile
  readonly view: FileView
  readonly open: boolean
}

// Brings a file of an item to the person: in the page if the browser can show it, and as a
// download otherwise.
export function useFileViewer(
  api: Pick<FilesApi, 'preview' | 'download'>,
  {
    projectId,
    recordId,
  }: { readonly projectId: string; readonly recordId?: string | undefined },
) {
  const t = useMessages()
  const words = useFileWords()
  const answer = useRefusalToast(t('fileNotOpened'))
  const [opened, setOpened] = useState<Opened>()

  function download(id: string) {
    if (recordId === undefined) return
    const request = api.download({ projectId, recordId }, id)
    void answer(
      request.then((refusal) => refusal && words.openRefusal(refusal)),
    )
  }
  // An answer for a file that the person has left already changes nothing.
  function settle(id: string, view: FileView) {
    setOpened((current) =>
      current?.file.id === id ? { ...current, view } : current,
    )
  }
  function failed(files: readonly RecordFile[], file: RecordFile) {
    return (refusal: FileRefusal): FileView => ({
      kind: 'failed',
      title: t('fileNotShown'),
      detail: words.openRefusal(refusal),
      retry: {
        label: t('drawerRetry'),
        onSelect: () => {
          show(files, file)
        },
      },
    })
  }
  // The address of a file is good for a minute, so each look asks for a new one.
  function show(files: readonly RecordFile[], file: RecordFile) {
    if (recordId === undefined) return
    const refused = failed(files, file)
    setOpened({ files, file, view: { kind: 'loading' }, open: true })
    api.preview({ projectId, recordId }, file.id).then(
      (found) => {
        if (typeof found === 'string') settle(file.id, refused(found))
        else
          settle(
            file.id,
            found.url === undefined
              ? {
                  kind: 'failed',
                  title: t('fileNotShown'),
                  detail: t('fileOnlySaved'),
                }
              : { kind: viewOf(file.contentType) ?? 'image', url: found.url },
          )
      },
      () => {
        settle(file.id, refused('failed'))
      },
    )
  }
  const at = opened ? opened.files.indexOf(opened.file) : -1
  function goTo(index: number) {
    const file = index < 0 ? undefined : opened?.files.at(index)
    return file && opened
      ? () => {
          show(opened.files, file)
        }
      : undefined
  }
  return {
    open: (files: readonly RecordFile[], id: string) => {
      const file = files.find((one) => one.id === id)
      if (file && viewOf(file.contentType))
        show(
          files.filter(({ contentType }) => viewOf(contentType)),
          file,
        )
      else download(id)
    },
    opened: opened && {
      open: opened.open,
      name: opened.file.name,
      view: opened.view,
      onDownload: () => {
        download(opened.file.id)
      },
      onBroken: () => {
        settle(opened.file.id, failed(opened.files, opened.file)('failed'))
      },
      others:
        opened.files.length > 1
          ? {
              place: t('filePlace', {
                index: at + 1,
                count: opened.files.length,
              }),
              onPrevious: goTo(at - 1),
              onNext: goTo(at + 1),
            }
          : undefined,
    },
    close: () => {
      setOpened((current) => current && { ...current, open: false })
    },
    forget: () => {
      setOpened(undefined)
    },
  }
}

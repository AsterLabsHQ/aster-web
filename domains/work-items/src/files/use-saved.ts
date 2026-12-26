import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, useKept, type Reading } from '@aster/platform'
import type { FileItem } from '@aster/ui'
import { useEffect, useEffectEvent } from 'react'
import { useRefusalToast } from '../use-saves'
import type { FilesApi, RecordFile } from './api'
import { fileIcon } from './looks'
import { useFilesScope, useOptionalScope, type Scope } from './scope'
import { formPlace } from './use-desk'
import { useFileWords } from './words'

// What becomes of the files that a form collected.
export function useFormFiles(fields: readonly { readonly id: string }[]) {
  // A form without such a field needs no scope.
  const desk = useOptionalScope()?.desk
  const places = fields.map(({ id }) => formPlace(id))
  return {
    // The item has them now.
    take: () => {
      for (const place of places) desk?.take(place)
    },
    clear: () => {
      for (const place of places) desk?.clear(place)
    },
  }
}

function namesReading(
  { api, projectId, recordId }: Scope,
  ids: readonly string[],
): Reading<readonly RecordFile[]> {
  return {
    kind: 'detail',
    name: ['files', projectId, recordId],
    staleTime: 0,
    read: (signal) =>
      recordId === undefined || ids.length === 0
        ? Promise.resolve([])
        : api.list({ projectId, recordId }, signal),
  }
}

export function useDownload() {
  const t = useMessages()
  const words = useFileWords()
  const answer = useRefusalToast(t('fileNotOpened'))
  return (request: ReturnType<FilesApi['download']>) => {
    void answer(request.then((refusal) => refusal && words.refusal(refusal)))
  }
}

// The files that the server keeps for these ids, in their order.
export function useSavedFiles(ids: readonly string[]) {
  const t = useMessages()
  const words = useFileWords()
  const download = useDownload()
  const scope = useFilesScope()
  const reading = namesReading(scope, ids)
  const answer = useAnswer({ ...reading, select: (files) => files })
  const { change, refresh } = useKept(reading)
  const ready = answer.state === 'ready'
  const known = new Map(
    (ready ? answer.value : []).map((file) => [file.id, file]),
  )
  // Somebody else added these after the names were read.
  const unknown = ready ? ids.filter((id) => !known.has(id)).join(' ') : ''
  const readAgain = useEffectEvent(() => {
    void refresh()
  })
  // A file without a name asks only once.
  useEffect(() => {
    if (unknown !== '') readAgain()
  }, [unknown])
  const { api, projectId, recordId } = scope
  const nameOf = (id: string) => known.get(id)?.name ?? t('fileUnnamed')
  return {
    // Without `onRemove`, the file stays.
    toItem: (id: string, onRemove?: (id: string) => void): FileItem => {
      const file = known.get(id)
      return {
        id,
        name: nameOf(id),
        icon: fileIcon(file?.contentType ?? ''),
        detail: file
          ? words.size(file.size)
          : answer.state === 'loading'
            ? t('placesLoading')
            : t('fileNameless'),
        actions: onRemove
          ? [
              {
                icon: 'X',
                label: t('fileRemove', { name: nameOf(id) }),
                onSelect: () => {
                  onRemove(id)
                },
              },
            ]
          : [],
      }
    },
    remember: (file: RecordFile) => {
      change((files) => [...files.filter(({ id }) => id !== file.id), file])
    },
    onOpen: (id: string) => {
      if (recordId !== undefined)
        download(api.download({ projectId, recordId }, id))
    },
  }
}

import { useMessages } from '@aster/i18n/work-items'
import {
  createUploads,
  useUploads,
  type LocalFile,
  type Uploading,
  type Uploads,
} from '@aster/platform'
import type { FileItem } from '@aster/ui'
import { useEffect, useState } from 'react'
import { useRefusalToast } from '../use-saves'
import type { FileRefusal, FilesApi, RecordFile } from './api'
import { fileIcon } from './looks'
import { useFileWords } from './words'

export type FileDesk = Uploads<FileRefusal>

// Where the files of one item go out. They stop when the person leaves the item.
export function useFileDesk(api: FilesApi, projectId: string): FileDesk {
  const [desk] = useState(() => createUploads(api.uploads(projectId)))
  useEffect(() => desk.dispose, [desk])
  return desk
}

type Ready = Extract<Uploading<FileRefusal>['state'], { phase: 'ready' }>
export function readyFiles(files: readonly Uploading<FileRefusal>[]) {
  return files.flatMap(({ file: { name, size, type }, state }): RecordFile[] =>
    state.phase === 'ready'
      ? [{ id: (state satisfies Ready).id, name, size, contentType: type }]
      : [],
  )
}

// The files that one place collects, such as the draft of a comment.
export function useCollected(desk: FileDesk, place: string, most: number) {
  const t = useMessages()
  const words = useFileWords()
  const refuse = useRefusalToast(t('fileNotAdded'))
  const files = useUploads(desk, place)

  function detailOf({ file, state }: Uploading<FileRefusal>) {
    switch (state.phase) {
      case 'waiting':
        return t('fileQueued')
      case 'sending':
        return state.sent < file.size
          ? t('fileSending', {
              sent: words.size(state.sent),
              size: words.size(file.size),
            })
          : t('fileChecking')
      case 'ready':
        return words.size(file.size)
      case 'failed':
        return words.refusal(state.reason)
    }
  }
  function toItem(one: Uploading<FileRefusal>): FileItem {
    const { key, file, state } = one
    const { name } = file
    return {
      id: key,
      name,
      icon: fileIcon(file.type),
      detail: detailOf(one),
      progress: state.phase === 'sending' ? state.sent / file.size : undefined,
      failed: state.phase === 'failed',
      actions: [
        ...(state.phase === 'failed'
          ? [
              {
                icon: 'RefreshCw' as const,
                label: t('fileRetry', { name }),
                onSelect: () => {
                  desk.retry(place, key)
                },
              },
            ]
          : []),
        {
          icon: 'X',
          label: t('fileRemove', { name }),
          onSelect: () => {
            desk.remove(place, key)
          },
        },
      ],
    }
  }
  const phases = new Set(files.map(({ state }) => state.phase))
  return {
    items: files.map(toItem),
    waiting: phases.has('failed')
      ? t('fileUnsent')
      : phases.has('waiting') || phases.has('sending')
        ? t('fileWaiting')
        : undefined,
    add: (chosen: readonly LocalFile[]) => {
      const room = Math.max(0, most - files.length)
      if (chosen.length > room)
        void refuse(Promise.resolve(t('fileMost', { count: most })))
      if (room > 0) desk.add(place, chosen.slice(0, room))
    },
  }
}

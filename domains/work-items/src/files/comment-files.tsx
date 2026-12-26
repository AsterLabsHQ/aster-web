import type { ComposerFiles } from '@aster/editor'
import { useMessages } from '@aster/i18n/work-items'
import { FileList } from '@aster/ui'
import type { RecordFile } from './api'
import { mostFiles } from './limits'
import { fileIcon } from './looks'
import { useCollected, type FileDesk } from './use-desk'
import { useFileWords } from './words'

export function useComposerFiles(desk: FileDesk, place: string): ComposerFiles {
  const t = useMessages()
  const { items, waiting, add } = useCollected(desk, place, {
    most: mostFiles.comment,
  })
  return {
    attach: t('fileAttach'),
    drop: t('fileDrop'),
    waiting,
    onAdd: add,
    list:
      items.length > 0 ? (
        <FileList label={t('fileList')} files={items} />
      ) : undefined,
  }
}

// The files of a comment that is there already.
export function CommentFiles({
  files,
  onOpen,
}: {
  readonly files: readonly RecordFile[]
  readonly onOpen:
    ((files: readonly RecordFile[], id: string) => void) | undefined
}) {
  const t = useMessages()
  const words = useFileWords()
  function open(id: string) {
    onOpen?.(files, id)
  }
  return (
    <FileList
      label={t('fileList')}
      files={files.map((file) => ({
        id: file.id,
        name: file.name,
        icon: fileIcon(file.contentType),
        detail: words.size(file.size),
        actions: [],
      }))}
      onOpen={onOpen && open}
    />
  )
}

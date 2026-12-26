import { useMessages } from '@aster/i18n/work-items'
import { FileViewer } from '@aster/ui'
import type { useFileViewer } from './use-viewer'

// The file that a person looks at.
export function OpenedFile({
  viewer: { opened, close, forget },
}: {
  readonly viewer: ReturnType<typeof useFileViewer>
}) {
  const t = useMessages()
  if (!opened) return null
  const { open, name, view, others, onDownload, onBroken } = opened
  return (
    <FileViewer
      open={open}
      onClose={close}
      onClosed={forget}
      name={name}
      view={view}
      others={others}
      onDownload={onDownload}
      onBroken={onBroken}
      labels={{
        close: t('close'),
        download: t('fileDownload'),
        previous: t('filePrevious'),
        next: t('fileNext'),
        loading: t('fileOpening'),
      }}
    />
  )
}

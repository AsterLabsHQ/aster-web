import { useMessages } from '@aster/i18n/item-workflow'
import { Button, NoticeBar } from '@aster/ui'
import { completionIcon } from './texts'
import type { Completion } from './graph'

export function CompletionNotice({
  notice,
  onDismiss,
}: {
  readonly notice: Completion
  readonly onDismiss: () => void
}) {
  const t = useMessages()
  const title = t('completionNotice', { name: notice.name })
  return (
    <NoticeBar
      label={title}
      icon={completionIcon}
      text={title}
      detail={notice.message}
    >
      <Button size="sm" onClick={onDismiss}>
        {t('close')}
      </Button>
    </NoticeBar>
  )
}

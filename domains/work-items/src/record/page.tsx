import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, type Answer } from '@aster/platform'
import {
  ItemBody,
  ItemPage,
  ItemSkeleton,
  PageHeader,
  type NavTarget,
} from '@aster/ui'
import { useLayoutEffect, type ReactNode } from 'react'
import { RecordActions } from './actions'
import type { ItemApi, RecordRead, RecordPlace, RecordType } from './api'
import {
  RecordArchived,
  RecordContent,
  RecordFailed,
  RecordGone,
  type RecordContext,
} from './record-content'
import { recordReading, useRecordQueue } from './use-record'

export type RecordPageProps = {
  readonly api: ItemApi
  readonly href: string
  readonly archive: NavTarget
  readonly place: RecordPlace
  readonly types: readonly RecordType[]
  // This person may not change anything in the project.
  readonly readOnly: boolean
  // The member who is signed in.
  readonly me: string
  readonly mark?: (typeId: string) => ReactNode
  readonly flowOf?: RecordContext['flowOf']
  readonly tabsOf?: RecordContext['tabsOf']
  readonly sidebarButton?: ReactNode
  readonly onTitle: (title: string) => void
  readonly onLeave: () => void
}

function RecordFrame({
  heading,
  actions,
  title,
  mark,
  footer,
  children,
  page: { sidebarButton, onTitle },
}: {
  heading: string
  actions: ReactNode
  title: string
  mark: ReactNode
  footer: ReactNode
  children: ReactNode
  page: RecordPageProps
}) {
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  return (
    <>
      <PageHeader
        title={heading}
        mark={mark}
        sidebarButton={sidebarButton}
        actions={actions}
      />
      <ItemPage footer={footer}>{children}</ItemPage>
    </>
  )
}

// One work item with the whole page, at an address of its own.
export function RecordPage(props: RecordPageProps) {
  const { api, place, types, sidebarButton, onTitle, onLeave } = props
  const queue = useRecordQueue(api, place)
  const t = useMessages()
  const answer: Answer<RecordRead> = useAnswer({
    ...recordReading(api, place),
    select: (value) => value,
  })
  const value = answer.state === 'ready' ? answer.value : undefined
  const detail = value && 'record' in value ? value : undefined
  const archived = value && 'archived' in value ? value : undefined
  const type = types.find(({ id }) => id === detail?.record.typeId)
  const title =
    answer.state === 'loading'
      ? t('placesLoading')
      : answer.state === 'failed'
        ? t('recordNotLoaded')
        : archived
          ? t('recordInArchive')
          : t('recordGone')
  const shown = detail && type
  useLayoutEffect(() => {
    if (!shown) onTitle(title)
  }, [onTitle, shown, title])
  if (shown)
    return (
      <RecordContent
        key={detail.record.id}
        detail={detail}
        type={type}
        queue={queue}
        context={props}
      >
        {({ heading, title: name, content, footer }) => (
          <RecordFrame
            heading={heading}
            title={name}
            mark={props.mark?.(type.id)}
            footer={footer}
            page={props}
            actions={
              <RecordActions
                item={{ api, place, queue }}
                detail={detail}
                href={props.href}
                onLeave={onLeave}
              />
            }
          >
            {content}
          </RecordFrame>
        )}
      </RecordContent>
    )
  return (
    <>
      <PageHeader
        title={archived ? t('itemArchived') : title}
        sidebarButton={sidebarButton}
      />
      {answer.state === 'loading' ? (
        <ItemPage>
          <ItemBody>
            <ItemSkeleton label={title} workflow={false} />
          </ItemBody>
        </ItemPage>
      ) : answer.state === 'failed' ? (
        <RecordFailed onRetry={answer.onRetry} />
      ) : archived ? (
        <RecordArchived
          key={place.recordId}
          item={{ api, place, queue }}
          record={archived}
          archive={props.archive}
        />
      ) : (
        <RecordGone action={{ label: t('recordProject'), onClick: onLeave }} />
      )}
    </>
  )
}

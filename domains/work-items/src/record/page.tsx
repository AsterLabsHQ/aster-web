import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, type Answer } from '@aster/platform'
import { ItemBody, ItemPage, ItemSkeleton, PageHeader } from '@aster/ui'
import { useLayoutEffect, type ReactNode } from 'react'
import type { RecordDetail, RecordPlace, RecordsApi, RecordType } from './api'
import {
  RecordContent,
  RecordFailed,
  RecordGone,
  type RecordContext,
} from './record-content'
import { recordReading } from './use-record'

export type RecordPageProps = {
  readonly api: RecordsApi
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
  title,
  mark,
  footer,
  children,
  page: { sidebarButton, onTitle },
}: {
  heading: string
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
      <PageHeader title={heading} mark={mark} sidebarButton={sidebarButton} />
      <ItemPage footer={footer}>{children}</ItemPage>
    </>
  )
}

// One work item with the whole page, at an address of its own.
export function RecordPage(props: RecordPageProps) {
  const { api, place, types, sidebarButton, onTitle, onLeave } = props
  const t = useMessages()
  const answer: Answer<RecordDetail | null> = useAnswer({
    ...recordReading(api, place),
    select: (value) => value,
  })
  const detail = answer.state === 'ready' ? answer.value : undefined
  const type = types.find(({ id }) => id === detail?.record.typeId)
  const title =
    answer.state === 'loading'
      ? t('placesLoading')
      : answer.state === 'failed'
        ? t('recordNotLoaded')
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
        context={props}
      >
        {({ heading, title: name, content, footer }) => (
          <RecordFrame
            heading={heading}
            title={name}
            mark={props.mark?.(type.id)}
            footer={footer}
            page={props}
          >
            {content}
          </RecordFrame>
        )}
      </RecordContent>
    )
  return (
    <>
      <PageHeader title={title} sidebarButton={sidebarButton} />
      {answer.state === 'loading' ? (
        <ItemPage>
          <ItemBody>
            <ItemSkeleton label={title} workflow={false} />
          </ItemBody>
        </ItemPage>
      ) : answer.state === 'failed' ? (
        <RecordFailed onRetry={answer.onRetry} />
      ) : (
        <RecordGone action={{ label: t('recordProject'), onClick: onLeave }} />
      )}
    </>
  )
}

import { useMessages } from '@aster/i18n/work-items'
import { useAnswer, useRefreshOf } from '@aster/platform'
import { Button, PageHeader, useListFocus, type NavTarget } from '@aster/ui'
import { Rocket } from '@aster/ui/icons'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import type { RecordPlace, RecordType } from '../record/api'
import type { OpenedWork } from '../record/opened'
import { reportReading, type SprintsApi } from './api'
import { SprintOverview } from './overview'

export type SprintPageProps = {
  readonly api: SprintsApi
  readonly place: RecordPlace
  readonly types: readonly RecordType[]
  readonly readOnly: boolean
  readonly sidebarButton?: ReactNode
  readonly onTitle: (title: string) => void
  readonly linkTo: (recordId: string) => NavTarget
  readonly all: NavTarget
  // The drawer of an item that stands in the sprint.
  readonly renderItem: (opened: OpenedWork) => ReactNode
}

// One sprint with everything in it.
export function SprintPage({
  api,
  place,
  types,
  readOnly,
  sidebarButton,
  onTitle,
  linkTo,
  all,
  renderItem,
}: SprintPageProps) {
  const t = useMessages()
  const refreshOf = useRefreshOf()
  const answer = useAnswer({
    ...reportReading(api, place),
    select: (report) => report?.sprint.title,
  })
  const title =
    (answer.state === 'ready' ? answer.value : undefined) ?? t('sprintPage')
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  const { ref, attach } = useListFocus()
  const [opened, setOpened] = useState<{
    readonly recordId: string
    readonly open: boolean
    readonly focus: object
  }>()
  const known = answer.state === 'ready' && answer.value !== undefined
  return (
    <>
      <PageHeader
        title={title}
        mark={<Rocket />}
        sidebarButton={sidebarButton}
        actions={
          <>
            <Button variant="ghost" onClick={all.onFollow}>
              {t('sprintsShow')}
            </Button>
            {known && (
              <Button
                variant="secondary"
                onClick={linkTo(place.recordId).onFollow}
              >
                {t('sprintOpenItem')}
              </Button>
            )}
          </>
        }
      />
      <SprintOverview
        api={api}
        place={place}
        types={types}
        readOnly={readOnly}
        opened={opened?.recordId}
        focusRef={attach}
        linkTo={(recordId) => ({
          href: linkTo(recordId).href,
          onFollow: () => {
            setOpened({ recordId, open: true, focus: {} })
          },
        })}
      />
      {opened &&
        renderItem({
          place: { projectId: place.projectId, recordId: opened.recordId },
          open: opened.open,
          focusRequest: opened.focus,
          returnFocus: ref,
          onClose: () => {
            setOpened({ ...opened, open: false })
          },
          onChanged: () => {
            void refreshOf(reportReading(api, place))
          },
        })}
    </>
  )
}

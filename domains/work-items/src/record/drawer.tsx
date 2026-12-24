import { useMessages } from '@aster/i18n'
import { useAnswer, type Answer } from '@aster/platform'
import {
  Breadcrumb,
  DetailDrawer,
  DrawerBody,
  IconButton,
  ItemBody,
  ItemSkeleton,
  type DetailDrawerProps,
} from '@aster/ui'
import { useState, type ReactNode } from 'react'
import type {
  RecordDetail,
  RecordPlace,
  RecordsApi,
  RecordType,
  WorkTimeContext,
} from './api'
import { RecordContent, RecordFailed, RecordGone } from './record-content'
import { recordReading } from './use-record'

export type RecordProject = {
  readonly name: string
  // This person may not change anything in it.
  readonly readOnly: boolean
  readonly types: readonly RecordType[]
}

export type RecordDrawerProps = {
  readonly open: boolean
  readonly api: RecordsApi
  // The member who is signed in.
  readonly me: string
  // Stays while the drawer slides out.
  readonly place: RecordPlace
  // Not every person in a project sees its space.
  readonly space: string | undefined
  // `null`: it does not exist, or this person cannot see it.
  readonly project: Answer<RecordProject | null>
  // The address needs the project.
  readonly onOpenPage: (() => void) | undefined
  readonly onClose: () => void
  // Something of the item is different now.
  readonly onChanged: () => void
  // Content of the work time tab, loaded on demand by the caller.
  readonly renderWorkTime?:
    ((context: WorkTimeContext) => ReactNode) | undefined
} & Pick<DetailDrawerProps, 'focusRequest' | 'returnFocus'>

// The same item as on its page, beside the list or the chart that it was opened from.
export function RecordDrawer({
  open,
  api,
  me,
  place,
  space,
  project,
  onOpenPage,
  onClose,
  onChanged,
  renderWorkTime,
  focusRequest,
  returnFocus,
}: RecordDrawerProps) {
  const t = useMessages()
  const [width, setWidth] = useState<number>()
  const [retried, setRetried] = useState<{
    readonly after: object | undefined
  }>()
  const answer: Answer<RecordDetail | null> = useAnswer({
    ...recordReading(api, place),
    select: (value) => value,
  })
  const found = project.state === 'ready' ? project.value : undefined
  const detail = answer.state === 'ready' ? answer.value : undefined
  const type = found?.types.find(({ id }) => id === detail?.record.typeId)
  const failed = [project, answer].filter(({ state }) => state === 'failed')
  const loading =
    detail !== null &&
    found !== null &&
    [project, answer].some(({ state }) => state === 'loading')
  function retry() {
    for (const one of failed) if (one.state === 'failed') one.onRetry()
    // The button leaves with the message, so the drawer takes the focus.
    setRetried({ after: focusRequest })
  }
  const heading =
    detail && type
      ? (detail.record.displayCode ?? type.name)
      : failed.length > 0
        ? t('recordNotLoaded')
        : loading
          ? t('placesLoading')
          : t('recordGone')
  const title =
    detail && type
      ? [detail.record.displayCode, detail.record.title]
          .filter(Boolean)
          .join(' ')
      : heading
  return (
    <DetailDrawer
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={title}
      itemKey={place.recordId}
      width={width}
      onWidthChange={setWidth}
      focusRequest={retried?.after === focusRequest ? retried : focusRequest}
      returnFocus={returnFocus}
      labels={{ close: t('close'), resize: t('drawerResize') }}
      breadcrumb={
        <Breadcrumb
          label={t('pathLabel')}
          more={t('pathMore')}
          items={[
            ...(space === undefined ? [] : [{ id: 'space', text: space }]),
            ...(found ? [{ id: 'project', text: found.name }] : []),
            { id: 'item', text: heading },
          ]}
        />
      }
      actions={
        <IconButton
          icon="Maximize2"
          label={t('drawerOpenPage')}
          disabled={!onOpenPage}
          onClick={onOpenPage}
        />
      }
    >
      {found && detail && type ? (
        <RecordContent
          key={place.recordId}
          detail={detail}
          type={type}
          context={{
            api,
            place,
            me,
            readOnly: found.readOnly,
            onChanged,
            renderWorkTime,
          }}
        >
          {({ content, footer }) => (
            <DrawerBody footer={footer}>{content}</DrawerBody>
          )}
        </RecordContent>
      ) : (
        <DrawerBody key="notice">
          {failed.length > 0 ? (
            <RecordFailed onRetry={retry} />
          ) : loading ? (
            <ItemBody>
              <ItemSkeleton label={heading} workflow={false} />
            </ItemBody>
          ) : (
            <RecordGone />
          )}
        </DrawerBody>
      )}
    </DetailDrawer>
  )
}

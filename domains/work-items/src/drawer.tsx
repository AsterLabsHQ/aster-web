import { useMessages } from '@aster/i18n/work-items'
import {
  Breadcrumb,
  DetailDrawer,
  DrawerBody,
  DrawerFooterBar,
  IconButton,
  TypeIcon,
  type DetailDrawerProps,
} from '@aster/ui'
import { useState } from 'react'
import { CommentForm } from './comments'
import { WorkItemContent } from './content'
import type { FieldsPage } from './drawer-fields'
import { useTypeLabel } from './type-label'
import type { WorkItemDetail, WorkItemsPageProps } from './types'

export function WorkItemDrawer({
  detail,
  page,
  onClose,
  focusRequest,
  returnFocus,
}: {
  detail: WorkItemDetail | undefined
  page: FieldsPage & Pick<WorkItemsPageProps, 'space' | 'title'>
  onClose: () => void
} & Pick<DetailDrawerProps, 'focusRequest' | 'returnFocus'>) {
  const t = useMessages()
  const typeLabel = useTypeLabel()
  const [width, setWidth] = useState<number>()
  const [last, setLast] = useState(detail)
  // The drawer still shows its item while it slides out.
  if (detail && detail !== last) setLast(detail)
  const shown = detail ?? last
  if (!shown) return null
  const { item } = shown
  return (
    <DetailDrawer
      open={detail !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={[item.key, item.title].join(' ')}
      itemKey={item.id}
      width={width}
      onWidthChange={setWidth}
      focusRequest={focusRequest}
      returnFocus={returnFocus}
      labels={{ close: t('close'), resize: t('drawerResize') }}
      breadcrumb={
        <Breadcrumb
          label={t('pathLabel')}
          more={t('pathMore')}
          items={[
            { id: 'space', text: page.space },
            { id: 'type', text: page.title },
            { id: 'item', text: item.key },
          ]}
        />
      }
      actions={
        <IconButton
          icon="Star"
          label={t('iconButtonFollow')}
          pressed={shown.following}
          onClick={() => {
            shown.onFollowingChange(!shown.following)
          }}
        />
      }
    >
      <DrawerBody
        key={item.id}
        footer={
          <DrawerFooterBar>
            <CommentForm
              mentions={shown.mentions}
              people={page.schema.people}
              text={shown.draft}
              onTextChange={shown.onDraftChange}
              onSend={shown.onComment}
            />
          </DrawerFooterBar>
        }
      >
        <WorkItemContent
          detail={shown}
          page={page}
          kind={
            <>
              <TypeIcon type={item.type} size="sm" />
              {typeLabel(item.type)}
            </>
          }
        />
      </DrawerBody>
    </DetailDrawer>
  )
}

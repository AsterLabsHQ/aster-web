import { TypeIcon, useListFocus } from '@aster/ui'
import { useState } from 'react'
import { WorkItemDrawer } from './drawer'
import { ItemViews } from './item-views'
import type { WorkItemsPageProps } from './types'
import { useSaves } from './use-saves'

export function WorkItemsPage({
  title,
  type,
  space,
  sidebarButton,
  source,
}: WorkItemsPageProps) {
  const { detail } = source
  const focus = useListFocus()
  const saves = useSaves(source.onChange)
  const [focusRequest, setFocusRequest] = useState<object>()
  function open(id: string) {
    // Opening the shown item again moves the focus back into the drawer.
    if (detail?.item.id === id) setFocusRequest({})
    source.onOpen(id)
  }
  return (
    <>
      <ItemViews
        title={title}
        mark={<TypeIcon type={type} />}
        sidebarButton={sidebarButton}
        source={source}
        saves={saves}
        opened={detail?.item.id}
        onOpen={open}
        focusRef={focus.attach}
      />
      <WorkItemDrawer
        detail={detail}
        page={{ ...source, saves, title, space }}
        focusRequest={focusRequest}
        returnFocus={focus.ref}
        onClose={() => {
          source.onOpen(undefined)
        }}
      />
    </>
  )
}

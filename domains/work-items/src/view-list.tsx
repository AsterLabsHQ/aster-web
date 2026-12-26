import type { Message } from '@aster/i18n/work-items'
import type { ComponentType, ReactElement } from 'react'
import { createPart } from './part'
import { PartLoader } from './part-loader'
import type { WorkItemView } from './types'
import type { ViewContext } from './view-props'

export type View<Id extends WorkItemView = WorkItemView> = {
  readonly id: Id
  readonly name: Message
  // The page offers a view only when these items have what it shows.
  readonly fits: (context: ViewContext) => boolean
  readonly render: (context: ViewContext) => ReactElement | undefined
}

export function view<Id extends WorkItemView, Context extends ViewContext>(
  id: Id,
  name: Message,
  needs: (context: ViewContext) => Context | undefined,
  bring: () => Promise<{
    default: ComponentType<{ readonly context: Context }>
  }>,
): View<Id> {
  const part = createPart(bring)
  return {
    id,
    name,
    fits: (context) => needs(context) !== undefined,
    render: (context) => {
      const own = needs(context)
      return own && <PartLoader key={id} part={part} context={own} />
    },
  }
}

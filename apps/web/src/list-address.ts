import {
  useLocation,
  useNavigate,
  useRouter,
  useSearch,
} from '@tanstack/react-router'
import { useState } from 'react'
import { moduleAddress, viewAddress, type PlaceAt } from './addresses'
import type { Project } from './surroundings'
export type ListPlace =
  PlaceAt<typeof moduleAddress> | PlaceAt<typeof viewAddress>
type Module = Project['modules'][number]

export function useListAddress(place: ListPlace) {
  const { spaceId, projectId } = place
  const search = useSearch({
    from:
      'viewId' in place ? `/member${viewAddress}` : `/member${moduleAddress}`,
  })
  const { record } = search
  const all = 'all' in search ? search.all : undefined
  const quickFilterIds =
    'quickFilterIds' in search ? search.quickFilterIds : undefined
  const navigate = useNavigate()
  const { history } = useRouter()
  const { listBehind, focusView } = useLocation({
    select: ({ state }) => state,
  })
  // Going back takes a moment. A second press must not go back twice.
  const [leaving, setLeaving] = useState(false)
  if (leaving && record === undefined) setLeaving(false)
  function open(next: string | undefined) {
    if (next === undefined && listBehind === true) {
      if (!leaving) history.back()
      setLeaving(true)
      return
    }
    // Going back leaves the drawer at once, however many items it showed.
    const options = {
      replace: record !== undefined,
      state: {
        listBehind:
          next !== undefined && (record === undefined || listBehind === true),
      },
    }
    if ('viewId' in place)
      void navigate({
        ...options,
        to: viewAddress,
        params: place,
        search: { quickFilterIds, record: next },
      })
    else
      void navigate({
        ...options,
        to: moduleAddress,
        params: place,
        search: { all, record: next },
      })
  }
  function showView(viewId: string) {
    void navigate({
      to: viewAddress,
      params: { spaceId, projectId, viewId },
      search: {},
      state: { focusView: true },
    })
  }
  function showAll(module: Module) {
    void navigate({
      to: moduleAddress,
      params: { spaceId, projectId, moduleId: module.id },
      search: module.defaultViewId === undefined ? {} : { all: '1' },
      state: { focusView: true },
    })
  }
  function changeQuickFilters(ids: readonly string[]) {
    if ('viewId' in place)
      void navigate({
        to: viewAddress,
        params: place,
        search: {
          quickFilterIds: ids.length > 0 ? ids.join(',') : undefined,
          record,
        },
        replace: record !== undefined,
      })
  }
  return {
    record,
    open,
    showView,
    showAll,
    all,
    focusView,
    quick: quickFilterIds?.split(',') ?? [],
    changeQuickFilters,
  }
}

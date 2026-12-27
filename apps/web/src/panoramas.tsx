import { PanoramaPage, ViewsPage, type Place } from '@aster/panoramas'
import { useAllProjects, useSpaces } from '@aster/spaces'
import {
  useLocation,
  useNavigate,
  useSearch,
  useRouter,
} from '@tanstack/react-router'
import { useState } from 'react'
import { panoramaAddress, type PlaceAt } from './addresses'
import { part } from './part'
import { openPanoramas } from './server/panoramas'
import { useFrame } from './surroundings'

const Work = part(async () => (await import('./work')).WorkDrawer)

function useViews() {
  const { places, api } = useFrame()
  const [views] = useState(() => openPanoramas(api.server))
  const spaces = useSpaces(places.api)
  const projects = useAllProjects(places.api)
  return {
    api: views,
    spaces,
    projects,
    onTitle: places.onTitle,
    linkTo: places.links.panorama,
    back: places.links.panoramas,
  }
}

export function ViewsRoute() {
  return <ViewsPage context={useViews()} />
}

export function PanoramaRoute({
  place,
}: {
  place: PlaceAt<typeof panoramaAddress>
}) {
  const context = useViews()
  const { project, record } = useSearch({ from: '/member/views/$viewId' })
  const navigate = useNavigate()
  const { history } = useRouter()
  const behind = useLocation({
    select: (location) => location.state.listBehind,
  })
  const [leaving, setLeaving] = useState(false)
  if (leaving && record === undefined) setLeaving(false)

  function open(next: Place | undefined) {
    if (!next && behind === true) {
      if (!leaving) history.back()
      setLeaving(true)
      return
    }
    void navigate({
      to: panoramaAddress,
      params: place,
      search: next ? { project: next.projectId, record: next.recordId } : {},
      replace: record !== undefined,
      state: {
        listBehind:
          next !== undefined && (record === undefined || behind === true),
      },
    })
  }
  return (
    <PanoramaPage
      context={context}
      id={place.viewId}
      opened={
        project !== undefined && record !== undefined
          ? { projectId: project, recordId: record }
          : undefined
      }
      onOpen={open}
      renderItem={(opened) => (
        <Work waiting={null}>{(Drawer) => <Drawer opened={opened} />}</Work>
      )}
    />
  )
}

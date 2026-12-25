import { GlobalSearch, type GlobalSearchProps } from '@aster/search'
import { useAllProjects, type Places } from '@aster/spaces'
import { useState } from 'react'
import type { Api } from './composition'
import { openSearch } from './server/search'

export function SearchPart({
  places,
  api,
  open,
  onClose,
  returnFocus,
  page,
}: {
  places: Places
  api: Api
} & Pick<GlobalSearchProps, 'open' | 'onClose' | 'returnFocus' | 'page'>) {
  const [search] = useState(() => openSearch(api.server))
  const projects = useAllProjects(places.api)
  return (
    <GlobalSearch
      open={open}
      onClose={onClose}
      returnFocus={returnFocus}
      page={page}
      api={search}
      projectName={(projectId) =>
        projects.state === 'ready'
          ? projects.value.find(({ id }) => id === projectId)?.name
          : undefined
      }
      linkToItem={({ spaceId, projectId, id }) =>
        places.links.record(spaceId, projectId, id)
      }
      linkToProject={({ spaceId, id }) => places.links.project(spaceId, id)}
    />
  )
}

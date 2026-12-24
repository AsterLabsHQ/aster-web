import { useMessages } from '@aster/i18n'
import {
  SearchDialog,
  SearchResults,
  type NavTarget,
  type SearchDialogProps,
  type SearchHit,
} from '@aster/ui'
import { Bookmark, CircleCheck, FolderKanban } from '@aster/ui/icons'
import { useState } from 'react'
import type { Found, FoundItem, SearchApi } from './api'
import { lengthOf, titleRanges } from './match'
import { useSearch } from './use-search'

type Lookup = {
  readonly api: SearchApi
  // `undefined`: nobody knows it yet.
  readonly projectName: (projectId: string) => string | undefined
  readonly linkToItem: (item: FoundItem) => NavTarget
  readonly linkToProject: (project: Found) => NavTarget
}
export type GlobalSearchProps = Lookup & {
  readonly open: boolean
  readonly onClose: () => void
  // The page, which takes the focus after a choice.
  readonly page: NonNullable<SearchDialogProps['page']>
} & Pick<SearchDialogProps, 'returnFocus'>

// Finds items and projects wherever the member is.
export function GlobalSearch({
  open,
  onClose,
  returnFocus,
  page,
  ...lookup
}: GlobalSearchProps) {
  const t = useMessages()
  const [followed, setFollowed] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setFollowed(false)
  }
  return (
    <SearchDialog
      open={open}
      onClose={onClose}
      label={t('search')}
      returnFocus={returnFocus}
      page={followed ? page : undefined}
    >
      <Results
        lookup={lookup}
        onFollow={() => {
          setFollowed(true)
          onClose()
        }}
      />
    </SearchDialog>
  )
}

function Results({
  lookup: { api, projectName, linkToItem, linkToProject },
  onFollow,
}: {
  lookup: Lookup
  onFollow: () => void
}) {
  const t = useMessages()
  const [query, setQuery] = useState('')
  const text = query.trim()
  const { shown, busy, onRetry } = useSearch(api, text)
  const recent = shown?.query === ''
  function hit(
    found: Found,
    to: NavTarget,
  ): Pick<SearchHit, 'id' | 'to' | 'title' | 'ranges' | 'excerpt'> {
    const { match } = found
    return {
      id: found.id,
      to: {
        ...to,
        onFollow: () => {
          to.onFollow()
          onFollow()
        },
      },
      title: found.title,
      ranges: titleRanges(found),
      excerpt: match?.place === 'body' ? match : undefined,
    }
  }
  function note() {
    if (busy || !shown) return undefined
    const { items, projects, partial } = shown.result
    if (partial) return t('searchPartial')
    if (items.length > 0 || projects.length > 0) return undefined
    if (recent) return t('searchStart')
    // The server compares so few letters only with the start of a title.
    return lengthOf(text) < 3 ? t('searchShort') : t('searchNone')
  }
  return (
    <SearchResults
      label={t('searchResults')}
      placeholder={t('searchHint')}
      query={query}
      onQueryChange={setQuery}
      busy={busy ? t('searchBusy') : undefined}
      failed={
        onRetry && {
          text: t('searchFailed'),
          retry: t('drawerRetry'),
          onRetry,
        }
      }
      note={note()}
      groups={[
        {
          label: recent ? t('searchRecent') : t('searchItems'),
          hits: (shown?.result.items ?? []).map((item) => ({
            ...hit(item, linkToItem(item)),
            mark: item.done ? <CircleCheck /> : <Bookmark />,
            detail: projectName(item.projectId),
          })),
        },
        {
          label: t('shellProjects'),
          hits: (shown?.result.projects ?? []).map((project) => ({
            ...hit(project, linkToProject(project)),
            mark: <FolderKanban />,
          })),
        },
      ]}
    />
  )
}

import { useMessages } from '@aster/i18n/search'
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

const mostText = 200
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
  // It starts anew each time, also while it still fades out.
  const [opening, setOpening] = useState(0)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setFollowed(false)
      setOpening(opening + 1)
    }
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
        key={opening}
        opening={opening}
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
  opening,
  lookup: { api, projectName, linkToItem, linkToProject },
  onFollow,
}: {
  opening: number
  lookup: Lookup
  onFollow: () => void
}) {
  const t = useMessages()
  const [query, setQuery] = useState('')
  const text = query.trim().slice(0, mostText)
  const { shown, busy, onRetry } = useSearch(api, opening, text)
  const recent = shown?.query === ''
  function itemDetail({ displayCode, projectId }: FoundItem) {
    const project = projectName(projectId)
    if (displayCode === undefined) return project
    return project === undefined
      ? displayCode
      : t('timelineLinkSummary', { value: displayCode, summary: project })
  }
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
    // Short queries only match title and code prefixes.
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
      summary={t('searchCount', {
        count:
          (shown?.result.items.length ?? 0) +
          (shown?.result.projects.length ?? 0),
      })}
      groups={[
        {
          label: recent ? t('searchRecent') : t('searchItems'),
          hits: (shown?.result.items ?? []).map((item) => ({
            ...hit(item, linkToItem(item)),
            mark: item.done ? <CircleCheck /> : <Bookmark />,
            detail: itemDetail(item),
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

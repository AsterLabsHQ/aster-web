import { useMessages, type Message } from '@aster/i18n/work-items'
import { useOnScreen } from '@aster/platform'
import {
  Button,
  ErrorMessage,
  FilterChip,
  IconButton,
  NoticeBar,
  QuickFilterChips,
  type ViewBarProps,
} from '@aster/ui'
import { useState } from 'react'
import { BoardMenu } from './board-menu'
import { laneFields } from './question'
import { createPart } from '../part'
import { PartLoader } from '../part-loader'
import { usePickerLabels } from '../picker-labels'
import type { RecordType, RecordsApi } from '../record/api'
import type { ViewEditorContext } from './view-editor'
import { useViewWrites, type ViewCommand } from './use-views'
import {
  canCopyView,
  canEditQuickFilters,
  canSaveScale,
  canSaveView,
  changedView,
  editView,
  hasStatusColumns,
  openView,
  viewQuestion,
  type ViewState,
} from './view'
import type { SavedView, SavedViewsApi, ViewRefusal } from './view-types'

export type ViewSelection = {
  readonly items: readonly SavedView[]
  readonly current: SavedView | undefined
  readonly bound: boolean
  readonly canShare: boolean
  readonly quick: readonly string[]
  readonly onQuickChange: (ids: readonly string[]) => void
  readonly onSelect: (id: string | undefined) => void
  readonly onUnavailable: () => void
  readonly focus: object | undefined
}

type Panel = ViewEditorContext['panel']
function loadEditor() {
  return import('./view-editor')
}
const editor = createPart<ViewEditorContext>(loadEditor)

const reasons = {
  forbidden: 'recordForbidden',
  invalid: 'recordInvalid',
  failed: 'recordFailed',
  bound: 'savedBound',
  gone: 'placeGone',
  stale: 'savedConflict',
} as const satisfies Record<ViewRefusal, Message>

function notices(t: ReturnType<typeof useMessages>) {
  return {
    missing: { icon: 'CircleAlert', text: t('savedQuickMissing') },
    conflict: {
      icon: 'CircleAlert',
      text: t('savedConflict'),
      detail: t('savedConflictDetail'),
    },
    stale: {
      icon: 'CircleAlert',
      text: t('savedStale'),
      detail: t('savedStaleDetail'),
    },
    dirty: { icon: 'Pencil', text: t('savedDirty'), detail: undefined },
  } as const
}

function tab(view: SavedView) {
  return {
    id: view.id,
    name: view.name,
    personal: view.visibility === 'private',
    stale: view.stale,
  }
}

type Edit = { readonly base: SavedView | undefined; readonly draft: ViewState }

// Bind edits to the exact revision the person saw. A background read must never rebase a draft.
export function useViewTools(
  api: SavedViewsApi & Pick<RecordsApi, 'newKey'>,
  projectId: string,
  type: RecordType,
  views: ViewSelection,
  onOutdated: () => void,
) {
  const { current, items, onSelect, quick, onQuickChange } = views
  const t = useMessages()
  const { labels } = usePickerLabels()
  const present = useOnScreen()
  const { write, refresh, readCurrent } = useViewWrites(
    api,
    projectId,
    current?.id,
    () => {
      onSelect(undefined)
    },
  )
  const [edit, setEdit] = useState<Edit>()
  const [panel, setPanel] = useState<Panel>()
  const [menuFocus, setMenuFocus] = useState<object>()
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<ViewRefusal>()
  const [readFailed, setReadFailed] = useState(false)
  const [unknownQuick, setUnknownQuick] = useState(false)
  const base = edit?.base ?? current
  const draft = edit?.draft ?? openView(type, base)
  const dirty = base !== undefined && changedView(type, base, draft)
  // Also a list without a view has a filter or a scale to keep.
  const touched = JSON.stringify(draft) !== JSON.stringify(openView(type, base))
  const conflict = failure === 'stale' || base?.revision !== current?.revision
  const scaleHint = canSaveScale(draft) ? undefined : t('savedScaleUnsupported')
  const editable = base?.scope !== 'fixed'
  const canSave =
    current !== undefined &&
    base !== undefined &&
    current.canEdit &&
    !conflict &&
    canSaveView(type, base, draft)
  const canCopy = base !== undefined && canCopyView(base, draft)
  const showMenu =
    current !== undefined &&
    editable &&
    !conflict &&
    (current.canEdit ||
      (current.canDelete && current.lifecycleRevision !== undefined) ||
      canCopyView(current, openView(type, current)))
  const chosen = quick.filter((id) =>
    draft.quickFilters.some((item) => item.id === id),
  )
  const missing = unknownQuick || chosen.length !== quick.length
  function change(next: ViewState) {
    setEdit({ base, draft: next })
    if (failure !== 'stale') setFailure(undefined)
    const remaining = quick.filter((id) =>
      next.quickFilters.some((item) => item.id === id),
    )
    if (remaining.length !== quick.length) onQuickChange(remaining)
  }
  function toggle(id: string) {
    setUnknownQuick(false)
    onQuickChange(
      chosen.includes(id)
        ? chosen.filter((key) => id !== key)
        : [...chosen, id],
    )
  }
  function resetTo(latest: SavedView | undefined) {
    setEdit(undefined)
    setFailure(undefined)
    setReadFailed(false)
    setUnknownQuick(false)
    const kept = quick.filter(
      (id) => latest?.quickFilters?.some((item) => item.id === id) === true,
    )
    if (kept.length !== quick.length) onQuickChange(kept)
  }
  async function reopen() {
    if (!conflict || (current && current.revision !== base?.revision)) {
      resetTo(current)
      return
    }
    setPending(true)
    const latest = await readCurrent()
    if (!present()) return
    setPending(false)
    if (latest === null) views.onUnavailable()
    else if (
      latest &&
      (latest.revision !== base?.revision ||
        latest.lifecycleRevision !== base.lifecycleRevision)
    )
      resetTo(latest)
    else setReadFailed(true)
  }
  function show(next: Panel | undefined) {
    if (failure !== 'stale') setFailure(undefined)
    if (
      !edit &&
      current &&
      (next === 'rename' ||
        next === 'delete' ||
        next === 'quick' ||
        next === 'limits' ||
        next === 'save')
    )
      setEdit({ base: current, draft })
    if (next === undefined && !touched && !conflict && panel !== 'menu')
      setEdit((latest) => (latest === edit ? undefined : latest))
    if (panel === 'menu' && next === undefined) {
      setPanel((shown) => (shown === 'menu' ? undefined : shown))
      setMenuFocus({})
    } else setPanel(next)
  }
  async function send(command: ViewCommand) {
    if (pending) return
    if (
      command.kind !== 'create' &&
      (conflict ||
        !current ||
        (command.kind === 'delete'
          ? !current.canDelete || views.bound
          : !current.canEdit ||
            (command.body.replaceCriteria === true &&
              !current.canReplaceCriteria)))
    ) {
      setFailure(conflict ? 'stale' : 'forbidden')
      return
    }
    setPending(true)
    setFailure(undefined)
    const result = await write(command)
    if (!present()) return
    setPending(false)
    if (typeof result === 'string') {
      if (command.kind === 'delete' || result === 'forbidden') onOutdated()
      if (result === 'gone') views.onUnavailable()
      setFailure(result)
      if (result === 'stale' && command.kind === 'save') setPanel(undefined)
      return
    }
    setPanel(undefined)
    if (!result) return
    if (command.kind === 'create') {
      onSelect(result.id)
      return
    }
    // A private save doesn't block the toolbar. Keep any edits made during its request.
    setEdit((latest) =>
      latest && (command.kind === 'rename' || latest !== edit)
        ? { base: result, draft: latest.draft }
        : undefined,
    )
  }
  function submit(command: ViewCommand) {
    void send(command)
  }
  function save() {
    if (!base || !canSave) return
    if (base.visibility === 'shared') show('save')
    else {
      const body = editView(type, base, draft, base.name)
      if (body) submit({ kind: 'save', body })
    }
  }
  function lostQuick() {
    setUnknownQuick(true)
    void refresh()
  }
  const error = failure === undefined ? undefined : t(reasons[failure])
  const editing = panel !== undefined && (
    <PartLoader
      part={editor}
      context={{
        panel,
        type,
        saved: base,
        draft,
        bound: views.bound,
        canShare: views.canShare,
        pending,
        error: panel === 'saveAs' && failure === 'stale' ? undefined : error,
        newId: api.newKey,
        onPanel: show,
        onChange: change,
        onWrite: submit,
      }}
    />
  )
  const actions =
    showMenu &&
    (panel === 'menu' ? (
      editing
    ) : (
      <IconButton
        label={t('savedActions')}
        icon="Ellipsis"
        focusRequest={menuFocus}
        disabled={pending}
        onClick={() => {
          show('menu')
        }}
      />
    ))
  const bar: Omit<ViewBarProps, 'children'> = {
    items: [
      { id: '', name: t('savedAll') },
      ...items.filter((view) => view.visibility === 'shared').map(tab),
      ...items.filter((view) => view.visibility === 'private').map(tab),
    ],
    value: current?.id ?? '',
    onValueChange: (id) => {
      if (id !== (current?.id ?? '')) onSelect(id === '' ? undefined : id)
    },
    onCreate: () => {
      show('new')
    },
    actions,
    focusRequest: views.focus,
    labels: {
      label: t('savedViews'),
      more: t('savedMore'),
      create: t('savedNew'),
      personal: t('savedPrivate'),
      stale: t('savedStale'),
      search: { ...labels, search: t('savedSearch') },
    },
  }
  const stale = current?.stale === true
  const messages = notices(t)
  const notice = conflict
    ? messages.conflict
    : stale
      ? messages.stale
      : messages.dirty
  const saving =
    dirty || stale || conflict || (panel === undefined && error !== undefined)
  return {
    draft,
    change,
    bar,
    question: viewQuestion(projectId, type, base, draft, chosen),
    onQuickMissing: lostQuick,
    dialog: panel !== 'menu' && editing,
    trailing: (
      <>
        {hasStatusColumns(draft) && (
          <BoardMenu
            fields={laneFields(type, t('gridOwner'))}
            lane={draft.lane}
            onLaneChange={(lane) => {
              change({ ...draft, lane })
            }}
            onLimits={() => {
              show('limits')
            }}
          />
        )}
        {draft.foreign && (
          <FilterChip
            text={t('savedElsewhere')}
            removeLabel={t('savedRemoveElsewhere')}
            onRemove={() => {
              change({ ...draft, foreign: false })
            }}
            onClick={() => {
              change({ ...draft, foreign: false })
            }}
          />
        )}
        {draft.quickFilters.length > 0 && (
          <QuickFilterChips
            label={t('savedQuick')}
            items={draft.quickFilters}
            selected={chosen}
            onToggle={toggle}
          />
        )}
        {current && canEditQuickFilters(current) && !conflict && (
          <IconButton
            icon="Settings"
            label={t('savedQuick')}
            disabled={pending}
            onClick={() => {
              show('quick')
            }}
          />
        )}
        {!base && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              show('saveAs')
            }}
          >
            {t('savedAs')}
          </Button>
        )}
      </>
    ),
    notice: (
      <>
        {missing && (
          <NoticeBar
            label={t('savedQuick')}
            text={messages.missing.text}
            icon={messages.missing.icon}
          >
            <Button
              size="sm"
              onClick={() => {
                setUnknownQuick(false)
                onQuickChange(unknownQuick ? [] : chosen)
              }}
            >
              {t('panelRemoveItem')}
            </Button>
          </NoticeBar>
        )}
        {saving && (
          <NoticeBar
            label={t('savedViews')}
            icon={notice.icon}
            text={dirty && !conflict ? messages.dirty.text : notice.text}
            detail={notice.detail ?? scaleHint}
            error={
              conflict && readFailed ? (
                <ErrorMessage>{t('recordFailed')}</ErrorMessage>
              ) : (
                !conflict &&
                panel === undefined &&
                error !== undefined && <ErrorMessage>{error}</ErrorMessage>
              )
            }
          >
            {(dirty || conflict) && (
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  void reopen()
                }}
              >
                {t(conflict ? 'savedLatest' : 'savedReset')}
              </Button>
            )}
            {canSave && (
              <Button size="sm" disabled={pending} onClick={save}>
                {t(pending ? 'memberSaving' : 'composerSave')}
              </Button>
            )}
            {canCopy && dirty && (
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  show('saveAs')
                }}
              >
                {t('savedAsNew')}
              </Button>
            )}
          </NoticeBar>
        )}
      </>
    ),
  }
}

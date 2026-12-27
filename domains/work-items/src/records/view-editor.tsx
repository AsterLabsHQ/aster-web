import { useMessages } from '@aster/i18n/work-items'
import {
  Box,
  Button,
  ConfirmDialog,
  FormDialog,
  IconButton,
  Inline,
  Input,
  Menu,
  MenuItem,
  RadioGroup,
} from '@aster/ui'
import { useState } from 'react'
import { canCopyView, editView, newView, openView, quickFilter } from './view'
import type { RecordType } from '../record/api'
import { LimitsEditor } from './limits-editor'
import type { ViewCommand } from './use-views'
import type { ViewState } from './view'
import type { NewView, SavedView, ViewQuickFilter } from './view-types'

type Panel =
  | 'menu'
  | 'new'
  | 'saveAs'
  | 'copy'
  | 'rename'
  | 'save'
  | 'delete'
  | 'quick'
  | 'limits'
export type ViewEditorContext = {
  readonly panel: Panel
  readonly type: RecordType
  readonly saved: SavedView | undefined
  readonly draft: ViewState
  readonly canShare: boolean
  readonly bound: boolean
  readonly pending: boolean
  readonly error: string | undefined
  readonly newId: () => string
  readonly onPanel: (panel: Panel | undefined) => void
  readonly onChange: (next: ViewState) => void
  readonly onWrite: (command: ViewCommand) => void
}

type WithView = { context: ViewEditorContext; saved: SavedView }
type Props = { context: ViewEditorContext }

function Actions({ context, saved }: WithView) {
  const t = useMessages()
  const label = t('savedActions')
  const { onPanel } = context
  return (
    <Menu
      label={label}
      trigger={{ iconOnly: true, label, icon: 'Ellipsis' }}
      defaultOpen
      align="end"
      onOpenChange={(open) => {
        if (!open) onPanel(undefined)
      }}
    >
      {saved.canEdit && (
        <MenuItem
          icon="Pencil"
          onSelect={() => {
            onPanel('rename')
          }}
        >
          {t('savedRename')}
        </MenuItem>
      )}
      {canCopyView(saved, openView(context.type, saved)) && (
        <MenuItem
          onSelect={() => {
            onPanel('copy')
          }}
        >
          {t('savedCopy')}
        </MenuItem>
      )}
      {saved.canDelete && saved.lifecycleRevision !== undefined && (
        <MenuItem
          tone="destructive"
          onSelect={() => {
            onPanel('delete')
          }}
        >
          {t('savedDelete')}
        </MenuItem>
      )}
    </Menu>
  )
}

function visibilityOptions(
  canShare: boolean,
  t: ReturnType<typeof useMessages>,
) {
  const choices: { value: NewView['visibility']; label: string }[] = [
    { value: 'private', label: t('savedPrivate') },
  ]
  if (canShare) choices.push({ value: 'shared', label: t('savedShared') })
  return choices
}

function Naming({ context }: Props) {
  const t = useMessages()
  const { panel, saved, draft, type, pending, error, onPanel, onWrite } =
    context
  const rename = panel === 'rename'
  const copy = panel === 'copy'
  const [name, setName] = useState(() => {
    if (rename && saved) return saved.name
    return copy && saved ? t('savedCopyOf', { name: saved.name }) : ''
  })
  const [visibility, setVisibility] = useState<NewView['visibility']>('private')
  const [checked, setChecked] = useState(false)
  const selected = context.canShare ? visibility : 'private'
  const missing = name.trim() === ''
  function submit() {
    setChecked(true)
    if (missing) return
    if (rename && saved) {
      const body = editView(type, saved, openView(type, saved), name)
      if (body) onWrite({ kind: 'rename', body })
      return
    }
    // A copy starts at the published revision. Save as includes the local edits.
    const source = panel === 'new' ? undefined : saved
    const next = copy || panel === 'new' ? openView(type, source) : draft
    const body = newView(type, source, next, name, selected)
    if (body) onWrite({ kind: 'create', body })
  }
  return (
    <FormDialog
      open
      title={t(
        rename
          ? 'savedRenameTitle'
          : copy
            ? 'savedCopyTitle'
            : panel === 'new'
              ? 'savedNew'
              : 'savedAsNew',
      )}
      description={t(
        rename
          ? 'savedRenameDetail'
          : panel === 'new'
            ? 'savedNewDetail'
            : 'savedCreateDetail',
      )}
      submitLabel={t('composerSave')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      error={error}
      onSubmit={submit}
      onOpenChange={() => {
        onPanel(undefined)
      }}
    >
      <Input
        label={t('savedName')}
        value={name}
        onChange={setName}
        error={checked && missing ? t('placeNameRequired') : undefined}
      />
      {!rename && (
        <RadioGroup<NewView['visibility']>
          label={t('savedVisibility')}
          value={visibility}
          options={visibilityOptions(context.canShare, t)}
          onValueChange={setVisibility}
          disabled={pending}
        />
      )}
    </FormDialog>
  )
}

function confirmation(
  removing: boolean,
  name: string,
  t: ReturnType<typeof useMessages>,
) {
  return removing
    ? {
        tone: 'destructive' as const,
        title: t('savedDeleteTitle', { name }),
        detail: t('savedDeleteDetail'),
        action: t('savedDelete'),
      }
    : {
        tone: 'primary' as const,
        title: t('savedShareTitle', { name }),
        detail: t('savedShareDetail'),
        action: t('composerSave'),
      }
}

function Confirm({ context, saved }: WithView) {
  const t = useMessages()
  const { panel, draft, type, pending, bound, error, onPanel, onWrite } =
    context
  const removing = panel === 'delete'
  const prompt = confirmation(removing, saved.name, t)
  function close() {
    onPanel(undefined)
  }
  function confirm() {
    if (removing) {
      if (!bound && saved.canDelete && saved.lifecycleRevision !== undefined)
        onWrite({ kind: 'delete', revision: saved.lifecycleRevision })
    } else {
      const body = editView(type, saved, draft, saved.name)
      if (body) onWrite({ kind: 'save', body })
    }
  }
  if (removing && bound)
    return (
      <FormDialog
        open
        title={t('savedDefault')}
        description={t('savedBound')}
        submitLabel={t('close')}
        onOpenChange={close}
        onSubmit={close}
      >
        {null}
      </FormDialog>
    )
  return (
    <ConfirmDialog
      open
      title={prompt.title}
      description={prompt.detail}
      tone={prompt.tone}
      confirmLabel={prompt.action}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('itemsUpdating') : undefined}
      onConfirm={confirm}
      onOpenChange={close}
      error={error}
    />
  )
}

function quickProblem(items: readonly ViewQuickFilter[]) {
  const names = items.map((item) => item.name.trim())
  if (names.includes('')) return 'placeNameRequired'
  if (names.some((name) => Array.from(name).length > 60))
    return 'savedQuickLength'
  if (new Set(names).size !== names.length) return 'savedQuickDuplicate'
  return
}

function QuickEditor({ context }: Props) {
  const { draft, type, newId, onChange, onPanel } = context
  const t = useMessages()
  const [items, setItems] = useState(draft.quickFilters)
  const [added, setAdded] = useState<string>()
  const [checked, setChecked] = useState(false)
  const [focus, setFocus] = useState<{ id: string }>()
  const filter = quickFilter(type, draft)
  const problem = quickProblem(items)
  function add() {
    if (!filter || items.length >= 10) return
    const id = newId()
    setItems([...items, { id, name: '', filter }])
    setAdded(id)
    setFocus({ id })
  }
  function remove(id: string) {
    const index = items.findIndex((item) => item.id === id)
    if (id === added) setAdded(undefined)
    const next = items.filter((item) => item.id !== id)
    setItems(next)
    setFocus({ id: (next.at(index) ?? next.at(-1))?.id ?? '' })
  }
  function submit() {
    setChecked(true)
    if (problem) return
    onChange({
      ...draft,
      query:
        added === undefined
          ? draft.query
          : { ...draft.query, filter: { match: 'all', items: [] } },
      quickFilters: items.map((item) => ({ ...item, name: item.name.trim() })),
    })
    onPanel(undefined)
  }
  function row(item: ViewQuickFilter) {
    function rename(name: string) {
      setItems(
        items.map((other) =>
          other.id === item.id ? { ...other, name } : other,
        ),
      )
    }
    return (
      <Inline key={item.id} className="items-center gap-2">
        <Box className="w-full min-w-0">
          <Input
            label={t('savedQuickName')}
            labelHidden
            value={item.name}
            onChange={rename}
            focusRequest={focus?.id === item.id ? focus : undefined}
          />
        </Box>
        <IconButton
          icon="X"
          label={t('savedQuickRemove', { name: item.name })}
          onClick={() => {
            remove(item.id)
          }}
        />
      </Inline>
    )
  }
  function close() {
    onPanel(undefined)
  }
  const empty = draft.quickFilters.length === 0 && filter === undefined
  return (
    <FormDialog
      open
      title={t('savedQuick')}
      description={t(empty ? 'savedQuickEmpty' : 'savedQuickDetail')}
      submitLabel={t(empty ? 'close' : 'savedDone')}
      cancelLabel={empty ? undefined : t('stepCancel')}
      onOpenChange={close}
      onSubmit={empty ? close : submit}
      error={checked && problem !== undefined ? t(problem) : undefined}
    >
      {items.map(row)}
      {filter && added === undefined && (
        <Button
          variant="outline"
          size="sm"
          icon="Plus"
          focusRequest={focus?.id === '' ? focus : undefined}
          disabled={items.length >= 10}
          onClick={add}
        >
          {t('savedQuickAdd')}
        </Button>
      )}
    </FormDialog>
  )
}

export default function ViewEditor({ context }: Props) {
  const { panel, saved } = context
  if (panel === 'menu' && saved)
    return <Actions context={context} saved={saved} />
  if (panel === 'quick') return <QuickEditor context={context} />
  if (panel === 'limits')
    return (
      <LimitsEditor
        type={context.type}
        draft={context.draft}
        onChange={context.onChange}
        onClose={() => {
          context.onPanel(undefined)
        }}
      />
    )
  if ((panel === 'save' || panel === 'delete') && saved)
    return <Confirm context={context} saved={saved} />
  return <Naming context={context} />
}

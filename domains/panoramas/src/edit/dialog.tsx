import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/panoramas'
import {
  ActionList,
  Button,
  Description,
  FormDialog,
  FormGroup,
  FormSkeleton,
  FormValue,
  Input,
  RadioGroup,
  SearchSelect,
  type ReturnFocus,
} from '@aster/ui'
import { useState } from 'react'
import type {
  EditView,
  NewView,
  PanoramaApi,
  PanoramaView,
  Project,
  Space,
} from '../data/api'
import { useChoices } from '../texts'
import {
  choice,
  filterSummary,
  mappingSummary,
  namedProjects,
  scopeChoices,
  sourceName,
  visibilityChoices,
} from './choices'
import { sourceKey, type Catalog } from './columns'
import { useCatalog } from './data'
import { Columns } from './mapping'
import {
  conflicted,
  inputOf,
  needsSources,
  openDraft,
  validName,
  type Draft,
} from './model'
import { Sources } from './sources'

type Props = {
  readonly api: PanoramaApi
  readonly spaces: readonly Space[]
  readonly projects: readonly Project[]
  readonly view: PanoramaView | undefined
  readonly current: PanoramaView | undefined
  readonly pending: boolean
  readonly stale: boolean
  readonly onRetry: () => void
  readonly error: string | undefined
  readonly onSave: (input: NewView | EditView) => void
  readonly open: boolean
  readonly returnFocus: ReturnFocus
  readonly onClose: () => void
  readonly onClosed: () => void
}

function Home({
  draft,
  spaces,
  onChange,
  checked,
}: Pick<Props, 'spaces'> & {
  draft: Draft
  checked: boolean
  onChange: (draft: Draft) => void
}) {
  const t = useMessages()
  const labels = useChoices()
  const space = spaces.find((one) => one.id === draft.spaceId)
  const choices = spaces.map(({ id, name }) => choice(id, name))
  const forbidden = draft.visibility === 'shared' && space?.role !== 'admin'
  return (
    <>
      <SearchSelect
        label={t('panoHomeSpace')}
        labels={labels}
        placeholder={t('panoChooseSpace')}
        items={choices}
        value={choices.find((one) => one.id === space?.id) ?? null}
        onValueChange={(one) => {
          if (one) onChange({ ...draft, spaceId: one.id })
        }}
        error={
          checked && !space
            ? t('panoChooseSpace')
            : forbidden
              ? t('panoAdminsShare')
              : undefined
        }
      />
      <RadioGroup<Draft['visibility']>
        label={t('panoVisibility')}
        options={visibilityChoices(t, space)}
        value={draft.visibility}
        onValueChange={(visibility) => {
          onChange({ ...draft, visibility })
        }}
      />
      <RadioGroup<Draft['scope']>
        label={t('panoScope')}
        options={scopeChoices(t)}
        value={draft.scope}
        onValueChange={(scope) => {
          onChange({ ...draft, scope })
        }}
      />
    </>
  )
}

function Latest({
  view,
  projects,
  catalog,
}: {
  view: PanoramaView
  projects: readonly Project[]
  catalog: Catalog
}) {
  const t = useMessages()
  const locale = useLocale()
  const rows = (view.sources ?? []).map((one) => ({
    id: sourceKey(one),
    name: sourceName(t, projects, catalog, one),
    detail: filterSummary(t, locale, catalog, one),
  }))
  return (
    <FormGroup label={t('panoLatest', { name: view.name })}>
      <ActionList label={t('panoSources')} rows={rows} />
      {view.columns?.map((column) => (
        <FormValue
          key={column.id}
          label={column.name}
          emptyText={t('panoUnmapped')}
        >
          {mappingSummary(t, projects, catalog, column.mappings)}
        </FormValue>
      ))}
      <Description>{t('panoReopen')}</Description>
    </FormGroup>
  )
}

export function EditDialog({
  api,
  spaces,
  projects: available,
  view,
  current,
  pending,
  error,
  stale: refused,
  onRetry,
  onSave,
  open,
  returnFocus,
  onClose,
  onClosed,
}: Props) {
  const t = useMessages()
  const projects = namedProjects(t, available, spaces)
  const [draft, setDraft] = useState(() =>
    openDraft(view, spaces.at(0)?.id ?? ''),
  )
  const [checked, setChecked] = useState(false)
  const { answer, catalog } = useCatalog(api, projects, current, draft.sources)
  const stale = conflicted(view, current)
  const home = spaces.find((one) => one.id === draft.spaceId)
  const allowed =
    view !== undefined ||
    (home !== undefined &&
      (draft.visibility === 'private' || home.role === 'admin'))
  const blocked = refused || stale || answer.state !== 'ready'
  function change(next: Draft) {
    if (!pending) setDraft(next)
  }
  function submit() {
    setChecked(true)
    if (pending || blocked || !allowed) return
    const body = inputOf(view, draft, catalog)
    if (body) onSave(body)
  }
  const nameMissing = draft.name.trim() === ''
  const issue =
    checked && !validName(draft.name)
      ? nameMissing
        ? t('placeNameRequired')
        : t('textMost', { most: 120 })
      : undefined
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t(view ? 'panoEditTitle' : 'panoNew')}
      description={t(view ? 'panoEditHint' : 'panoNewHint')}
      submitLabel={t(view ? 'composerSave' : 'createSubmit')}
      cancelLabel={t('stepCancel')}
      error={error}
      pending={pending ? t('memberSaving') : undefined}
      onSubmit={submit}
      blocked={blocked}
    >
      <Input
        label={t('panoViewName')}
        value={draft.name}
        onChange={(name) => {
          change({ ...draft, name })
        }}
        error={issue}
      />
      {view ? (
        <Description>
          {t('panoHomeSummary', {
            space: home?.name ?? t('placeGone'),
            visibility: t(
              view.visibility === 'private' ? 'panoPrivate' : 'panoShared',
            ),
            scope: t(view.scope === 'fixed' ? 'panoFixed' : 'panoCondition'),
          })}
        </Description>
      ) : (
        <Home
          draft={draft}
          spaces={spaces}
          onChange={change}
          checked={checked}
        />
      )}
      {refused && !stale && (
        <Button onClick={onRetry}>{t('drawerRetry')}</Button>
      )}
      {stale && current && (
        <Latest view={current} projects={projects} catalog={catalog} />
      )}
      {answer.state === 'loading' && (
        <FormSkeleton label={t('placesLoading')} />
      )}
      {answer.state === 'failed' && (
        <>
          <Description>{t('panoTypesFailed')}</Description>
          <Button onClick={answer.onRetry}>{t('drawerRetry')}</Button>
        </>
      )}
      {answer.state === 'ready' && (
        <>
          <Sources
            api={api}
            projects={projects}
            creating={view === undefined}
            catalog={catalog}
            draft={draft}
            checked={checked}
            replacing={needsSources(draft, view)}
            pending={pending}
            onChange={change}
          />
          <Columns
            projects={projects}
            catalog={catalog}
            draft={draft}
            checked={checked}
            pending={pending}
            newId={api.newId}
            onChange={change}
          />
        </>
      )}
    </FormDialog>
  )
}

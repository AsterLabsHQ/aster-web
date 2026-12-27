import { useMessages } from '@aster/i18n/panoramas'
import {
  ActionList,
  Button,
  ConfirmDialog,
  Description,
  FormGroup,
  FormSkeleton,
  SearchSelect,
  useOpening,
  type ActionRow,
} from '@aster/ui'
import { useState } from 'react'
import type { Project, SourceType } from '../data/api'
import { commands } from '../context'
import { useChoices } from '../texts'
import { choice, controls, sourceName } from './choices'
import { sourceKey, type Catalog } from './columns'
import { Conditions } from './conditions'
import type { useCatalog } from './data'
import {
  removeSource,
  sourceProblem,
  type Draft,
  type SourceDraft,
} from './model'

type SourcesProps = {
  picker: ReturnType<typeof useCatalog>['picker']
  projects: readonly Project[]
  creating: boolean
  catalog: Catalog
  draft: Draft
  checked: boolean
  replacing: boolean
  pending: boolean
  onChange: (draft: Draft) => void
}

function PickType({
  types,
  projectId,
  sources,
  onAdd,
}: {
  types: ReadonlyMap<string, SourceType>
  projectId: string
  sources: readonly SourceDraft[]
  onAdd: (source: SourceDraft) => void
}) {
  const t = useMessages()
  const labels = useChoices()
  const used = new Set(
    sources
      .filter((one) => one.projectId === projectId)
      .map((one) => one.typeId),
  )
  const choices = [...types.values()].filter((one) => !used.has(one.id))
  if (!choices.length) return <Description>{t('panoNoTypes')}</Description>
  return (
    <SearchSelect
      label={t('panoItemType')}
      labels={labels}
      placeholder={t('panoChooseType')}
      items={choices.map(({ id, name }) => choice(id, name))}
      value={null}
      onValueChange={(item) => {
        const selected = choices.find(({ id }) => id === item?.id)
        if (selected) onAdd({ projectId, typeId: selected.id, selected })
      }}
    />
  )
}

export function Sources({
  picker,
  projects,
  creating,
  catalog,
  draft,
  checked,
  replacing,
  pending,
  onChange,
}: SourcesProps) {
  const t = useMessages()
  const labels = useChoices()
  const { projectId, setProject, types } = picker
  const [focusProject, requestProject] = useState<object>()
  const [expanded, setExpanded] = useState<string>()
  const { start, now: removal } = useOpening<{
    source: SourceDraft
    name: string
  }>()
  const choices = projects.map(({ id, name }) => choice(id, name))
  const selected = choices.find((one) => one.id === projectId)
  const { sources } = draft
  function rowOf(source: SourceDraft, index: number): ActionRow {
    const id = sourceKey(source)
    if (picker.missing.has(source.projectId)) {
      const loading = picker.loading.has(source.projectId)
      return { id, name: t(loading ? 'placesLoading' : 'panoMissingType') }
    }
    const name = sourceName(t, projects, catalog, source)
    const type = catalog.get(id)
    const open = expanded === id
    const issue = sourceProblem(source, catalog, replacing)
    const filtered = source.criteria
      ? source.criteria.rows.length > 0
      : source.filter !== undefined
    return {
      id,
      name,
      meta:
        source.unavailable === true
          ? t('panoFilterWithheld')
          : filtered
            ? t('panoFiltered')
            : undefined,
      error: checked && issue ? t(issue) : undefined,
      actionLabel: type ? t('panoGridFilter') : undefined,
      actionAriaLabel: t('panoFilterFor', { name }),
      actionExpanded: open,
      onAction: () => {
        setExpanded(open ? undefined : id)
      },
      pending: pending ? t('memberSaving') : undefined,
      menu: {
        label: t('panoSourceMenu', { name }),
        items: [
          {
            label: t('panoRemoveSource'),
            tone: commands.tone,
            onSelect: (button) => {
              start({ source, name }, button)
            },
          },
        ],
      },
      panel: open && type && (
        <Conditions
          type={type}
          source={source}
          checked={checked}
          onChange={(next) => {
            onChange({ ...draft, sources: sources.with(index, next) })
          }}
        />
      ),
    }
  }
  return (
    <FormGroup
      label={t('panoSources')}
      error={
        checked && sources.length === 0 && creating
          ? t('panoNeedSource')
          : undefined
      }
    >
      <ActionList label={t('panoSources')} rows={sources.map(rowOf)} />
      {picker.retry && (
        <>
          <Description>{t('panoTypesFailed')}</Description>
          <div className="flex">
            <Button size={controls.size} onClick={picker.retry}>
              {t('drawerRetry')}
            </Button>
          </div>
        </>
      )}
      {sources.length < 200 ? (
        <>
          <SearchSelect
            label={t('project')}
            focusRequest={focusProject}
            labels={labels}
            placeholder={t('panoChooseProject')}
            items={choices}
            value={selected ?? null}
            onValueChange={(item) => {
              setProject(item?.id)
            }}
          />
          {selected && picker.loading.has(selected.id) && (
            <FormSkeleton single label={t('placesLoading')} />
          )}
          {selected && types && (
            <PickType
              key={selected.id}
              types={types}
              projectId={selected.id}
              sources={sources}
              onAdd={(source) => {
                onChange({ ...draft, sources: [...sources, source] })
                requestProject({})
              }}
            />
          )}
        </>
      ) : (
        <Description>{t('panoSourceLimit')}</Description>
      )}
      {removal && (
        <ConfirmDialog
          key={removal.number}
          open={removal.open}
          returnFocus={removal.returnFocus}
          title={t('panoDropSource', { name: removal.value.name })}
          description={t(
            draft.scope === 'fixed' ? 'panoDropFixedDetail' : 'panoDropDetail',
          )}
          tone={commands.tone}
          confirmLabel={t('panoRemoveSource')}
          cancelLabel={t('stepCancel')}
          onOpenChange={removal.onClose}
          onClosed={removal.onClosed}
          onConfirm={() => {
            onChange(removeSource(draft, removal.value.source))
            removal.onClose()
          }}
        />
      )}
    </FormGroup>
  )
}

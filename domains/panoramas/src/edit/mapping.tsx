import { useMessages } from '@aster/i18n/panoramas'
import {
  ActionList,
  Button,
  Description,
  FormGroup,
  Inline,
  Input,
  SearchSelect,
  Stack,
  type ActionRow,
} from '@aster/ui'
import { useState } from 'react'
import type { Project, Source } from '../data/api'
import { commands } from '../context'
import { useChoices } from '../texts'
import { choice, controls, mappingSummary, sourceName } from './choices'
import {
  fieldsFor,
  remap,
  sourceKey,
  suggestions,
  type Catalog,
  type ColumnDraft,
  type Suggestion,
} from './columns'
import { columnProblem, validName, type Draft } from './model'

type ColumnsProps = {
  catalog: Catalog
  projects: readonly Project[]
  draft: Draft
  checked: boolean
  pending: boolean
  newId: () => string
  onChange: (draft: Draft) => void
}

function Mappings({
  catalog,
  projects,
  sources,
  column,
  checked,
  focus,
  onChange,
}: Pick<ColumnsProps, 'catalog' | 'projects' | 'checked'> & {
  column: ColumnDraft
  sources: readonly Source[]
  focus: object | undefined
  onChange: (column: ColumnDraft) => void
}) {
  const t = useMessages()
  const labels = useChoices()
  function fieldOf(source: Source) {
    const id = sourceKey(source)
    const title = sourceName(t, projects, catalog, source)
    const fields = fieldsFor(catalog, column, source)
    const options = fields.map((field) => choice(field.id, field.name))
    const mapping = column.mappings?.find((one) => sourceKey(one) === id)
    const value = options.find((one) => one.id === mapping?.fieldId)
    return (
      <SearchSelect
        key={id}
        allowClear
        label={title}
        labels={labels}
        items={options}
        placeholder={t('panoUnmapped')}
        value={value ?? null}
        error={mapping && !value ? t('panoMissingField') : undefined}
        onValueChange={(one) => {
          onChange(remap(column, source, one?.id))
        }}
      />
    )
  }
  return (
    <Stack className="gap-2">
      <Input
        label={t('panoHeading')}
        value={column.name}
        focusRequest={focus}
        error={
          checked && !validName(column.name)
            ? t('panoHeadingRequired')
            : undefined
        }
        onChange={(name) => {
          onChange({ ...column, name })
        }}
      />
      {column.unavailable === true && (
        <Description>{t('panoRepairMapping')}</Description>
      )}
      {sources.map(fieldOf)}
    </Stack>
  )
}

function Suggest({
  matches,
  available,
  onAdd,
}: {
  matches: readonly Suggestion[]
  available: number
  onAdd: (matches: readonly Suggestion[]) => void
}) {
  const t = useMessages()
  const labels = useChoices()
  if (matches.length <= available)
    return (
      <Button
        size={controls.size}
        disabled={!matches.length}
        onClick={() => {
          onAdd(matches)
        }}
      >
        {t('panoSuggest')}
      </Button>
    )
  return (
    <SearchSelect
      label={t('panoSuggest')}
      placeholder={t('panoChooseSuggestion')}
      labels={labels}
      items={matches.map(({ name }, index) => choice(String(index), name))}
      value={null}
      onValueChange={(item) => {
        const found = item && matches.at(Number(item.id))
        if (found) onAdd([found])
      }}
    />
  )
}

export function Columns({
  catalog,
  projects,
  draft,
  checked,
  pending,
  newId,
  onChange,
}: ColumnsProps) {
  const t = useMessages()
  const [expanded, setExpanded] = useState<string>()
  const [focus, setFocus] = useState<{ id: string }>()
  const { sources, columns } = draft
  const matches = suggestions(catalog, sources, columns)
  function add(items: readonly Suggestion[]) {
    const next = items.map((one) => ({ ...one, key: newId() }))
    onChange({ ...draft, columns: [...columns, ...next] })
    const first = next.at(0)
    if (first) {
      setExpanded(first.key)
      setFocus({ id: first.key })
    }
  }
  function rowOf(column: ColumnDraft, index: number): ActionRow {
    const id = column.key
    const name =
      column.name.trim() || t('panoColumnAt', { position: index + 1 })
    const open = expanded === id
    const issue = columnProblem(column)
    return {
      name,
      id,
      detail: mappingSummary(t, projects, catalog, column.mappings),
      error: checked && issue ? t(issue) : undefined,
      actionLabel: t('panoMap'),
      actionAriaLabel: t('panoMapNamed', { name }),
      actionExpanded: open,
      pending: pending ? t('memberSaving') : undefined,
      onAction: () => {
        setExpanded(open ? undefined : id)
      },
      menu: {
        label: t('panoColumnMenu', { name }),
        items: [
          {
            label: t('panoRemoveColumn'),
            tone: commands.tone,
            onSelect: () => {
              onChange({ ...draft, columns: columns.toSpliced(index, 1) })
            },
          },
        ],
      },
      panel: open && (
        <Mappings
          catalog={catalog}
          projects={projects}
          column={column}
          sources={sources}
          checked={checked}
          focus={focus?.id === id ? focus : undefined}
          onChange={(next) => {
            onChange({ ...draft, columns: columns.with(index, next) })
          }}
        />
      ),
    }
  }
  return (
    <FormGroup label={t('panoColumns')}>
      <Description>{t('panoColumnsHint')}</Description>
      <ActionList label={t('panoColumns')} rows={columns.map(rowOf)} />
      {columns.length >= 20 ? (
        <Description>{t('panoColumnLimit')}</Description>
      ) : (
        <Inline className="items-center gap-2">
          <Button
            size={controls.size}
            icon={commands.plus}
            disabled={!sources.length}
            onClick={() => {
              add([{ name: '', mappings: [] }])
            }}
          >
            {t('panoColumnAdd')}
          </Button>
          <Suggest
            available={20 - columns.length}
            matches={matches}
            onAdd={add}
          />
        </Inline>
      )}
    </FormGroup>
  )
}

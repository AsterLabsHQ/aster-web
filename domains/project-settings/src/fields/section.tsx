import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/project-settings'
import {
  ActionList,
  Button,
  ConfirmDialog,
  EmptyState,
  MenuItem,
  SearchField,
  ViewFilters,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type { Field, ProjectSettings, Refusal } from '../api'
import { changesOf } from '../changes'
import { refusalText } from '../refusal-text'
import type { SettingsActions } from '../use-settings'
import { FieldDialog } from './dialog'
import { dropField, usersOf } from './edit'
import { kindOf } from './kinds'

type Opened = Pick<FormDialogProps, 'open' | 'returnFocus'> & {
  readonly field?: Field
}

// The fields of a project. Several types can use the same one.
export function FieldsSection({
  settings: { published, draft },
  save,
  newId,
}: {
  readonly settings: ProjectSettings
  readonly save: SettingsActions['save']
  readonly newId: () => string
}) {
  const t = useMessages()
  const [query, setQuery] = useState('')
  const [dialog, setDialog] = useState<Opened>()
  const [removal, setRemoval] = useState<{ field: Field; open: boolean }>()
  const [removing, setRemoving] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  const list = new Intl.ListFormat(useLocale(), { type: 'unit' })
  const { definition } = draft
  const changes = changesOf(published.definition.fields, definition.fields)
  const part = query.trim().toLocaleLowerCase()
  const found = definition.fields.filter(({ name }) =>
    name.toLocaleLowerCase().includes(part),
  )
  async function remove(field: Field) {
    setRemoving(true)
    setRefusal(undefined)
    const result = await save((now) => dropField(now, field.id))
    setRemoving(false)
    if (typeof result === 'string') setRefusal(result)
    else setRemoval({ field, open: false })
  }
  function rowOf(field: Field) {
    const { id, name, kind } = field
    const users = usersOf(definition, id).map((type) => type.name)
    const change = changes.get(id)
    return {
      id,
      name,
      icon: kindOf(kind).icon,
      meta:
        change === undefined
          ? t(kindOf(kind).name)
          : t(change === 'added' ? 'fieldAdded' : 'fieldUpdated', {
              kind: t(kindOf(kind).name),
            }),
      detail:
        users.length === 0
          ? t('fieldUnused')
          : t('fieldUsedBy', { types: list.format(users) }),
      actionLabel: t('fieldChange'),
      actionAriaLabel: t('fieldEdit', { name }),
      onAction: () => {
        setDialog({ open: true, field })
      },
      menu: {
        label: t('fieldMore', { name }),
        items: (
          <MenuItem
            tone="destructive"
            onSelect={() => {
              setRefusal(undefined)
              setRemoval({ field, open: true })
            }}
          >
            {t('panelRemoveItem')}
          </MenuItem>
        ),
      },
    }
  }
  return (
    <>
      <ViewFilters>
        <SearchField
          label={t('fieldSearch')}
          placeholder={t('fieldSearch')}
          clearLabel={t('viewClearSearch')}
          value={query}
          onValueChange={setQuery}
        />
        <Button
          icon="Plus"
          variant="secondary"
          onClick={({ currentTarget }) => {
            setDialog({ open: true, returnFocus: { current: currentTarget } })
          }}
        >
          {t('fieldNew')}
        </Button>
      </ViewFilters>
      <ActionList
        label={t('fields')}
        title={t('fields')}
        rows={found.map(rowOf)}
        empty={
          <EmptyState
            level={3}
            icon="List"
            title={t(
              definition.fields.length === 0 ? 'fieldsNone' : 'gridNoMatches',
            )}
          />
        }
      />
      {dialog && (
        <FieldDialog
          definition={definition}
          field={dialog.field}
          published={published.definition.fields.some(
            ({ id }) => id === dialog.field?.id,
          )}
          newId={newId}
          save={save}
          open={dialog.open}
          returnFocus={dialog.returnFocus}
          onClose={() => {
            setDialog({ ...dialog, open: false })
          }}
          // The next opening starts anew.
          onClosed={() => {
            setDialog(undefined)
          }}
        />
      )}
      {removal && (
        <ConfirmDialog
          tone="destructive"
          open={removal.open}
          onOpenChange={() => {
            setRemoval({ ...removal, open: false })
          }}
          title={t('fieldRemove', { name: removal.field.name })}
          description={t('fieldRemoveDetail')}
          confirmLabel={t('panelRemoveItem')}
          cancelLabel={t('stepCancel')}
          pending={removing ? t('memberSaving') : undefined}
          error={
            refusal &&
            (refusal === 'refused'
              ? t('fieldStillUsed')
              : refusalText(t, refusal))
          }
          onConfirm={() => {
            void remove(removal.field)
          }}
          onClosed={() => {
            setRemoval(undefined)
          }}
        />
      )}
    </>
  )
}

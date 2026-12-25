import { useMessages } from '@aster/i18n/project-settings'
import {
  entryIconName,
  FormDialog,
  Input,
  SearchSelect,
  Switch,
  type EntryIconKey,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type { Entry, ItemType, Refusal } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { longestName, nameProblem } from '../limits'
import { refusalText } from '../refusal-text'
import { putEntry } from './edit'
import { allIcons, iconText } from './icons'
import type { SaveNavigation } from './use-navigation'

// Makes a new entry, or changes the one that it gets.
export function EntryDialog({
  entry,
  type,
  types,
  newId,
  save,
  open,
  returnFocus,
  onClose,
  onSaved,
  onClosed,
}: {
  readonly entry: Entry | undefined
  // The one that a new entry leads to at first.
  readonly type: ItemType | undefined
  readonly types: readonly ItemType[]
  readonly newId: () => string
  readonly save: SaveNavigation
  readonly onClose: () => void
  readonly onSaved: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const labels = useSelectLabels()
  // Until somebody types a name, the entry is called like its type.
  const [ownName, setOwnName] = useState(entry?.name)
  const [typeId, setTypeId] = useState(entry?.typeId ?? type?.id)
  const [icon, setIcon] = useState<EntryIconKey>(entry?.icon ?? 'layers')
  const [shown, setShown] = useState(entry?.hidden !== true)
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  const name = ownName ?? types.find(({ id }) => id === typeId)?.name ?? ''
  const problem = nameProblem(name)
  const typeChoices = types
    .filter((one) => one.disabled !== true || one.id === entry?.typeId)
    .map((one) => choiceOf(one.id, one.name))
  const iconChoice = (one: EntryIconKey) =>
    choiceOf(one, t(iconText(one)), entryIconName(one))
  async function send() {
    if (typeId === undefined) return
    setPending(true)
    setRefusal(undefined)
    const next: Entry = {
      ...(entry ?? { id: newId() }),
      name: name.trim(),
      typeId,
      icon,
      hidden: !shown,
    }
    const result = await save((entries) => putEntry(entries, next))
    setPending(false)
    if (result) setRefusal(result)
    else onSaved()
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={entry ? t('fieldEdit', { name: entry.name }) : t('entryNew')}
      description={t('entryAtOnce')}
      submitLabel={t('composerSave')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      error={refusal && refusalText(t, refusal)}
      onSubmit={() => {
        setTried(true)
        if (problem && typeId !== undefined) setFocus({})
        if (!problem) void send()
      }}
    >
      <SearchSelect
        label={t('partType')}
        placeholder={t('entryTypeMissing')}
        items={typeChoices}
        value={typeChoices.find(({ id }) => id === typeId) ?? null}
        disabled={pending}
        error={
          tried && typeId === undefined ? t('entryTypeMissing') : undefined
        }
        labels={labels}
        onValueChange={(choice) => {
          setTypeId(choice?.id)
          setRefusal(undefined)
        }}
      />
      <Input
        label={t('fieldName')}
        value={name}
        onChange={(next) => {
          setOwnName(next)
          setRefusal(undefined)
        }}
        error={
          tried && typeId !== undefined && problem
            ? problem === 'missing'
              ? t('fieldNameMissing')
              : t('textMost', { most: longestName })
            : undefined
        }
        focusRequest={focus}
      />
      <SearchSelect
        label={t('entryIcon')}
        placeholder={t('entryIcon')}
        items={allIcons.map(iconChoice)}
        value={iconChoice(icon)}
        disabled={pending}
        labels={labels}
        onValueChange={(choice) => {
          const next = allIcons.find((one) => one === choice?.id)
          if (next) setIcon(next)
        }}
      />
      <Switch
        label={t('entryShown')}
        description={t('entryShownDetail')}
        checked={shown}
        disabled={pending}
        onCheckedChange={setShown}
      />
    </FormDialog>
  )
}

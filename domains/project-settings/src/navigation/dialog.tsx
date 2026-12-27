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
import type { Entry, ItemType, Refusal, ProjectSettingsApi } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { editOf } from '../edit-of'
import { groupSelection } from '../groups'
import { longestName, nameProblem } from '../limits'
import { refusalText } from '../refusal-text'
import { GroupStatus, useGroupDirectory, WhoChoice } from '../who-choice'
import { entryOf, putEntry, type Entries } from './edit'
import { allIcons, iconText } from './icons'
import type { SaveNavigation } from './use-navigation'

// Makes a new entry, or changes the one that it gets.
export function EntryDialog({
  entry,
  gone,
  type,
  types,
  api,
  projectId,
  save,
  open,
  returnFocus,
  onClose,
  onSaved,
  onClosed,
}: {
  readonly entry: Entry | undefined
  // Somebody else removed it while the dialog was open.
  readonly gone: boolean
  // The one that a new entry leads to at first.
  readonly type: ItemType | undefined
  readonly types: readonly ItemType[]
  readonly api: ProjectSettingsApi
  readonly projectId: string
  readonly save: SaveNavigation
  readonly onClose: () => void
  readonly onSaved: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const directory = useGroupDirectory(api, projectId)
  const [groups, setGroups] = useState(() =>
    groupSelection(entry?.visibleGroupIds),
  )
  const labels = useSelectLabels()
  // Until somebody types a name, the entry is called like its type.
  const [ownName, setOwnName] = useState(entry?.name)
  const [typeId, setTypeId] = useState(entry?.typeId ?? type?.id)
  const [icon, setIcon] = useState<EntryIconKey>(entry?.icon ?? 'layers')
  const [shown, setShown] = useState(entry?.hidden !== true)
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<Refusal | 'missing'>()
  const name = ownName ?? types.find(({ id }) => id === typeId)?.name ?? ''
  const problem = nameProblem(name)
  const typeChoices = types
    .filter((one) => one.disabled !== true || one.id === entry?.typeId)
    .map((one) => choiceOf(one.id, one.name))
  const chosenType = typeChoices.find(({ id }) => id === typeId) ?? null
  const iconChoice = (one: EntryIconKey) =>
    choiceOf(one, t(iconText(one)), entryIconName(one))
  async function send(to: string) {
    setPending(true)
    setRefusal(undefined)
    const values = { name, typeId: to, icon, hidden: !shown, groups }
    const result = await save(
      editOf(
        entry,
        (now: Entries) => now,
        (now, before) => putEntry(now, entryOf(values, before, api.newId)),
      ),
    )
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
      blocked={directory.state !== 'ready'}
      error={
        refusal
          ? refusalText(t, refusal)
          : tried && gone
            ? t('partGone')
            : undefined
      }
      onSubmit={() => {
        setTried(true)
        setRefusal(undefined)
        if (gone || !chosenType) return
        if (problem) setFocus({})
        else void send(chosenType.id)
      }}
    >
      <SearchSelect
        label={t('partType')}
        placeholder={t('entryTypeMissing')}
        items={typeChoices}
        value={chosenType}
        disabled={pending}
        error={tried && chosenType === null ? t('entryTypeMissing') : undefined}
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
      <GroupStatus directory={directory} />
      <WhoChoice
        directory={directory}
        label={t('entryVisibleGroups')}
        placeholder={t('accessUnrestricted')}
        groups={groups}
        disabled={pending}
        onChange={(next) => {
          setGroups(next)
          setRefusal(undefined)
        }}
      />
    </FormDialog>
  )
}

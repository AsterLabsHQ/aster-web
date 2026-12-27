import { useMessages } from '@aster/i18n/panoramas'
import { useAnswer, useKept } from '@aster/platform'
import {
  ActionList,
  Button,
  Description,
  FormDialog,
  FormGroup,
  RadioGroup,
  SearchSelect,
  Select,
  type ActionRow,
} from '@aster/ui'
import { useState } from 'react'
import type {
  Access,
  PanoramaApi,
  PanoramaView,
  Refusal,
  Roster,
} from '../data/api'
import { useGrants } from '../data/grants'
import type { Dialog } from '../context'
import { Loading } from '../loading'
import { accessReading, identity, rosterReading } from '../data/readings'
import { useChoices, useRefusal } from '../texts'
import {
  available,
  change,
  grants,
  initialRole,
  input,
  modeName,
  modes,
  openAccess,
  recipientName,
  roleName,
  roles,
  sections,
  summary,
  type Draft,
  type Recipient,
} from './policy'

type Props = {
  readonly api: PanoramaApi
  readonly view: PanoramaView
  readonly dialog: Dialog
}
function GrantList({
  section,
  draft,
  roster,
  onChange,
  full,
}: {
  readonly section: Recipient
  readonly draft: Draft
  readonly roster: Roster
  readonly full: boolean
  readonly onChange: (draft: Draft) => void
}) {
  const t = useMessages()
  const labels = useChoices()
  const current = grants(draft, section)
  const choices = available(t, roster, section, current)
  const title = t(section === 'members' ? 'members' : 'panoGroups')
  function row({ id, role }: (typeof current)[number]): ActionRow {
    const name = recipientName(t, roster, section, id)
    return {
      id,
      name,
      tag: (
        <Select
          label={t('memberRoleOf', { name })}
          labelHidden
          options={roles.map((value) => ({ value, label: roleName(t, value) }))}
          value={role}
          onValueChange={(value) => {
            const next = roles.find((one) => one === value)
            if (next) onChange(change(draft, section, id, next))
          }}
        />
      ),
      actionLabel: t('panelRemoveItem'),
      actionAriaLabel: t('panoRevoke', { name }),
      onAction: () => {
        onChange(change(draft, section, id, undefined))
      },
    }
  }
  return (
    <FormGroup label={title}>
      <SearchSelect
        label={t(section === 'members' ? 'panoPickMember' : 'panoPickGroup')}
        placeholder={t(
          section === 'members' ? 'panoPickMember' : 'panoPickGroup',
        )}
        labels={labels}
        items={choices}
        value={null}
        disabled={full}
        onValueChange={(choice) => {
          if (choice) onChange(change(draft, section, choice.id, initialRole))
        }}
      />
      {current.length > 0 && (
        <ActionList label={title} rows={current.map(row)} />
      )}
    </FormGroup>
  )
}

function Settings({
  api,
  view,
  dialog,
  current,
  roster,
}: Props & { current: Access; roster: Roster }) {
  const t = useMessages()
  const explain = useRefusal()
  const [draft, setDraft] = useState(() => openAccess(current))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<Refusal>()
  const { grant, retry } = useGrants(api, view)
  const stale = draft.revision !== current.revision || error === 'stale'
  function save() {
    const body = input(draft, current)
    if (!body || pending || stale) return
    setPending(true)
    grant(body, (refusal) => {
      setPending(false)
      setError(refusal)
      if (!refusal) dialog.onClose()
    })
  }
  const full = draft.members.length + draft.groups.length >= 200
  return (
    <FormDialog
      open={dialog.open}
      returnFocus={dialog.returnFocus}
      onOpenChange={dialog.onClose}
      onClosed={dialog.onClosed}
      title={t('panoAccess')}
      description={t('panoAccessHint', { name: view.name })}
      submitLabel={t('composerSave')}
      cancelLabel={t('stepCancel')}
      blocked={stale}
      onSubmit={save}
      pending={pending ? t('memberSaving') : undefined}
      error={stale ? t('panoStale') : error && explain(error)}
    >
      {stale && draft.revision === current.revision && (
        <Button
          onClick={() => {
            void retry()
          }}
        >
          {t('drawerRetry')}
        </Button>
      )}
      {stale && draft.revision !== current.revision && (
        <FormGroup label={t('panoCurrentAccess')}>
          <Description>{summary(t, roster, current)}</Description>
          <Description>{t('panoReopen')}</Description>
        </FormGroup>
      )}
      <RadioGroup<Access['mode']>
        label={t('panoWho')}
        options={modes.map((value) => ({
          value,
          label: modeName(t, value),
          description: t(
            value === 'space' ? 'panoEveryoneHint' : 'panoRestrictedHint',
          ),
        }))}
        value={draft.mode}
        onValueChange={(mode) => {
          setDraft({ ...draft, mode })
        }}
      />
      <Description>{t('panoGrantHint')}</Description>
      {full && <Description>{t('panoFull')}</Description>}
      {sections.map((section) => (
        <GrantList
          key={section}
          section={section}
          draft={draft}
          roster={roster}
          onChange={setDraft}
          full={full}
        />
      ))}
    </FormDialog>
  )
}

export function AccessDialog({ api, view, dialog }: Props) {
  const t = useMessages()
  const explain = useRefusal()
  const reading = accessReading(api, view.id)
  const access = useAnswer({ ...reading, select: identity })
  const kept = useKept(reading)
  const roster = useAnswer({
    ...rosterReading(api, view.spaceId),
    select: identity,
  })
  if (access.state !== 'ready') return <Loading answer={access} />
  if (roster.state !== 'ready') return <Loading answer={roster} />
  if (typeof access.value === 'string')
    return (
      <FormDialog
        open={dialog.open}
        returnFocus={dialog.returnFocus}
        onOpenChange={dialog.onClose}
        onClosed={dialog.onClosed}
        title={t('panoAccess')}
        description={explain(access.value)}
        onSubmit={dialog.onClose}
        submitLabel={t('close')}
      >
        <Button
          onClick={() => {
            void kept.refresh()
          }}
        >
          {t('drawerRetry')}
        </Button>
      </FormDialog>
    )
  return (
    <Settings
      api={api}
      view={view}
      dialog={dialog}
      current={access.value}
      roster={roster.value}
    />
  )
}

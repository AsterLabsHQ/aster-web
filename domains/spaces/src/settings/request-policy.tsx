import { useMessages } from '@aster/i18n/space-settings'
import { useAnswer, useKept, useRefresh } from '@aster/platform'
import {
  Block,
  Button,
  EmptyState,
  ErrorMessage,
  FormSkeleton,
  SearchSelect,
} from '@aster/ui'
import { useState } from 'react'
import {
  editApprovers,
  policyReading,
  type Policy,
  type SettingsApi,
  type SettingsRefusal,
} from '../data/settings'
import { personChoice } from '../places'
import { refusalText } from './options'

type Props = { readonly api: SettingsApi; readonly spaceId: string }

function usePolicy({ api, spaceId }: Props) {
  const reading = policyReading(api, spaceId)
  const answer = useAnswer({ ...reading, select: (value) => value })
  const kept = useKept(reading)
  const refresh = useRefresh()
  const [draft, setDraft] = useState<Policy>()
  const [saving, setSaving] = useState(false)
  const [refusal, setRefusal] = useState<SettingsRefusal>()
  function choose(ids: readonly string[]) {
    if (answer.state !== 'ready') return
    setRefusal(undefined)
    setDraft(editApprovers(answer.value, draft, ids))
  }
  async function save() {
    if (!draft || saving) return
    setSaving(true)
    setRefusal(undefined)
    const result = await api.savePolicy(spaceId, draft)
    if (typeof result === 'string') {
      setRefusal(result)
      if (result === 'stale' && (await kept.read())) setDraft(undefined)
      if (result === 'invalid') await kept.refresh()
    } else {
      kept.change((value) => ({ ...value, ...result }))
      setDraft(undefined)
      await refresh()
    }
    setSaving(false)
  }
  return { answer, draft, saving, refusal, choose, save }
}

export function RequestPolicy(props: Props) {
  const t = useMessages()
  const { answer, draft, saving, refusal, choose, save } = usePolicy(props)
  if (answer.state === 'loading')
    return <FormSkeleton label={t('placesLoading')} />
  if (answer.state === 'failed')
    return (
      <EmptyState
        level={2}
        icon="CircleAlert"
        title={t('policyFailed')}
        action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
      />
    )
  const { members } = answer.value
  const ids = (draft ?? answer.value).approverMemberIds
  const tooMany = ids.length > 50
  const active = members.filter((member) => !member.disabled).map(personChoice)
  const selected = ids.map(
    (id) =>
      active.find((item) => item.id === id) ??
      personChoice({ id, name: t('policyInactive') }),
  )
  return (
    <Block title={t('requestSettings')} description={t('policyHint')}>
      <div className="flex flex-col gap-4">
        <SearchSelect
          multiple
          allowClear
          label={t('policyApprovers')}
          placeholder={t('membersChoose')}
          disabled={saving}
          items={[
            ...active,
            ...selected.filter((item) => !active.includes(item)),
          ]}
          value={selected}
          onValueChange={(next) => {
            choose(next.map(({ id }) => id))
          }}
          error={
            tooMany || refusal === 'invalid' ? t('policyInvalid') : undefined
          }
          labels={{
            search: t('gridFilterPeople'),
            empty: t('gridNoMatches'),
            searching: t('gridSearching'),
            failed: t('gridSearchFailed'),
            clear: t('gridClearSelection'),
            overflowText: (count) => t('gridMore', { count }),
            overflowLabel: (count) => t('avatarOverflow', { count }),
          }}
        />
        {refusal && refusal !== 'invalid' && (
          <ErrorMessage>{refusalText(t, refusal)}</ErrorMessage>
        )}
        <div className="flex">
          <Button
            variant="secondary"
            disabled={!draft || saving || tooMany}
            keepsFocus
            onClick={() => {
              void save()
            }}
          >
            {saving ? t('memberSaving') : t('policySave')}
          </Button>
        </div>
      </div>
    </Block>
  )
}

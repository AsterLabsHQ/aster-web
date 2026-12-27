import { currentDay, useMomentTexts } from '@aster/i18n'
import { useMessages } from '@aster/i18n/space-settings'
import {
  Button,
  Checkbox,
  CredentialField,
  EmptyState,
  FormDialog,
  FormSkeleton,
  FormValue,
  Input,
  RadioGroup,
  Stack,
} from '@aster/ui'
import { useState } from 'react'
import { channelKinds, type Channel } from './api'
import { useChannel, useChannelWrite, type Issue } from './data'
import {
  channelDraft,
  channelProblem,
  channelRequest,
  mergeChannel,
  type Draft,
} from './form'
import { SecretDialog, type DialogProps } from './question'
import { channelKind, channelSummary, issueText } from './texts'

function Fields({
  draft,
  issue,
  pending,
  change,
}: {
  draft: Draft
  issue: Issue | undefined
  pending: boolean
  change: (values: Partial<Draft>) => void
}) {
  const t = useMessages()
  const moment = useMomentTexts(currentDay())
  const [focus] = useState({})
  const { source, kind, name, enabled, endpoint, secret, clearSigning } = draft
  return (
    <>
      {source && (
        <FormValue label={t('channelSaved')} emptyText={t('historyEmpty')}>
          <Stack className="gap-1">
            <div>{channelSummary(t, source)}</div>
            <div>
              {t('channelTimes', {
                created: moment(new Date(source.createdAt)).full,
                updated: moment(new Date(source.updatedAt)).full,
              })}
            </div>
          </Stack>
        </FormValue>
      )}
      <Input
        label={t('placeName')}
        value={name}
        error={issue?.reason === 'name' ? issueText(t, issue) : undefined}
        focusRequest={issue?.reason === 'name' ? issue : focus}
        onChange={(value) => {
          change({ name: value })
        }}
      />
      {!source && (
        <RadioGroup
          label={t('channelKind')}
          value={kind}
          options={channelKinds.map((value) => ({
            value,
            label: channelKind(t, value),
            ...(value === 'webhook' &&
              secret !== '' && { unavailable: t('channelEmptySecret') }),
          }))}
          disabled={pending}
          onValueChange={(value: Draft['kind']) => {
            change({ kind: value })
          }}
        />
      )}
      <CredentialField
        kind="newPassword"
        label={t(source ? 'channelNewEndpoint' : 'channelEndpoint')}
        hint={t(source ? 'channelKeepEndpoint' : 'channelEndpointHint')}
        reveal={{
          show: t('channelShowEndpoint'),
          hide: t('channelHideEndpoint'),
        }}
        value={endpoint}
        error={issue?.reason === 'endpoint' ? issueText(t, issue) : undefined}
        focusRequest={issue?.reason === 'endpoint' ? issue : undefined}
        onChange={(value) => {
          change({ endpoint: value })
        }}
      />
      {kind === 'feishu_bot' && (
        <>
          {!clearSigning && (
            <CredentialField
              kind="newPassword"
              label={t('channelFeishuSecret')}
              hint={
                source?.signingConfigured === true
                  ? t('channelKeepSecret')
                  : undefined
              }
              reveal={{
                show: t('channelShowSecret'),
                hide: t('channelHideSecret'),
              }}
              value={secret}
              error={
                issue?.reason === 'secret' ? issueText(t, issue) : undefined
              }
              focusRequest={issue?.reason === 'secret' ? issue : undefined}
              onChange={(value) => {
                change({ secret: value })
              }}
            />
          )}
          {source?.signingConfigured === true && (
            <Checkbox
              label={t('channelClearSigning')}
              checked={clearSigning}
              disabled={pending || secret !== ''}
              onCheckedChange={(value) => {
                change({ clearSigning: value })
              }}
            />
          )}
        </>
      )}
      <Checkbox
        label={t('channelEnabled')}
        checked={enabled}
        disabled={pending}
        onCheckedChange={(value) => {
          change({ enabled: value })
        }}
      />
    </>
  )
}

export function ChannelEditor({
  api,
  id,
  open,
  onClose,
  onClosed,
  returnFocus,
}: DialogProps & { readonly id: string | undefined }) {
  const t = useMessages()
  const answer = useChannel(api, id)
  const [edited, setEdited] = useState<Draft>()
  const loaded = answer.state === 'ready' ? answer.value : undefined
  const draft =
    edited ??
    (id === undefined || loaded ? channelDraft(loaded ?? undefined) : undefined)
  function onConflict(latest: Channel) {
    if (draft) setEdited(mergeChannel(draft, latest))
  }
  const write = useChannelWrite(api, id, onConflict, onClose)
  const { issue, pending, needsReload, gone } = write

  function change(changes: Partial<Draft>) {
    if (!draft || pending) return
    setEdited({ ...draft, ...changes })
    if (!needsReload && !gone) write.setIssue(undefined)
  }

  function save() {
    if (!draft || needsReload || gone) return
    const reason = channelProblem(draft)
    if (reason) write.setIssue({ reason })
    else void write.submit(channelRequest(draft))
  }

  if (write.issued !== undefined)
    return (
      <SecretDialog
        api={api}
        value={write.issued}
        open={open}
        onClose={onClose}
        onClosed={onClosed}
        returnFocus={returnFocus}
      />
    )

  const field =
    issue?.reason === 'name' ||
    issue?.reason === 'secret' ||
    issue?.reason === 'endpoint'
  return (
    <FormDialog
      open={open}
      title={t(id === undefined ? 'channelNew' : 'channelEdit')}
      description={t(id === undefined ? 'channelsHint' : 'channelEditHint')}
      cancelLabel={t('stepCancel')}
      submitLabel={t(id === undefined ? 'createSubmit' : 'composerSave')}
      onSubmit={save}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      blocked={!draft || needsReload || gone}
      error={field ? undefined : issueText(t, issue)}
      pending={pending ? t('memberSaving') : undefined}
    >
      {draft ? (
        <Fields draft={draft} issue={issue} pending={pending} change={change} />
      ) : answer.state === 'failed' ? (
        <EmptyState
          icon="CircleAlert"
          alert
          title={t('channelLoadFailed')}
          action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
        />
      ) : loaded === null ? (
        <EmptyState icon="CircleAlert" alert title={t('channelGone')} />
      ) : (
        <FormSkeleton label={t('placesLoading')} />
      )}
      {needsReload && (
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() => {
            void write.reload()
          }}
        >
          {t('drawerRetry')}
        </Button>
      )}
    </FormDialog>
  )
}

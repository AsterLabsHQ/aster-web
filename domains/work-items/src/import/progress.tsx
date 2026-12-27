import { useMessages } from '@aster/i18n/record-files'
import {
  Box,
  Button,
  ConfirmDialog,
  Description,
  ErrorMessage,
} from '@aster/ui'
import { useState } from 'react'
import type { ImportApi, ImportSession } from './api'
import { Download } from './check'
import { processed, running } from './model'
import { reason, resultTitle } from './text'
import type { State } from './use-import'
import { useProgress } from './use-progress'

export function Progress({
  state,
  session,
  api,
}: {
  state: State
  session: ImportSession
  api: ImportApi
}) {
  const t = useMessages()
  const { current, error, cancel } = useProgress(api, session)
  const [confirm, setConfirm] = useState(false)
  if (error !== undefined && error !== 'connection')
    return <ErrorMessage>{t(reason(error))}</ErrorMessage>
  if (!current || running(current))
    return (
      <>
        {error !== undefined && <ErrorMessage>{t(reason(error))}</ErrorMessage>}
        <output>
          {t('importProgress', {
            done: current ? processed(current) : 0,
            count: session.totalRows,
          })}
        </output>
        <Description>{t('importCloseHint')}</Description>
        <Description>{t('importCancelHint')}</Description>
        <Button
          disabled={state.pending}
          onClick={() => {
            setConfirm(true)
          }}
        >
          {t('importCancel')}
        </Button>
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          tone="destructive"
          title={t('importStop')}
          description={t('importCancelHint')}
          confirmLabel={t('importCancel')}
          cancelLabel={t('importContinue')}
          onConfirm={() => {
            setConfirm(false)
            state.act(cancel)
          }}
        />
      </>
    )
  return (
    <>
      <output>{t(resultTitle(current))}</output>
      {current.errorCode !== undefined && (
        <ErrorMessage>{t(reason(current.errorCode))}</ErrorMessage>
      )}
      {current.mode === 'create' ? (
        <Box>{t('importCreated', { count: current.createdRows })}</Box>
      ) : (
        <>
          <Box>{t('importUpdated', { count: current.updatedRows })}</Box>
          <Box>{t('importUnchanged', { count: current.unchangedRows })}</Box>
        </>
      )}
      <Box>{t('importSkipped', { count: current.skippedRows })}</Box>
      <Box>{t('importFailures', { count: current.failedRows })}</Box>
      {current.skippedRows + current.failedRows > 0 && (
        <Download state={state} />
      )}
    </>
  )
}

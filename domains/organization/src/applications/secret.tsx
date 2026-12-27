import { useMessages } from '@aster/i18n/applications'
import { useOnScreen } from '@aster/platform'
import { Button, CopyField, ErrorMessage, FormDialog } from '@aster/ui'
import { useState } from 'react'
import type { ApplicationsApi, Credential } from './data/api'
import type { Dialog } from './feedback'

// The one-time answer lives only in the dialog that requested it.
export function Secret({
  credential,
  copy,
  dialog,
}: {
  readonly credential: Credential
  readonly copy: ApplicationsApi['copy']
  readonly dialog: Dialog<unknown>
}) {
  const t = useMessages()
  const here = useOnScreen()
  const [copied, setCopied] = useState<'secret' | 'identifier' | 'failed'>()
  const [focus] = useState({})
  async function send(field: 'secret' | 'identifier') {
    const ok = await copy(
      field === 'secret' ? credential.clientSecret : credential.clientId,
    )
    if (here()) setCopied(ok ? field : 'failed')
  }
  return (
    <FormDialog
      open={dialog.open}
      onOpenChange={dialog.onClose}
      onClosed={dialog.onClosed}
      returnFocus={dialog.returnFocus}
      title={t('appSaveSecret', { name: credential.installation.name })}
      description={t('appSecretOnce')}
      submitLabel={t('close')}
      onSubmit={dialog.onClose}
    >
      {dialog.open && (
        <>
          <CopyField
            label={t('appSecret')}
            value={credential.clientSecret}
            focusRequest={focus}
            copyLabel={t('appCopy')}
            copiedLabel={t('appCopied')}
            copied={copied === 'secret'}
            onCopy={() => {
              void send('secret')
            }}
          />
          <div className="flex">
            <Button
              onClick={() => {
                void send('identifier')
              }}
            >
              {t(
                copied === 'identifier'
                  ? 'appIdentifierCopied'
                  : 'appCopyIdentifier',
              )}
            </Button>
          </div>
          {copied === 'failed' && (
            <ErrorMessage>{t('appCopyFailed')}</ErrorMessage>
          )}
        </>
      )}
    </FormDialog>
  )
}

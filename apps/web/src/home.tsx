import { useState } from 'react'
import { useMessages } from '@aster/i18n'
import { usePageTitle } from './title'
import {
  Brand,
  Button,
  Description,
  Dialog,
  ErrorMessage,
  Heading,
  Inline,
  Page,
  Scope,
  Stack,
} from '@aster/ui'

export function Home({ onSignOut }: { onSignOut: () => Promise<boolean> }) {
  const t = useMessages()
  const [dark, setDark] = useState(false)
  const [compact, setCompact] = useState(false)
  const [leaving, setLeaving] = useState<'busy' | 'failed'>()
  const title = usePageTitle('brand')
  // The button stays enabled, because a disabled one would lose the focus.
  async function signOut() {
    if (leaving === 'busy') return
    setLeaving('busy')
    if (!(await onSignOut())) setLeaving('failed')
  }
  function toggleTheme() {
    setDark(!dark)
  }
  function toggleDensity() {
    setCompact(!compact)
  }
  return (
    <Scope
      theme={dark ? 'dark' : 'light'}
      density={compact ? 'compact' : 'comfortable'}
    >
      <Page>
        <Stack className="gap-6">
          <Inline className="items-center gap-4">
            <Brand />
            <Heading>{title}</Heading>
          </Inline>
          <Description>{t('intro')}</Description>
          <Inline className="gap-2">
            <Button testId="theme" variant="secondary" onClick={toggleTheme}>
              {t(dark ? 'light' : 'dark')}
            </Button>
            <Button
              testId="density"
              variant="secondary"
              onClick={toggleDensity}
            >
              {t(compact ? 'comfortable' : 'compact')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                void signOut()
              }}
            >
              {t('signOut')}
            </Button>
          </Inline>
          {leaving === 'failed' && (
            <ErrorMessage>{t('signOutFailed')}</ErrorMessage>
          )}
          <Dialog
            trigger={t('about')}
            title={t('about')}
            description={t('description')}
            close={t('close')}
          />
        </Stack>
      </Page>
    </Scope>
  )
}

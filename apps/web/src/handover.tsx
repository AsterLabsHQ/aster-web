import { useMessages } from '@aster/i18n/web'
import { FormSkeleton, useOpening } from '@aster/ui'
import { Suspense } from 'react'
import { later } from './later'

const Later = later(async () => (await import('./handover-dialog')).Handover)

type Target = {
  readonly member: { readonly id: string; readonly name: string }
  readonly projectId?: string
}

export function useHandoverDialog() {
  const t = useMessages()
  const { start, now } = useOpening<Target>()
  const waiting = <FormSkeleton label={t('placesLoading')} />
  return {
    show: (target: Target) => {
      start(target, undefined)
    },
    dialog: now && (
      <Suspense fallback={waiting}>
        <Later waiting={waiting}>
          {(Loaded) => (
            <Loaded
              key={now.number}
              member={now.value.member}
              projectId={now.value.projectId}
              open={now.open}
              returnFocus={now.returnFocus}
              onClose={now.onClose}
              onClosed={now.onClosed}
            />
          )}
        </Later>
      </Suspense>
    ),
  }
}

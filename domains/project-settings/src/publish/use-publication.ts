import { useState } from 'react'
import type { Preview, Refusal } from '../api'
import type { SettingsActions } from '../use-settings'

export type Publication = {
  readonly preview: Preview | undefined
  readonly step: 'idle' | 'looking' | 'publishing'
  readonly refusal: Refusal | undefined
  // Asks the server what publishing would do now.
  readonly look: () => Promise<void>
  readonly forget: () => void
  // Unfinished items follow their workflow.
  readonly upgrade: boolean
  readonly onUpgrade: (upgrade: boolean) => void
  // Publishes exactly what the preview shows. `true`: it is done.
  readonly publish: (hash: string) => Promise<boolean>
}

// A preview belongs to the opening and the choice that asked for it.
export function createPreviews() {
  let latest = 0
  function forget() {
    latest += 1
  }
  return {
    forget,
    show: async (
      answer: Promise<Preview | Refusal>,
      accept: (result: Preview | Refusal) => void,
    ) => {
      forget()
      const request = latest
      const result = await answer
      if (request === latest) accept(result)
    },
  }
}

export function usePublication(
  actions: Pick<SettingsActions, 'preview' | 'publish'>,
): Publication {
  const [previews] = useState(createPreviews)
  const [preview, setPreview] = useState<Preview>()
  const [step, setStep] = useState<Publication['step']>('idle')
  const [refusal, setRefusal] = useState<Refusal>()
  const [upgrade, setUpgrade] = useState(false)
  // `before`: why there is another look. It stays on the screen.
  function lookAfter(before: Refusal | undefined, upgraded = upgrade) {
    setStep('looking')
    setRefusal(before)
    return previews.show(actions.preview(upgraded), (result) => {
      setStep('idle')
      if (typeof result === 'string') {
        setPreview(undefined)
        setRefusal(result)
      } else setPreview(result)
    })
  }
  return {
    preview,
    step,
    refusal,
    upgrade,
    forget: previews.forget,
    look: () => {
      setPreview(undefined)
      // Nobody decides about the items of others by what they chose last time.
      setUpgrade(false)
      return lookAfter(undefined, false)
    },
    onUpgrade: (next) => {
      // The answer on its way is about the other decision.
      if (step !== 'idle') return
      setUpgrade(next)
      void lookAfter(undefined, next)
    },
    publish: async (hash) => {
      previews.forget()
      setStep('publishing')
      setRefusal(undefined)
      const refused = await actions.publish({ hash, upgrade })
      setStep('idle')
      if (refused === undefined) return true
      // It shows what is true now, and a person decides again.
      if (refused === 'repreview' || refused === 'stale')
        await lookAfter(refused)
      else setRefusal(refused)
      return false
    },
  }
}

import {
  Button,
  ComposerLayout,
  ComposerNote,
  ComposerStart,
  Inline,
} from '@aster/ui'
import { useEffect, useState, type ComponentType } from 'react'
import type { ComposerEditorProps } from './composer-editor'
import type { CommentComposerProps } from './types'

type State =
  | { readonly kind: 'loading' | 'failed' }
  | {
      readonly kind: 'ready'
      readonly Editor: ComponentType<ComposerEditorProps>
    }

// The compiler skips a component that imports by itself.
function load() {
  return import('./composer-editor')
}

export function CommentComposer(props: CommentComposerProps) {
  const { labels, avatar, onCancel } = props
  const [state, setState] = useState<State>({ kind: 'loading' })
  // A correction starts with the caret in the text.
  const [wanted, setWanted] = useState(onCancel !== undefined)
  const { kind } = state
  useEffect(() => {
    if (kind !== 'loading') return
    let gone = false
    load().then(
      ({ ComposerEditor }) => {
        if (!gone) setState({ kind: 'ready', Editor: ComposerEditor })
      },
      () => {
        if (!gone) setState({ kind: 'failed' })
      },
    )
    return () => {
      gone = true
    }
  }, [kind])
  if (state.kind === 'ready') {
    const { Editor } = state
    return <Editor composer={props} focused={wanted} />
  }
  function start() {
    setWanted(true)
  }
  return (
    <ComposerLayout
      avatar={onCancel ? undefined : avatar}
      note={
        kind === 'failed' && (
          <Inline>
            <ComposerNote tone="problem">{labels.failed}</ComposerNote>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setState({ kind: 'loading' })
              }}
            >
              {labels.retry}
            </Button>
          </Inline>
        )
      }
    >
      <ComposerStart
        placeholder={labels.placeholder}
        busy={wanted && kind === 'loading' ? labels.loading : undefined}
        onStart={start}
      />
    </ComposerLayout>
  )
}

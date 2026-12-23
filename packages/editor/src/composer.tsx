import { MarkdownText } from '@aster/markdown'
import {
  Button,
  ComposerLayout,
  ComposerNote,
  ComposerStart,
  IconButton,
  Inline,
} from '@aster/ui'
import { useEffect, useState, type ComponentType } from 'react'
import type { ComposerEditorProps } from './composer-editor'
import { CorrectionActions } from './correction-actions'
import { shownPerson } from './shown-person'
import type { ComposerSettings } from './types'

type Editor = ComponentType<ComposerEditorProps>
type State =
  | { readonly kind: 'loading' | 'failed' }
  | { readonly kind: 'ready'; readonly Editor: Editor }

// The next composer starts with the editor at once.
const loaded: { Editor?: Editor } = {}

// The compiler skips a component that imports by itself.
async function load() {
  const { ComposerEditor } = await import('./composer-editor')
  loaded.Editor = ComposerEditor
  return ComposerEditor
}

function begin(): State {
  const { Editor } = loaded
  return Editor ? { kind: 'ready', Editor } : { kind: 'loading' }
}

// A frame that looks like the editor until the editor is there.
export function Composer({
  composer,
}: {
  readonly composer: ComposerSettings
}) {
  const { text, labels, avatar, candidates, onCancel, rules } = composer
  const [state, setState] = useState(begin)
  // A correction starts with the caret in the text.
  const [wanted, setWanted] = useState(onCancel && {})
  const { focusRequest = wanted } = composer
  const { kind } = state
  useEffect(() => {
    if (kind !== 'loading') return
    let gone = false
    load().then(
      (Editor) => {
        if (!gone) setState({ kind: 'ready', Editor })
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
    return <Editor composer={composer} focusRequest={focusRequest} />
  }
  function start() {
    setWanted({})
  }
  function leave() {
    setWanted(undefined)
  }
  function retry() {
    setWanted({})
    setState({ kind: 'loading' })
  }
  function mention(id: string) {
    return shownPerson(candidates.find((one) => one.id === id))
  }
  const failed = kind === 'failed'
  const busy = focusRequest !== undefined && !failed
  return (
    <ComposerLayout
      avatar={onCancel ? undefined : avatar}
      status={failed ? labels.failed : busy ? labels.loading : undefined}
      note={
        failed && (
          <Inline>
            <ComposerNote tone="problem">{labels.failed}</ComposerNote>
            <Button size="sm" variant="ghost" onClick={retry}>
              {labels.retry}
            </Button>
          </Inline>
        )
      }
      actions={
        onCancel && (
          <CorrectionActions labels={labels} disabled onCancel={onCancel} />
        )
      }
    >
      <ComposerStart
        placeholder={labels.placeholder}
        tall={rules !== undefined}
        busy={busy}
        action={
          onCancel || rules ? undefined : (
            <IconButton icon="ArrowUp" label={labels.send} disabled />
          )
        }
        onStart={failed ? retry : start}
        onLeave={leave}
      >
        {text === '' ? undefined : (
          <MarkdownText
            text={text}
            mention={mention}
            labels={labels.markdown}
          />
        )}
      </ComposerStart>
    </ComposerLayout>
  )
}

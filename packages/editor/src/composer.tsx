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
import { answer, isOpen } from './focus-request'
import { shownPerson } from './shown-person'
import type { ComposerSettings } from './types'

type Editor = ComponentType<ComposerEditorProps>
type State =
  | { readonly kind: 'loading' | 'failed' }
  | { readonly kind: 'ready'; readonly Editor: Editor }

type Own = {
  readonly instead: object | undefined
  readonly request: object | undefined
}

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
  const { text, labels, avatar, candidates, files, onCancel, rules } = composer
  const [state, setState] = useState(begin)
  const asked = composer.focusRequest
  // Until the editor is there, a person can press the frame or leave it. That counts
  // instead of the request that was there, up to the next one.
  const [own, setOwn] = useState<Own | undefined>(() =>
    isOpen(asked) ? undefined : { instead: asked, request: undefined },
  )
  const focusRequest = own && own.instead === asked ? own.request : asked
  // The page moves to a new correction, but not to one that comes back with its tab.
  const [reveal] = useState(() => isOpen(focusRequest))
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
    return (
      <Editor composer={composer} focusRequest={focusRequest} reveal={reveal} />
    )
  }
  function replace(request: object | undefined) {
    answer(focusRequest)
    setOwn({ instead: asked, request })
  }
  function start() {
    replace({})
  }
  function leave() {
    replace(undefined)
  }
  function retry() {
    start()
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
      reveal={reveal}
      attached={files?.list}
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
            <>
              {files && (
                <IconButton icon="Paperclip" label={files.attach} disabled />
              )}
              <IconButton icon="ArrowUp" label={labels.send} disabled />
            </>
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

import { linked, parse, write } from '@aster/markdown'
import {
  Button,
  ComposerBar,
  ComposerFrame,
  ComposerLayout,
  ComposerLinkField,
  ComposerNote,
  ComposerPeople,
  IconButton,
  type ComposerPerson,
} from '@aster/ui'
import type { Slice } from '@tiptap/pm/model'
import {
  EditorState,
  NodeSelection,
  Selection,
  TextSelection,
} from '@tiptap/pm/state'
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
  type JSONContent,
} from '@tiptap/react'
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useState,
} from 'react'
import { toAddress } from './address'
import { afterPause } from './after-pause'
import {
  bytes,
  maxBytes,
  maxPeople,
  pastedText,
  peopleIn,
  sendable,
  textOf,
  untouched,
} from './content'
import { fromDocument, toDocument } from './document'
import { afterPress, anchorAt, keepKey, readKey, type KeyPress } from './dom'
import { applyFormat, formatGroups, formatIds } from './formats'
import { findPeople, mentionQuery } from './mention-query'
import type {
  CommentComposerProps,
  ComposerFormatId,
  ComposerLabels,
} from './types'
import { linkAddress } from './typing'
import { createShown, extensions, ShownContext } from './views'

export type ComposerEditorProps = {
  readonly composer: CommentComposerProps
  readonly focused: boolean
}

const nearLimit = 1_000

function snapshot({ editor }: { editor: Editor }) {
  const { selection, doc } = editor.state
  const { from, to, empty } = selection
  return {
    from,
    to,
    selected:
      !empty &&
      !(selection instanceof NodeSelection) &&
      doc.textBetween(from, to, ' ', ' ').trim() !== '',
    query: mentionQuery(editor.state),
    focused: editor.isFocused,
    active: formatIds.filter((id) => editor.isActive(id)),
    people: peopleIn(doc),
    untouched: untouched(doc),
    sendable: sendable(doc),
  }
}

// Remembers the text that the caller has.
function createDraft(start: string) {
  let last = start
  return {
    differs(text: string) {
      if (text === last) return false
      last = text
      return true
    },
  }
}

function insertPerson(
  editor: Editor,
  { from, to }: { readonly from: number; readonly to: number },
  { id, name }: ComposerPerson,
) {
  editor.commands.command(({ tr, state }) => {
    const { schema, selection } = state
    const mention = schema.nodes.mention
    if (!mention) return false
    const marks = selection.$from.marks()
    const node = mention.create({ memberId: id, name }, null, marks)
    const spaced = selection.$from.nodeAfter?.text?.startsWith(' ') === true
    tr.replaceWith(from, to, spaced ? node : [node, schema.text(' ', marks)])
    tr.setSelection(TextSelection.create(tr.doc, from + 2)).scrollIntoView()
    return true
  })
}

// Browsers disagree about removing a part that cannot be edited.
function removePerson(editor: Editor, back: boolean) {
  const { $from, empty } = editor.state.selection
  const node = back ? $from.nodeBefore : $from.nodeAfter
  if (!empty || node?.type.name !== 'mention') return false
  const from = back ? $from.pos - 1 : $from.pos
  return editor.commands.deleteRange({ from, to: from + 1 })
}

// A new state, so nobody can undo into the comment that was sent.
function clear({ view, state }: Editor) {
  const doc = state.schema.topNodeType.createAndFill()
  if (!doc) return
  view.updateState(EditorState.create({ doc, plugins: state.plugins }))
  view.dispatch(view.state.tr)
}

type Range = { readonly from: number; readonly to: number }

function sameRange(one: Range | undefined, other: Range) {
  return one?.from === other.from && one.to === other.to
}

function useSnapshot(editor: Editor) {
  return useEditorState({ editor, selector: snapshot })
}

function Surface({
  editor,
  start,
  composer,
  focused: wanted,
}: ComposerEditorProps & {
  readonly editor: Editor
  // The text at the start, as the editor writes it.
  readonly start: string
}) {
  const { onTextChange, onSend, onCancel, candidates, avatar, labels } =
    composer
  const now = useSnapshot(editor)
  const { from, to, query, focused } = now
  const listId = useId()
  const noteId = useId()

  const [size, setSize] = useState(() => bytes(start))
  const [dirty, setDirty] = useState(false)
  const [draft] = useState(() => createDraft(start))
  function publish() {
    const text = textOf(editor.state.doc)
    setDirty(false)
    if (!draft.differs(text)) return
    setSize(bytes(text))
    onTextChange(text)
  }
  const publishLater = useEffectEvent(publish)
  useEffect(() => {
    if (!dirty) return
    return afterPause(() => {
      publishLater()
    })
  }, [dirty])
  useLayoutEffect(
    () => () => {
      publishLater()
    },
    [],
  )

  // People
  const [closed, setClosed] = useState<number>()
  const [choice, setChoice] = useState({ query: '', id: '' })
  if (!query && closed !== undefined) setClosed(undefined)
  const full = now.people.length >= maxPeople
  const groups = query
    ? findPeople(
        full
          ? candidates.filter((person) => now.people.includes(person.id))
          : candidates,
        query.text,
      )
    : []
  const people = groups.flatMap((group) => group.people)
  const listed =
    query !== null &&
    focused &&
    closed !== query.from &&
    (people.length > 0 || !/\s/.test(query.text))
  const current =
    people.find(
      (one) => one.id === choice.id && choice.query === query?.text,
    ) ?? people.at(0)
  function choose(next: string | undefined) {
    if (query && next !== undefined) setChoice({ query: query.text, id: next })
  }
  function pick(person: ComposerPerson | undefined) {
    if (query && person) insertPerson(editor, query, person)
  }
  function namedGroups() {
    return groups.map((group) => ({
      ...group,
      label: group.id === 'agent' ? labels.agents : labels.members,
    }))
  }

  // Formats
  const [pressing, setPressing] = useState(false)
  const [inBar, setInBar] = useState(false)
  const [barFocus, setBarFocus] = useState<object>()
  const [hidden, setHidden] = useState<Range>()
  const [link, setLink] = useState<Range & { readonly href: string }>()
  if (!now.selected && inBar) setInBar(false)
  if (!now.selected && hidden) setHidden(undefined)
  const inCode = now.active.includes('codeBlock')
  const barred =
    now.selected &&
    !pressing &&
    !listed &&
    !link &&
    (focused || inBar) &&
    !sameRange(hidden, now)
  if (!barred && barFocus) setBarFocus(undefined)
  function openLink() {
    if (inCode) return
    if (!now.selected) {
      if (!editor.isActive('link')) return
      editor.commands.extendMarkRange('link')
    }
    const { selection } = editor.state
    const href: unknown = editor.getAttributes('link').href
    setLink({
      from: selection.from,
      to: selection.to,
      href: typeof href === 'string' ? href : '',
    })
  }
  function closeLink(back: boolean) {
    setLink(undefined)
    setInBar(false)
    if (back) editor.view.focus()
  }
  function applyLink(value: string) {
    const end = editor.state.selection.to
    if (value.trim() === '') {
      editor.chain().unsetLink().setTextSelection(end).run()
    } else {
      const href = toAddress(value)
      if (href === undefined) return labels.linkInvalid
      editor.chain().setLink({ href }).setTextSelection(end).run()
    }
    closeLink(true)
    return undefined
  }
  function format(name: ComposerFormatId) {
    if (name === 'link') openLink()
    else applyFormat(editor, name)
  }
  function fittingFormats() {
    return formatGroups(labels.format)
      .map((group) =>
        group
          .filter((one) => !inCode || one.id === 'codeBlock')
          .map((one) => ({
            id: one.id,
            icon: one.icon,
            label: one.label,
            pressed: now.active.includes(one.id),
            onPress: () => {
              format(one.id)
            },
          })),
      )
      .filter((group) => group.length > 0)
  }
  function focusText() {
    editor.view.focus()
  }

  // Sending
  const over = size - maxBytes
  const blocked = !now.sendable || over > 0 || now.people.length > maxPeople
  function send() {
    if (editor.view.composing) return
    editor.commands.command(({ state, tr }) => {
      linkAddress(state, tr)
      return true
    })
    const { doc } = editor.state
    const text = textOf(doc)
    const everyone = peopleIn(doc)
    if (
      !sendable(doc) ||
      bytes(text) > maxBytes ||
      everyone.length > maxPeople
    ) {
      publish()
      return
    }
    const mentions = everyone.filter((one) =>
      candidates.some((person) => person.id === one),
    )
    if (onCancel) {
      publish()
    } else {
      clear(editor)
      draft.differs('')
      setDirty(false)
      setSize(0)
      onTextChange('')
      editor.view.focus()
    }
    onSend({ text, mentions })
  }

  function keyInList(name: string) {
    const last = people.length - 1
    const at = people.findIndex((one) => one.id === current?.id)
    switch (name) {
      case 'Escape':
        setClosed(query?.from)
        return true
      case 'ArrowDown':
        choose(people.at(at === last ? 0 : at + 1)?.id)
        return last >= 0
      case 'ArrowUp':
        choose(people.at(at - 1)?.id)
        return last >= 0
      case 'Enter':
      case 'Tab':
        pick(current)
        return last >= 0
      default:
        return false
    }
  }
  function keyInText(name: string) {
    switch (name) {
      case 'Backspace':
      case 'Delete':
        return removePerson(editor, name === 'Backspace')
      case 'Escape':
        if (barred) {
          setHidden({ from, to })
          return true
        }
        if (!onCancel) return false
        if (textOf(editor.state.doc) === start) onCancel()
        return true
      default:
        return false
    }
  }
  function keyWithControl(name: string) {
    if (name === 'Enter') send()
    else if (name.toLowerCase() === 'k') openLink()
    else return false
    return true
  }
  function key(event: KeyPress) {
    const { name, control, alt, shift, composing } = readKey(event)
    if (composing) return false
    let done = false
    if (alt && name === 'F10') {
      if (barred) setBarFocus({})
      done = barred
    } else if (!alt && !shift) {
      if (control) done = keyWithControl(name)
      else done = (listed && keyInList(name)) || keyInText(name)
    }
    if (done) keepKey(event)
    return done
  }
  function paste(slice: Slice) {
    const { content } = slice
    const address = content.textBetween(0, content.size, '\n').trim()
    if (!now.selected || inCode || !linked(address)) return false
    return editor.commands.setLink({ href: address })
  }

  const agents = candidates.filter(
    (person) => person.kind === 'agent' && now.people.includes(person.id),
  )
  const problem =
    over > 0
      ? labels.bytesOver(over)
      : now.people.length > maxPeople
        ? labels.tooMany
        : undefined
  const hint =
    -over < nearLimit
      ? labels.bytesLeft(-over)
      : agents.length > 0
        ? labels.agentNote(agents.map(({ name }) => name))
        : undefined
  const note = problem ?? hint

  const attributes = {
    role: 'textbox',
    'aria-label': labels.text,
    'aria-multiline': 'true',
    'aria-autocomplete': 'list',
    'aria-placeholder': labels.placeholder,
    'data-composer-text': '',
    ...(link || inBar ? { 'data-composer-picking': '' } : {}),
    ...(note === undefined ? {} : { 'aria-describedby': noteId }),
    ...(problem === undefined ? {} : { 'aria-invalid': 'true' }),
    ...(listed ? { 'aria-controls': listId } : {}),
    ...(listed && current
      ? { 'aria-activedescendant': `${listId}-${current.id}` }
      : {}),
  }
  useLayoutEffect(() => {
    function release() {
      setPressing(false)
      return false
    }
    editor.setOptions({
      editorProps: {
        attributes,
        handleKeyDown: (_view, event) => key(event),
        handlePaste: (_view, _event, slice) => paste(slice),
        clipboardTextParser: (text, _context, _plain, view) =>
          pastedText(text, view.state.schema),
        handleDOMEvents: {
          mousedown(view) {
            setPressing(true)
            afterPress(view, release)
            return false
          },
          dragend: release,
        },
      },
    })
  })
  useLayoutEffect(() => {
    function changed() {
      setDirty(true)
    }
    editor.on('update', changed)
    return () => {
      editor.off('update', changed)
    }
  }, [editor])
  useLayoutEffect(() => {
    if (!wanted) return
    editor.commands.command(({ tr }) => {
      tr.setSelection(Selection.atEnd(tr.doc))
      return true
    })
    editor.view.focus()
  }, [editor, wanted])

  return (
    <ComposerLayout
      avatar={onCancel ? undefined : avatar}
      note={
        note !== undefined && (
          <ComposerNote
            id={noteId}
            tone={problem === undefined ? 'quiet' : 'problem'}
          >
            {note}
          </ComposerNote>
        )
      }
      actions={
        onCancel && (
          <>
            <Button variant="ghost" size="sm" onClick={onCancel}>
              {labels.cancel}
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={blocked}
              onClick={send}
            >
              {labels.save}
            </Button>
          </>
        )
      }
    >
      <ComposerFrame
        placeholder={now.untouched ? labels.placeholder : undefined}
        action={
          onCancel ? undefined : (
            <IconButton
              icon="ArrowUp"
              label={labels.send}
              disabled={blocked}
              onClick={send}
            />
          )
        }
      >
        <EditorContent editor={editor} />
      </ComposerFrame>
      {listed && (
        <ComposerPeople
          anchor={anchorAt(editor.view, query.from, query.from)}
          listId={listId}
          label={labels.people}
          groups={namedGroups()}
          active={current?.id}
          note={
            full
              ? labels.tooMany
              : people.length === 0
                ? labels.nobody
                : undefined
          }
          onActive={choose}
          onPick={pick}
        />
      )}
      {barred && (
        <ComposerBar
          anchor={anchorAt(editor.view, from, to)}
          label={labels.formats}
          groups={fittingFormats()}
          focusRequest={barFocus}
          onFocusChange={setInBar}
          onLeave={focusText}
        />
      )}
      {link && (
        <ComposerLinkField
          anchor={anchorAt(editor.view, link.from, link.to)}
          label={labels.format.link}
          apply={labels.linkApply}
          value={link.href}
          onApply={applyLink}
          onLeave={closeLink}
        />
      )}
    </ComposerLayout>
  )
}

function useComposer(content: JSONContent, labels: ComposerLabels) {
  const [parts] = useState(() => extensions(labels))
  return useEditor({ extensions: parts, content, injectCSS: false })
}

export function ComposerEditor({ composer, focused }: ComposerEditorProps) {
  const { text, candidates, labels } = composer
  const [content] = useState(() => toDocument(parse(text)))
  const [start] = useState(() => write(fromDocument(content)))
  const editor = useComposer(content, labels)
  return (
    <ShownContext.Provider value={createShown(candidates, labels)}>
      <Surface
        editor={editor}
        start={start}
        composer={composer}
        focused={focused}
      />
    </ShownContext.Provider>
  )
}

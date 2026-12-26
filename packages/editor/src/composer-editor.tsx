import { linked, parse } from '@aster/markdown'
import {
  ComposerBar,
  ComposerFrame,
  ComposerLayout,
  ComposerLinkField,
  ComposerNote,
  ComposerPeople,
  FileButton,
  FileDrop,
  IconButton,
  afterPause,
  bytes,
  type ComposerPerson,
} from '@aster/ui'
import type { Slice } from '@tiptap/pm/model'
import {
  EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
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
import {
  maxBytes,
  maxPeople,
  pastedText,
  peopleIn,
  plainText,
  sendable,
  textOf,
  untouched,
  written,
} from './content'
import { CorrectionActions } from './correction-actions'
import { toDocument } from './document'
import {
  anchorAt,
  bringsOnlyFiles,
  isMainPress,
  keepKey,
  type KeyPress,
  onRelease,
  type PasteEvent,
  pastedFiles,
  readKey,
  refuse,
} from './dom'
import { answer, isOpen } from './focus-request'
import { applyFormat, canBeCode, formatGroups, formatIds } from './formats'
import { findPeople, mentionQuery } from './mention-query'
import type {
  CommentComposerProps,
  ComposerFormatId,
  ComposerLabels,
  ComposerSettings,
} from './types'
import { linkAddress } from './typing'
import { createShown, extensions, ShownContext } from './views'

export type ComposerEditorProps = {
  readonly composer: ComposerSettings
  readonly focusRequest: object | undefined
  // Brings the buttons of a correction into view.
  readonly reveal: boolean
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
    active: empty ? [] : formatIds.filter((id) => editor.isActive(id)),
    inCode: editor.isActive('codeBlock'),
    canBeCode: !empty && canBeCode(editor.state),
    canBeHeading:
      !empty &&
      (editor.isActive('heading') || editor.can().setHeading({ level: 2 })),
    people: peopleIn(doc),
    untouched: untouched(doc),
    sendable: sendable(doc),
  }
}

// Remembers the text that the caller has.
function createDraft(start: string) {
  let last = start
  let closed = false
  return {
    // Nobody wants the text of a correction that was cancelled.
    close() {
      closed = true
    },
    differs(text: string) {
      if (closed || text === last) return false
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

function namesOf(candidates: CommentComposerProps['candidates']) {
  return new Map(candidates.map(({ id, name }) => [id, name]))
}

// Only when one of them changes, not with every key.
function useAttributes(
  editor: Editor,
  attributes: Readonly<Record<string, string>>,
) {
  useLayoutEffect(() => {
    const { editorProps } = editor.options
    editor.setOptions({ editorProps: { ...editorProps, attributes } })
  }, [editor, attributes])
}

// Without `contenteditable`, the browser would take the focus away.
function useLocked(editor: Editor, locked: boolean) {
  useLayoutEffect(() => {
    if (!locked) return
    const lock = new PluginKey('lock')
    editor.registerPlugin(
      new Plugin({
        key: lock,
        filterTransaction: (tr) => !tr.docChanged && !tr.storedMarksSet,
        // A box that is ticked shows it before anybody could refuse the change.
        props: { handleDOMEvents: { click: (_view, event) => refuse(event) } },
      }),
    )
    return () => {
      editor.unregisterPlugin(lock)
    }
  }, [editor, locked])
}

function useSnapshot(editor: Editor) {
  return useEditorState({ editor, selector: snapshot })
}

function Surface({
  editor,
  sent,
  composer,
  focusRequest,
  reveal,
}: ComposerEditorProps & {
  readonly editor: Editor
  // The comment that a correction changes, as the editor writes it.
  readonly sent: string
}) {
  const {
    onTextChange,
    onSend,
    onCancel,
    candidates,
    avatar,
    files,
    labels,
    rules,
  } = composer
  const headings = rules !== undefined
  const limit = rules?.maxBytes ?? maxBytes
  const names = namesOf(candidates)
  const now = useSnapshot(editor)
  const { from, to, focused } = now
  // Nobody is called in the text of an item.
  const query = rules ? null : now.query
  const listId = useId()
  const noteId = useId()

  function read() {
    const { doc } = editor.state
    // The button of a form sends what it has, and an empty list is nothing.
    return rules?.form && !sendable(doc) ? '' : textOf(doc, names)
  }
  const [size, setSize] = useState(() => bytes(read()))
  const [dirty, setDirty] = useState(false)
  const [draft] = useState(() => createDraft(read()))
  function publish() {
    const text = read()
    setDirty(false)
    // An undo can take back a text that was too long.
    setSize(bytes(text))
    if (!draft.differs(text)) return
    onTextChange(text)
  }
  const publishLater = useEffectEvent(publish)
  function cancel() {
    draft.close()
    onCancel?.()
  }
  useEffect(() => {
    if (!dirty) return
    return afterPause(() => {
      publishLater()
    })
  }, [dirty])
  // The text can show somewhere else as soon as the person leaves the editor.
  useEffect(() => {
    function leave() {
      publishLater()
    }
    editor.on('blur', leave)
    return () => {
      editor.off('blur', leave)
    }
  }, [editor])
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
  // A comment can still name somebody who has left.
  const known = now.people.filter((id) => names.has(id))
  const full = !rules && known.length >= maxPeople
  const crowded = !rules && known.length > maxPeople
  const groups = query
    ? findPeople(
        full
          ? candidates.filter((person) => now.people.includes(person.id))
          : candidates,
        query.text,
      )
    : []
  const people = groups.flatMap((group) => group.people)
  const busy = rules?.form?.busy === true
  const listed =
    query !== null &&
    !busy &&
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
  if (busy && link) setLink(undefined)
  const { inCode } = now
  const barred =
    now.selected &&
    !busy &&
    !pressing &&
    !listed &&
    !link &&
    (focused || inBar) &&
    !sameRange(hidden, now)
  if (!barred && barFocus) setBarFocus(undefined)
  function openLink() {
    if (inCode || busy) return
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
    setBarFocus(undefined)
    if (name === 'link') openLink()
    else applyFormat(editor, name)
  }
  function fits(name: ComposerFormatId) {
    if (name === 'codeBlock') return inCode || now.canBeCode
    if (name === 'heading' && !(rules && now.canBeHeading)) return false
    return !inCode
  }
  function fittingFormats() {
    return formatGroups(labels.format)
      .map(({ id, formats }) => ({
        id,
        formats: formats
          .filter(({ id }) => fits(id))
          .map((one) => ({
            id: one.id,
            icon: one.icon,
            label: one.label,
            pressed: now.active.includes(one.id),
            onPress: () => {
              format(one.id)
            },
          })),
      }))
      .filter(({ formats }) => formats.length > 0)
  }
  function focusText() {
    editor.view.focus()
  }

  // Sending
  const over = size - limit
  const needed = rules?.required !== false
  const waiting = files?.waiting
  const blocked =
    (needed && !now.sendable) || over > 0 || crowded || waiting !== undefined
  function linkLast() {
    editor.commands.command(({ state, tr }) => {
      linkAddress(state, tr)
      return true
    })
  }
  function send() {
    if (editor.view.composing) return
    linkLast()
    const { doc } = editor.state
    const filled = sendable(doc)
    // An empty list is nothing either.
    const text = filled ? textOf(doc, names) : ''
    const mentions = peopleIn(doc).filter((id) => names.has(id))
    const late = waiting !== undefined
    if ((needed && !filled) || bytes(text) > limit || crowded || late) {
      publish()
      return
    }
    if (onCancel) {
      if (text === sent) {
        cancel()
        return
      }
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
        if (textOf(editor.state.doc, names) === sent) cancel()
        return true
      default:
        return false
    }
  }
  function keyWithControl(name: string, linking: boolean) {
    if (name === 'Enter' && !rules?.form) send()
    else if (linking) openLink()
    else return false
    return true
  }
  function key(event: KeyPress) {
    const { name, linking, control, alt, shift, composing } = readKey(event)
    if (composing) {
      // The key that confirms a word does nothing else.
      const confirms = name === 'Enter' || name === 'Escape'
      if (confirms) keepKey(event)
      return confirms
    }
    if (name === 'Enter' && !control && !alt && !listed) linkLast()
    let done = false
    if (alt && name === 'F10') {
      if (barred) setBarFocus({})
      done = barred
    } else if (!alt && !shift) {
      if (control) done = keyWithControl(name, linking)
      else done = (listed && keyInList(name)) || keyInText(name)
    }
    if (done) keepKey(event)
    return done
  }
  function paste(slice: Slice) {
    const { content } = slice
    const address = content.textBetween(0, content.size, '\n', '\n').trim()
    if (!now.selected || inCode || /\s/.test(address) || !linked(address))
      return false
    return editor.commands.setLink({ href: address })
  }

  const agents = rules
    ? []
    : candidates.filter(
        (person) => person.kind === 'agent' && now.people.includes(person.id),
      )
  const problem =
    over > 0 ? labels.bytesOver(over) : crowded ? labels.tooMany : undefined
  const hint =
    -over < nearLimit
      ? labels.bytesLeft(-over)
      : agents.length > 0
        ? labels.agentNote(agents.map(({ name }) => name))
        : undefined
  const note = problem ?? waiting ?? hint

  // Said once, not with every key like the bytes that are left.
  const status =
    crowded || (listed && full)
      ? labels.tooMany
      : listed && people.length === 0
        ? labels.nobody
        : agents.length > 0
          ? labels.agentNote(agents.map(({ name }) => name))
          : undefined

  const described = [note !== undefined && noteId, rules?.form?.description]
    .filter(Boolean)
    .join(' ')
  const attributes = {
    // While the list is open, the text works like the field of a combobox.
    ...(listed
      ? {
          role: 'combobox',
          'aria-expanded': 'true',
          'aria-haspopup': 'listbox',
          'aria-controls': listId,
        }
      : { role: 'textbox', 'aria-multiline': 'true' }),
    'aria-label': labels.text,
    ...(rules ? {} : { 'aria-autocomplete': 'list' }),
    'aria-placeholder': labels.placeholder,
    'data-composer-text': '',
    ...(busy ? { 'aria-readonly': 'true' } : {}),
    ...(link || inBar ? { 'data-composer-picking': '' } : {}),
    ...(described === '' ? {} : { 'aria-describedby': described }),
    ...(problem === undefined && rules?.form?.invalid !== true
      ? {}
      : { 'aria-invalid': 'true' }),
    ...(listed && current
      ? { 'aria-activedescendant': `${listId}-${current.id}` }
      : {}),
  }
  const pressKey = useEffectEvent(key)
  const pasteSlice = useEffectEvent(paste)
  const pasteFiles = useEffectEvent((event: PasteEvent) => {
    const pasted = pastedFiles(event)
    if (!files || pasted.length === 0) return false
    files.onAdd(pasted)
    return true
  })
  const changed = useEffectEvent(() => {
    setDirty(true)
    // Near the limit the button and the note cannot wait.
    const { doc } = editor.state
    if (doc.content.size > limit / 4) setSize(bytes(textOf(doc, names)))
  })
  useLayoutEffect(() => {
    editor.setOptions({
      editorProps: {
        handleKeyDown: (_view, event) => pressKey(event),
        handlePaste: (_view, event, slice) =>
          pasteFiles(event) || pasteSlice(slice),
        // The browser would open the file in place of the page.
        handleDrop: (_view, event) => bringsOnlyFiles(event),
        clipboardTextParser(text, $context, plain, { state }) {
          const marks = $context.marks()
          return plain || marks.some(({ type }) => type.name === 'code')
            ? plainText(text, state.schema, marks)
            : pastedText(text, state.schema, headings)
        },
        handleDOMEvents: {
          mousedown(_view, event) {
            if (isMainPress(event)) setPressing(true)
            return false
          },
        },
      },
    })
  }, [editor, headings])
  useAttributes(editor, attributes)
  useLocked(editor, busy)
  useLayoutEffect(() => {
    if (!pressing) return
    return onRelease(editor.view, () => {
      setPressing(false)
    })
  }, [editor, pressing])
  useLayoutEffect(() => {
    function update() {
      changed()
    }
    editor.on('update', update)
    return () => {
      editor.off('update', update)
    }
  }, [editor])
  useLayoutEffect(() => {
    if (!isOpen(focusRequest)) return
    answer(focusRequest)
    editor.commands.command(({ tr }) => {
      tr.setSelection(Selection.atEnd(tr.doc))
      return true
    })
    editor.view.focus()
  }, [editor, focusRequest])

  const attach = files && (
    <FileButton compact label={files.attach} onChoose={files.onAdd} />
  )
  return (
    <ComposerLayout
      reveal={reveal}
      attached={files?.list}
      avatar={onCancel ? undefined : avatar}
      status={status}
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
          <CorrectionActions
            labels={labels}
            disabled={blocked}
            onCancel={cancel}
            onSave={send}
          />
        )
      }
    >
      <FileDrop label={files?.drop ?? ''} onDrop={files?.onAdd}>
        <ComposerFrame
          placeholder={now.untouched ? labels.placeholder : undefined}
          tall={headings}
          action={
            onCancel || rules ? (
              attach
            ) : (
              <>
                {attach}
                <IconButton
                  icon="ArrowUp"
                  label={labels.send}
                  disabled={blocked}
                  onClick={send}
                />
              </>
            )
          }
        >
          <EditorContent editor={editor} />
        </ComposerFrame>
      </FileDrop>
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

function useComposer(
  content: JSONContent,
  labels: ComposerLabels,
  headings: boolean,
) {
  const [parts] = useState(() => extensions(labels, headings))
  return useEditor({
    extensions: parts,
    content,
    injectCSS: false,
    // Pasted text is read as Markdown already.
    enablePasteRules: false,
  })
}

export function ComposerEditor({
  composer,
  focusRequest,
  reveal,
}: ComposerEditorProps) {
  const { text, candidates, labels, rules } = composer
  const [content] = useState(() => toDocument(parse(text)))
  const [sent] = useState(() =>
    written(
      composer.sent === undefined ? content : toDocument(parse(composer.sent)),
      namesOf(candidates),
    ),
  )
  const editor = useComposer(content, labels, rules !== undefined)
  return (
    <ShownContext.Provider value={createShown(candidates, labels)}>
      <Surface
        editor={editor}
        sent={sent}
        composer={composer}
        focusRequest={focusRequest}
        reveal={reveal}
      />
    </ShownContext.Provider>
  )
}

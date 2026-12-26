import type { MarkdownTextProps } from '@aster/markdown'
import type { ChosenFile } from '@aster/ui'
import type { ReactNode } from 'react'

export type MentionCandidate = {
  readonly id: string
  readonly name: string
  readonly kind: 'member' | 'agent'
  readonly src?: string
  // Tells two equal names apart, such as the team.
  readonly detail?: string
}

export type ComposerMessage = {
  // Markdown, never empty.
  readonly text: string
  // The ids of the people in the text, each one once.
  readonly mentions: readonly string[]
}

export type ComposerFormatId =
  | 'heading'
  | 'bold'
  | 'italic'
  | 'strike'
  | 'code'
  | 'link'
  | 'bulletList'
  | 'orderedList'
  | 'taskList'
  | 'blockquote'
  | 'codeBlock'

export type ComposerLabels = {
  readonly text: string
  readonly placeholder: string
  readonly send: string
  readonly save: string
  readonly cancel: string
  readonly loading: string
  readonly failed: string
  readonly retry: string
  readonly formats: string
  readonly format: Readonly<Record<ComposerFormatId, string>>
  readonly linkApply: string
  readonly linkInvalid: string
  readonly people: string
  readonly members: string
  readonly agents: string
  readonly nobody: string
  readonly tooMany: string
  readonly emptyTask: string
  readonly bytesLeft: (count: number) => string
  readonly bytesOver: (count: number) => string
  readonly agentNote: (names: readonly string[]) => string
  readonly markdown: MarkdownTextProps['labels']
}

// How the text of an item differs from a comment.
type TextRules = {
  // The server counts them.
  readonly maxBytes: number
  // Something has to stay.
  readonly required: boolean
  // In a form. The id belongs to the error of the field.
  readonly form?:
    | {
        readonly invalid: boolean
        readonly description: string | undefined
        // The form is on its way. The text keeps the focus and takes no changes.
        readonly busy: boolean
      }
    | undefined
}

// One editor for both.
export type ComposerSettings = CommentComposerProps & {
  readonly rules?: TextRules | undefined
}

export type TextEditorProps = Pick<
  CommentComposerProps,
  'text' | 'onTextChange' | 'labels' | 'focusRequest'
> &
  Omit<TextRules, 'form'> & {
    // The people that a text can name already.
    readonly people: readonly MentionCandidate[]
    readonly actions:
      | {
          // The text that the server has, when `text` is a draft.
          readonly saved: string
          // `''`: nothing is left.
          readonly onSave: (text: string) => void
          readonly onCancel: () => void
        }
      // The button of a form sends the text.
      | { readonly error: string | undefined }
  }

// Files that go with a comment. The caller sends them and shows them.
export type ComposerFiles = {
  readonly attach: string
  // Shown while somebody holds files above the text.
  readonly drop: string
  readonly onAdd: (files: readonly ChosenFile[]) => void
  readonly list?: ReactNode
  // Why the comment cannot go out yet.
  readonly waiting?: string | undefined
}

export type CommentComposerProps = {
  // Read once. Another text needs another `key`.
  readonly text: string
  // At most once in 300 ms, and always before the composer goes away.
  readonly onTextChange: (text: string) => void
  readonly onSend: (message: ComposerMessage) => void
  // While correcting a comment, or answering one.
  readonly onCancel?: (() => void) | undefined
  // What the server has, when `text` is a draft. Sending the same text again only cancels.
  readonly sent?: string | undefined
  // Moves the focus to the end of the text, once. Another object asks again.
  readonly focusRequest?: object | undefined
  readonly candidates: readonly MentionCandidate[]
  readonly avatar?: ReactNode
  readonly files?: ComposerFiles | undefined
  readonly labels: ComposerLabels
}

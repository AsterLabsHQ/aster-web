export type Inline =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'break' }
  | { readonly kind: 'code'; readonly text: string }
  | {
      readonly kind: 'bold' | 'italic' | 'strike'
      readonly children: readonly Inline[]
    }
  | {
      readonly kind: 'link'
      readonly href: string
      readonly children: readonly Inline[]
    }
  | {
      readonly kind: 'mention'
      readonly memberId: string
      readonly name: string
    }

export type ListItem = {
  readonly checked?: boolean
  readonly children: readonly Block[]
}

export type Block =
  | { readonly kind: 'paragraph'; readonly children: readonly Inline[] }
  | { readonly kind: 'quote'; readonly children: readonly Block[] }
  | { readonly kind: 'code'; readonly language?: string; readonly text: string }
  | {
      readonly kind: 'list'
      readonly start?: number
      readonly items: readonly ListItem[]
    }
  | {
      readonly kind: 'heading'
      readonly level: 1 | 2 | 3 | 4 | 5 | 6
      readonly children: readonly Inline[]
    }
  | {
      readonly kind: 'table'
      readonly align: readonly ('start' | 'center' | 'end')[]
      readonly rows: readonly (readonly (readonly Inline[])[])[]
    }
  | { readonly kind: 'rule' }
  | { readonly kind: 'source'; readonly text: string }

export type MarkdownTextProps = {
  readonly text: string
  readonly mention: (
    memberId: string,
  ) => { readonly name: string; readonly agent: boolean } | undefined
  readonly labels: {
    readonly done: string
    readonly open: string
    readonly code: string
    readonly table: string
  }
  // The level of the title above, for a text with an outline. Without it a heading
  // is only a bold line.
  readonly title?: 3 | undefined
}

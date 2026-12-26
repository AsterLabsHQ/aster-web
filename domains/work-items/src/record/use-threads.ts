import { useState } from 'react'

// A comment with what answers it, as this person sees it at the moment.
export type Thread = {
  // All replies show, not only the newest.
  readonly open: boolean
  // What the person writes as an answer.
  readonly draft?: string
  // The caret goes into the editor when a person opens it.
  readonly focusRequest?: object
}
const closed: Thread = { open: false }

// Both lists that show comments share it, so a draft is still there after a change of tabs.
export function useThreads() {
  const [all, setAll] = useState<ReadonlyMap<string, Thread>>(new Map())
  function change(id: string, update: (thread: Thread) => Thread) {
    setAll((current) =>
      new Map(current).set(id, update(current.get(id) ?? closed)),
    )
  }
  return {
    of: (id: string) => all.get(id) ?? closed,
    setOpen: (id: string, open: boolean) => {
      change(id, (thread) => ({ ...thread, open }))
    },
    answer: (id: string) => {
      change(id, ({ open, draft = '' }) => ({
        open,
        draft,
        focusRequest: {},
      }))
    },
    // An editor that goes away reports its last text, also after the text was sent.
    write: (id: string, draft: string) => {
      change(id, (thread) =>
        thread.draft === undefined ? thread : { ...thread, draft },
      )
    },
    end: (id: string) => {
      change(id, ({ open }) => ({ open }))
    },
  }
}

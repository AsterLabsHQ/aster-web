import type { CancellationSignal, UploadApi } from '@aster/platform'

export type FileRefusal =
  | 'tooLarge'
  // The project has no room left.
  | 'quota'
  // This person has too many files on their way.
  | 'busy'
  | 'name'
  | 'forbidden'
  | 'gone'
  | 'failed'

// Why a file is not where the person wants it. A field answers in its own words.
export type FileReason = FileRefusal | { readonly text: string }

export type RecordFile = {
  readonly id: string
  readonly name: string
  readonly size: number
  // The usual media type of its name. Nobody checked the content.
  readonly contentType: string
}

export type FilesApi = {
  // Those in the fields of an item. A comment names its own.
  readonly list: (
    place: { readonly projectId: string; readonly recordId: string },
    signal: CancellationSignal,
  ) => Promise<readonly RecordFile[]>
  readonly uploads: (projectId: string) => UploadApi<FileRefusal>
  // Where the browser can show it, for a minute. Without an address, it can only be saved.
  readonly preview: (
    place: { readonly projectId: string; readonly recordId: string },
    id: string,
  ) => Promise<FileRefusal | { readonly url?: string }>
  // The browser saves the file.
  readonly download: (
    place: { readonly projectId: string; readonly recordId: string },
    id: string,
  ) => Promise<FileRefusal | undefined>
}

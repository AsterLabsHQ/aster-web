import type { UploadApi } from '@aster/platform'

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

export type RecordFile = {
  readonly id: string
  readonly name: string
  readonly size: number
  // The usual media type of its name. Nobody checked the content.
  readonly contentType: string
}

export type FilesApi = {
  readonly uploads: (projectId: string) => UploadApi<FileRefusal>
  // The browser saves the file.
  readonly download: (
    place: { readonly projectId: string; readonly recordId: string },
    id: string,
  ) => Promise<FileRefusal | undefined>
}

import { download, newKey, pause } from '@aster/platform/browser'
import { HttpError } from '@aster/transport'
import { connectFiles } from '@aster/transport/files'
import { sendFile, UploadRefused } from '@aster/transport/send-file'
import type { FileRefusal, FilesApi } from '@aster/work-items'
import { settle, type Server } from './guard'

function fileRefusal(error: unknown): FileRefusal {
  if (!(error instanceof HttpError)) return 'failed'
  switch (error.code) {
    case 'file_too_large':
      return 'tooLarge'
    case 'quota_exceeded':
      return 'quota'
    case 'upload_limit':
      return 'busy'
    case 'invalid_file_name':
      return 'name'
    case 'attachment_not_found':
      return 'gone'
    default:
      return error.status === 403 ? 'forbidden' : 'failed'
  }
}

// Nothing more can come of this upload.
function isOver(error: unknown) {
  return (
    error instanceof UploadRefused ||
    (error instanceof HttpError &&
      ['upload_state_conflict', 'upload_not_found'].includes(error.code))
  )
}

export function openFiles({ token, guard }: Server): FilesApi {
  const files = connectFiles(token)
  const settled = settle(guard, fileRefusal)
  return {
    uploads: (projectId) => {
      // The server gave some uploads up. Another try starts a new one.
      const renewed = new Map<string, string>()
      async function discard(uploadId: string) {
        // The server drops it by itself after a day.
        await settled(files.cancelUpload({ projectId, uploadId }))
      }
      return {
        newKey,
        discard: (id) => void discard(id),
        send: async (file, { key, signal, onProgress }) => {
          let opened: string | undefined
          async function send() {
            try {
              return await sendFile(files, file, {
                projectId,
                key: renewed.get(key) ?? key,
                signal,
                onProgress,
                wait: (ms) => pause(ms, signal),
                onOpen: (uploadId) => {
                  opened = uploadId
                },
              })
            } catch (error) {
              if (isOver(error)) renewed.set(key, newKey())
              throw error
            }
          }
          const answer = await settled(send())
          if (signal.aborted && opened !== undefined) await discard(opened)
          return typeof answer === 'string' ? { refused: answer } : answer
        },
      }
    },
    list: async (place, signal) => {
      const found = await guard(files.listAttachments(place, signal))
      return found.map(({ id, fileName, sizeBytes, contentType }) => ({
        id,
        name: fileName,
        size: sizeBytes,
        contentType,
      }))
    },
    preview: async (place, id) => {
      const answer = await settled(files.readDownload(place, id))
      if (typeof answer === 'string') return answer
      return answer.previewUrl === undefined ? {} : { url: answer.previewUrl }
    },
    download: async (place, id) => {
      const answer = await settled(files.readDownload(place, id))
      if (typeof answer === 'string') return answer
      download(answer.url)
      return undefined
    },
  }
}

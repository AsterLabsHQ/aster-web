import { createUploads, type UploadApi } from '@aster/platform'
import type { Upload } from '@aster/transport/files'
import { HttpError } from '@aster/transport'
import { sendFile, UploadRefused } from '@aster/transport/send-file'
import { expect, test, vi } from 'vitest'

const params = { projectId: 'apollo', uploadId: 'u1' }
const file = new File(['abcdefghij'], 'plan.csv')

// A storage that takes parts of four bytes, and a server that knows which it has.
function storage(changes: Partial<Upload> = {}) {
  const parts = new Map<number, string>()
  const upload: Upload = {
    id: params.uploadId,
    state: 'opening',
    sizeBytes: file.size,
    partBytes: 4,
    ...changes,
  }
  let reads = 0
  function answer(): Upload {
    if (upload.state !== 'uploading') return { ...upload }
    return {
      ...upload,
      missingParts: [1, 2, 3].filter((number) => !parts.has(number)),
      parts: [...parts].map(([number, text]) => ({
        number,
        sizeBytes: text.length,
        etag: 'e' + String(number),
      })),
    }
  }
  return {
    parts,
    upload,
    files: {
      openUpload: vi.fn(() => Promise.resolve(answer())),
      readUpload: vi.fn(() => {
        reads += 1
        // The server opens and checks a file in its own time.
        if (upload.state === 'opening' && reads > 1) upload.state = 'uploading'
        else if (upload.state === 'verifying') upload.state = 'verified'
        return Promise.resolve(answer())
      }),
      sendParts: vi.fn(
        async (
          _: typeof params,
          sent: { size: number },
          { numbers }: { numbers: readonly number[] },
        ) => {
          if (!(sent instanceof Blob)) throw new Error('NO_BYTES')
          for (const number of numbers)
            parts.set(
              number,
              await sent.slice((number - 1) * 4, number * 4).text(),
            )
        },
      ),
      completeUpload: vi.fn(() => {
        upload.state = 'verifying'
        return Promise.resolve(answer())
      }),
    },
  }
}
const wait = vi.fn(() => Promise.resolve())
const onOpen = vi.fn()
function options(onProgress = vi.fn()) {
  const { signal } = new AbortController()
  return {
    projectId: params.projectId,
    key: 'k1',
    signal,
    wait,
    onOpen,
    onProgress,
  }
}

test('a file goes out in parts and is ready after the check', async () => {
  const { files, parts } = storage()
  const onProgress = vi.fn()
  await expect(sendFile(files, file, options(onProgress))).resolves.toEqual({
    id: 'u1',
  })
  expect([...parts.values()]).toEqual(['abcd', 'efgh', 'ij'])
  expect(files.completeUpload).toHaveBeenCalledWith(
    params,
    [
      { number: 1, sizeBytes: 4, etag: 'e1' },
      { number: 2, sizeBytes: 4, etag: 'e2' },
      { number: 3, sizeBytes: 2, etag: 'e3' },
    ],
    expect.anything(),
  )
  expect(onProgress).toHaveBeenLastCalledWith(file.size)
})

test('another try sends only the parts that are missing', async () => {
  const { files, parts } = storage({ state: 'uploading' })
  parts.set(1, 'abcd').set(3, 'ij')
  await sendFile(files, file, options())
  expect(files.sendParts).toHaveBeenCalledOnce()
  expect(files.sendParts.mock.calls[0]?.[2].numbers).toEqual([2])
  expect(parts.get(2)).toBe('efgh')
})

test('a bad moment of the storage passes, and a refusal does not', async () => {
  const slow = storage({ state: 'uploading' })
  slow.files.sendParts.mockRejectedValueOnce(new Error('TRANSPORT_STORAGE'))
  await sendFile(slow.files, file, options())
  expect(slow.files.sendParts).toHaveBeenCalledTimes(2)

  const down = storage({ state: 'uploading' })
  down.files.sendParts.mockRejectedValue(new Error('TRANSPORT_STORAGE'))
  await expect(sendFile(down.files, file, options())).rejects.toThrow('STORAGE')
  expect(down.files.sendParts).toHaveBeenCalledTimes(3)

  const barred = storage({ state: 'uploading' })
  barred.files.sendParts.mockRejectedValue(
    new HttpError(403, 'forbidden', null),
  )
  await expect(sendFile(barred.files, file, options())).rejects.toThrow('403')
  expect(barred.files.sendParts).toHaveBeenCalledOnce()
})

test('a file that does not pass the check is refused', async () => {
  const { files } = storage({ state: 'discarded' })
  await expect(sendFile(files, file, options())).rejects.toThrow(UploadRefused)
})

function desk() {
  let keys = 0
  const sends = new Map<
    string,
    {
      signal: { readonly aborted: boolean }
      progress: (sent: number) => void
      answer: (value: { id: string } | { refused: string }) => void
    }
  >()
  const discard = vi.fn()
  const api: UploadApi<string> = {
    newKey: () => 'k' + String((keys += 1)),
    send: (_, { key, signal, onProgress }) =>
      new Promise((resolve) => {
        sends.set(key, { signal, progress: onProgress, answer: resolve })
      }),
    discard,
  }
  const uploads = createUploads(api)
  return {
    uploads,
    discard,
    sent: (key: string) => {
      const found = sends.get(key)
      if (!found) throw new Error('NOT_SENT ' + key)
      return found
    },
    states: (place: string) => uploads.of(place).map(({ state }) => state),
  }
}
const files = ['a', 'b', 'c'].map((name) => ({ name, size: 10, type: '' }))

test('two files go out at a time, in their order', async () => {
  const { uploads, sent, states } = desk()
  uploads.add('draft', files)
  expect(states('draft').map(({ phase }) => phase)).toEqual([
    'sending',
    'sending',
    'waiting',
  ])
  sent('k2').progress(4)
  expect(states('draft')[1]).toEqual({ phase: 'sending', sent: 4 })
  sent('k1').answer({ id: 'u1' })
  await vi.waitFor(() => sent('k3'))
  expect(states('draft')[0]).toEqual({ phase: 'ready', id: 'u1' })
})

test('a refused file can go out again with its key', async () => {
  const { uploads, sent, states } = desk()
  uploads.add('draft', files.slice(0, 1))
  sent('k1').answer({ refused: 'quota' })
  await vi.waitFor(() => {
    expect(states('draft')).toEqual([{ phase: 'failed', reason: 'quota' }])
  })
  uploads.retry('draft', 'k1')
  expect(states('draft')[0]?.phase).toBe('sending')
  sent('k1').answer({ id: 'u1' })
  await vi.waitFor(() => {
    expect(states('draft')).toEqual([{ phase: 'ready', id: 'u1' }])
  })
})

test('nothing stays on the server of a file that somebody takes away', async () => {
  const { uploads, sent, states, discard } = desk()
  uploads.add('draft', files.slice(0, 2))
  sent('k1').answer({ id: 'u1' })
  await vi.waitFor(() => {
    expect(states('draft')[0]?.phase).toBe('ready')
  })
  uploads.remove('draft', 'k1')
  expect(discard).toHaveBeenCalledWith('u1')
  uploads.remove('draft', 'k2')
  expect(sent('k2').signal.aborted).toBe(true)
  expect(uploads.of('draft')).toEqual([])

  // What a comment took belongs to the comment.
  uploads.add('draft', files.slice(0, 1))
  sent('k3').answer({ id: 'u3' })
  await vi.waitFor(() => {
    expect(states('draft')[0]?.phase).toBe('ready')
  })
  uploads.take('draft')
  uploads.dispose()
  expect(discard).toHaveBeenCalledTimes(1)
})

test('puts a file into its place and tries only that again', async () => {
  const send = vi.fn(() => Promise.resolve({ id: 'u1' }))
  const discard = vi.fn()
  const api: UploadApi<string> = { newKey: () => 'k1', send, discard }
  const uploads = createUploads(api)
  const after = vi
    .fn<() => Promise<string | undefined>>()
    .mockResolvedValueOnce('changed')
    .mockResolvedValueOnce(undefined)
  uploads.add('field', [{ name: 'plan.csv', size: 10, type: '' }], after)
  await vi.waitFor(() => {
    expect(uploads.of('field')[0]?.state).toEqual({
      phase: 'failed',
      reason: 'changed',
    })
  })
  uploads.retry('field', 'k1')
  await vi.waitFor(() => {
    expect(uploads.of('field')).toEqual([])
  })
  expect(send).toHaveBeenCalledTimes(2)
  // The place has it, so nobody takes it back from the server.
  uploads.dispose()
  expect(discard).not.toHaveBeenCalled()
})

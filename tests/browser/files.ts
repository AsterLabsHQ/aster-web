import type { Page, Route } from '@playwright/test'

type SavedFile = {
  id: string
  name: string
  size: number
  contentType: string
}
type Upload = {
  id: string
  state: string
  fileName: string
  sizeBytes: number
  partBytes: number
  expiresAt: string
  parts: { number: number; sizeBytes: number; sha256: string; etag: string }[]
}

const storage = 'https://files.test/'
const partBytes = 1000
const expiresAt = '2027-01-01T00:00:00Z'
const types = new Map([
  ['csv', 'text/csv'],
  ['png', 'image/png'],
  ['pdf', 'application/pdf'],
])

const picture =
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="teal"/></svg>'

// A server that opens uploads, and a storage of its own address that takes their parts.
export async function serveFiles(page: Page) {
  const state = {
    uploads: new Map<string, Upload>(),
    // How many parts reached the storage.
    parts: 0,
    // The storage takes the next parts when this ends.
    hold: undefined as Promise<void> | undefined,
    // Answers the next new upload with this error.
    refuse: undefined as { status: number; code: string } | undefined,
    // The storage loses the next parts.
    lose: 0,
    cancelled: [] as string[],
  }
  const headers = { 'access-control-allow-origin': '*' }
  const answer = (route: Route, upload: Upload, status = 200) => {
    const has = new Set(upload.parts.map(({ number }) => number))
    const count = Math.ceil(upload.sizeBytes / upload.partBytes)
    return route.fulfill({
      status,
      json:
        upload.state === 'uploading'
          ? {
              ...upload,
              missingParts: Array.from(
                { length: count },
                (_, index) => index + 1,
              ).filter((number) => !has.has(number)),
            }
          : { ...upload, parts: undefined },
    })
  }
  let count = 0
  function add(fileName: string, sizeBytes: number, phase: string) {
    count += 1
    const upload: Upload = {
      id: `9c4e5f60-7a8b-4c9d-8e0f-1a2b3c4d5e${String(count).padStart(2, '0')}`,
      state: phase,
      fileName,
      sizeBytes,
      partBytes,
      expiresAt,
      parts: [],
    }
    state.uploads.set(upload.id, upload)
    return upload
  }
  const uploadOf = (route: Route) =>
    state.uploads.get(
      /file-uploads\/([^/:?]+)/.exec(route.request().url())?.[1] ?? '',
    )
  const missing = (route: Route) =>
    route.fulfill({ status: 404, json: { code: 'upload_not_found' } })
  const base = '/open/v1/projects/apollo/file-uploads'
  await page.route(base, async (route) => {
    const { refuse } = state
    if (refuse) {
      state.refuse = undefined
      await route.fulfill({
        status: refuse.status,
        json: { code: refuse.code, message: '' },
      })
      return
    }
    const { fileName, sizeBytes } = route.request().postDataJSON() as {
      fileName: string
      sizeBytes: number
    }
    await answer(route, add(fileName, sizeBytes, 'uploading'), 202)
  })
  await page.route(base + '/*', async (route) => {
    const upload = uploadOf(route)
    if (!upload) return missing(route)
    if (route.request().method() === 'DELETE') {
      state.cancelled.push(upload.fileName)
      state.uploads.delete(upload.id)
      return route.fulfill({ status: 204 })
    }
    const { pathname } = new URL(route.request().url())
    if (pathname.endsWith(':sign-parts')) {
      const { parts } = route.request().postDataJSON() as {
        parts: { number: number; sha256: string }[]
      }
      return route.fulfill({
        json: {
          parts: parts.map(({ number, sha256 }) => ({
            number,
            upload: {
              url: `${storage}${upload.id}/${String(number)}/${sha256}`,
              headers: { 'x-amz-checksum-sha256': sha256 },
              expiresAt,
            },
          })),
        },
      })
    }
    if (pathname.endsWith(':complete')) {
      upload.state = 'verified'
      return answer(route, upload, 202)
    }
    return answer(route, upload)
  })
  await page.route(storage + '**', async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/shown/')) {
      await route.fulfill(
        pathname.endsWith('.png')
          ? { contentType: 'image/svg+xml', body: picture }
          : { contentType: 'text/html', body: '<h1>First page</h1>' },
      )
      return
    }
    await state.hold
    if (state.lose > 0) {
      state.lose -= 1
      await route.fulfill({ status: 500, headers })
      return
    }
    const [id = '', number, sha256 = ''] = new URL(request.url()).pathname
      .slice(1)
      .split('/')
    state.parts += 1
    const upload = state.uploads.get(id)
    const before = (Number(number) - 1) * partBytes
    upload?.parts.push({
      number: Number(number),
      // WebKit does not tell a test what is in the body of such a request.
      sizeBytes: Math.min(partBytes, upload.sizeBytes - before),
      sha256,
      etag: `"${sha256.slice(0, 8)}"`,
    })
    await route.fulfill({ status: 200, headers })
  })
  return {
    state,
    // One that is there from the start.
    keep: (name: string, size: number) => add(name, size, 'committed').id,
    // What the server tells about the files that a comment or a field names.
    filesOf: (ids: readonly string[]): SavedFile[] =>
      ids.flatMap((id) => {
        const upload = state.uploads.get(id)
        if (!upload) return []
        const { fileName: name, sizeBytes: size } = upload
        const ending = name.slice(name.lastIndexOf('.') + 1)
        const contentType = types.get(ending) ?? 'application/octet-stream'
        return [{ id, name, size, contentType }]
      }),
    downloadOf: (id: string) => {
      const name = state.uploads.get(id)?.fileName ?? ''
      return {
        attachment: { id },
        download: {
          url: new URL('/saved-file/' + id, page.url()).href,
          expiresAt,
        },
        // Only what a browser can show safely.
        ...(/\.(?:png|pdf)$/.test(name) && {
          preview: { url: `${storage}shown/${name}`, expiresAt },
        }),
      }
    },
    holdParts: () => {
      const release: (() => void)[] = []
      state.hold = new Promise((resolve) => release.push(resolve))
      return () => {
        state.hold = undefined
        release[0]?.()
      }
    },
  }
}
export type SavedFiles = Awaited<ReturnType<typeof serveFiles>>
export type { SavedFile }

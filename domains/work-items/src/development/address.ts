import type { DevelopmentKind } from './api'

const longestAddress = 2048
export const longestTitle = 300

// Without a name and a password, as the server takes it.
export const isAddress = (text: string) =>
  text.length <= longestAddress &&
  /^https?:\/\/[^\s/?#@"<>\\]+(?:[/?#][^\s"<>\\]*)?$/i.test(text)

// How the usual code hosts write their addresses. Each finds what names the thing itself.
const forms: readonly {
  readonly kind: DevelopmentKind
  readonly address: RegExp
  readonly title: (name: string, repository: string) => string
}[] = [
  {
    kind: 'pull_request',
    address:
      /([^/]+)(?:\/-)?\/(?:pull|pulls|pull-requests|pullrequest|merge_requests)\/(\d+)/,
    title: (name, repository) => `${repository} #${name}`,
  },
  {
    kind: 'commit',
    address: /([^/]+)(?:\/-)?\/commits?\/([0-9a-f]{7,64})/i,
    title: (name, repository) => `${repository} ${name.slice(0, 8)}`,
  },
  {
    kind: 'branch',
    address: /([^/]+)(?:\/-)?\/(?:tree|src\/branch|branch)\/(.+)$/,
    title: (name) => name,
  },
]

// What an address says about itself, so a person has less to fill in.
export function readAddress(text: string) {
  if (!isAddress(text)) return undefined
  const path = text.replace(/[?#].*$/, '').replace(/^https?:\/\/[^/]+/i, '')
  for (const { kind, address, title } of forms) {
    const [, repository = '', name = ''] = address.exec(path) ?? []
    if (name !== '')
      return {
        kind,
        title: title(name, repository)
          .replace(/%2f/gi, '/')
          .slice(0, longestTitle),
      }
  }
  return undefined
}

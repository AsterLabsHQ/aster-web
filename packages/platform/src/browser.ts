export function mount<Options, Root>(
  factory: (element: HTMLElement, options: Options) => Root,
  options: Options,
) {
  const root = document.getElementById('root')
  if (!root) throw new Error('ROOT_MISSING')
  return factory(root, options)
}

export function setLanguage(locale: 'en' | 'zh-CN') {
  document.documentElement.lang = locale
}

export function setTitle(title: string) {
  document.title = title
}

export function address() {
  const { pathname, search, hash } = location
  return { pathname, search, hash }
}

// Preserve numeric-looking opaque IDs and reject duplicate parameters.
export function parseSearch(raw: string): Record<string, unknown> {
  const values = new URLSearchParams(raw)
  const search = Object.fromEntries(values)
  return values.size === Object.keys(search).length ? search : { invalid: true }
}

export function clearParameters() {
  history.replaceState(null, '', location.origin + location.pathname)
}

// Marks one command, so that sending it twice has one effect.
export function newKey() {
  return crypto.randomUUID()
}

export function reload() {
  location.reload()
}

export function onPageHide(lock: () => void) {
  window.addEventListener('pagehide', lock)
}

// The browser can bring back a page that was hidden, without loading it again.
export function onPageRestore(verify: () => void) {
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) verify()
  })
}

// A link that differs only in its fragment does not load the page again.
export function onFragment(change: () => void) {
  window.addEventListener('hashchange', change)
}

export function fragmentValues(hash: string) {
  return [...new URLSearchParams(hash.slice(1))]
}

export function logFailure(code: 'badLink' | 'loadFailure' | 'failure') {
  console.error({ code })
}

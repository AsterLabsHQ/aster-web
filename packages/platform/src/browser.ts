import { focusManager, timeoutManager } from '@tanstack/react-query'
import type { CancellationSignal } from './resource-owner'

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

// Ctrl+K or ⌘K, wherever the focus is, unless something there has used the key itself.
// The keys do what the button that names them does, so not while a dialog covers it.
export function onSearchKeys(open: () => void) {
  function press(event: KeyboardEvent) {
    const { key, code, ctrlKey, metaKey, altKey, shiftKey } = event
    // A keyboard without Latin letters has it at the same place.
    const latin = /^[a-z]$/i.test(key)
    const right = latin ? key.toLowerCase() === 'k' : code === 'KeyK'
    if (
      !right ||
      ctrlKey === metaKey ||
      event.isComposing ||
      altKey ||
      shiftKey ||
      event.defaultPrevented
    )
      return
    // The browser would go to its own search.
    event.preventDefault()
    const button = document.querySelector('[aria-keyshortcuts~="Control+K"]')
    if (
      !button ||
      button.closest('[aria-hidden="true"]') ||
      button.closest('[inert]')
    )
      return
    if (!event.repeat) open()
  }
  window.addEventListener('keydown', press)
  return () => {
    window.removeEventListener('keydown', press)
  }
}

export function fragmentValues(hash: string) {
  return [...new URLSearchParams(hash.slice(1))]
}

export function logFailure(code: 'badLink' | 'loadFailure' | 'failure') {
  console.error({ code })
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

// Waits, unless somebody gives up meanwhile.
export function pause(ms: number, signal: CancellationSignal) {
  return new Promise<void>((resolve, reject) => {
    function stop() {
      timeoutManager.clearTimeout(timer)
      reject(new Error('ABORTED'))
    }
    const timer = timeoutManager.setTimeout(() => {
      signal.removeEventListener('abort', stop)
      resolve()
    }, ms)
    signal.addEventListener('abort', stop, { once: true })
  })
}

// The address answers with a file to save, so the page stays.
export function download(url: string) {
  location.assign(url)
}

// Share Query's visibility source and timer provider with session maintenance.
export const renewalHost = {
  visible: () => focusManager.isFocused(),
  onVisibility: (change: () => void) => focusManager.subscribe(change),
  onActivity(active: () => void) {
    const events = ['keydown', 'pointerdown', 'input', 'wheel']
    for (const event of events) window.addEventListener(event, active, true)
    return () => {
      for (const event of events)
        window.removeEventListener(event, active, true)
    }
  },
  after(ms: number, task: () => void) {
    const timer = timeoutManager.setTimeout(task, ms)
    return () => {
      timeoutManager.clearTimeout(timer)
    }
  },
  exclusive: (task: () => Promise<void>) =>
    navigator.locks.request('aster-member-renewal', task),
}

// The router supplies a root-relative address without transient drawer state.
export function copyLink(href: string) {
  return copyText(location.origin + href)
}

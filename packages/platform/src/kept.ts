// Small choices about how this browser shows the app. They hold nothing about
// the person or their work. The browser can refuse both calls, for example
// when somebody blocks the storage of sites. The choice then lasts for the page.
export function readKept(name: string) {
  try {
    return localStorage.getItem(name)
  } catch {
    return null
  }
}

export function keep(name: string, value: string) {
  try {
    localStorage.setItem(name, value)
  } catch {
    // Nothing is lost that the person cannot choose again.
  }
}

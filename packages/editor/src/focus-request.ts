// Each request moves the focus once, also when its editor goes away with a tab and comes
// back.
const answered = new WeakSet()

export function isOpen(request: object | undefined) {
  return request !== undefined && !answered.has(request)
}

export function answer(request: object | undefined) {
  if (request) answered.add(request)
}

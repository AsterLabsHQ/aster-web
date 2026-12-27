export function tableColumns<T>(
  title: T,
  status: T,
  fields: readonly T[],
  code: T,
) {
  return [title, status, ...fields, code]
}

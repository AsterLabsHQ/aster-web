// Nobody types it, but formulas and the public API show it.
export const keyOf = (
  prefix: 'field' | 'type' | 'workflow' | 'role' | 'form',
  id: string,
) => prefix + '_' + id.replaceAll('-', '').slice(-8)

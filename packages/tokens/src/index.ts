// Generated from generate.mjs
export const layoutClasses = ["gap-2","gap-4","gap-6","gap-8"] as const
export const colors = ["canvas","surface","ink","secondary","outline","brand","inverse","danger","veil"] as const
export type Color = (typeof colors)[number]
export type Density = "comfortable" | "compact"
export type Theme = 'light' | 'dark'
export function canvasColor(read:(property:string)=>string, color: Color): string {
  const value = read('--'+color).trim()
  if (!value) throw new Error('TOKEN_SCOPE')
  return value
}

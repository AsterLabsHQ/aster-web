import assert from 'node:assert/strict'
import { checkHost } from '../tooling/conflicts/host.mjs'
import { json } from '../tooling/run.mjs'

const inputs = new Map(),
  expected = []
function pair(file, ok, bad, id = 'ARCH-DOM') {
  const src = inputs.get(file) ?? 'export {}\n'
  const line = src.split('\n').length + 1
  const marks = [...bad.matchAll(/[~^]/g)]
  assert.ok(marks.length, bad)
  for (const [i, m] of marks.entries()) {
    const rule = m[0] === '~' ? 'ARCH-NETWORK' : id
    expected.push([file, rule, line, m.index - i + 2])
  }
  inputs.set(file, src + '{' + ok + '}\n{' + bad.replace(/[~^]/g, '') + '}\n')
}

const web = 'apps/web/src/cases.tsx',
  ui = 'packages/ui/src/cases.tsx'
const field = (props, attrs) =>
  `function field(C:(p:${props})=>null){return <C ${attrs}/>}`
const dom =
  '({kind:"input"}&Pick<HTMLInputElement,"value">)|({kind:"button"}&Pick<HTMLButtonElement,"disabled">)'
const custom = '{kind:"input",value:string}|' + dom.replace('input', 'other')
const direct = 'kind="input" ^value="ok"'
for (const attrs of [direct, '^{...{kind:"input",value:"ok"}}'])
  pair(ui, field(custom, attrs.replace('^', '')), field(dom, attrs))
const flag = (attrs) =>
  `function f(C:(p:{custom:true,value:string}|({custom:false}&Pick<HTMLInputElement,"value">))=>null){return <C ${attrs}/>}`
for (const attr of ['custom={true}', 'custom'])
  pair(ui, flag(attr + ' value="ok"'), flag('custom={false} ^value="ok"'))
const native = (ok, ...mutations) =>
  mutations.forEach((bad) => pair(web, ok, bad, 'ARCH-NETWORK'))
native(
  'const Form="form" as const; <Form id="save"/>',
  'const Form="form" as const; ^<Form action="/open/ping"/>',
  'const Form="form" as const; const url="/"; ^<Form action={url}/>',
)
native(
  'const A="div";const B=A; <B id="x"/>',
  'const A="button";const B=A; ^<B formAction="/"/>',
  'const A="form";^<A {...{action:"/"}}/>',
  'const A="div";^<A ref={null}/>',
)
native(
  'function f(A:"div"){return <A id="x"/>}',
  'function f(A:"form"|"button"){return ^<A id="x"/>}',
)
native(
  'const tags={Form:"form"} as const;<tags.Form id="x"/>',
  'const tags={Form:"form"} as const;^<tags.Form action="/"/>',
)
native(
  'function C(){return null};<C/>',
  'function C(){return null};^<C as="form"/>',
  'function C(){return null};^<C {...{asChild:true}}/>',
)

const safe =
  'function f(el:{focus():void,title:string}){el.focus();return el.title}'
for (const code of [
  'type F = { el:^HTMLElement }',
  'type F = (el:^HTMLElement)=>void',
  'const readTitle=(node:^HTMLElement)=>^node.ownerDocument.title',
  'function f(el:^HTMLElement){^el.animate([{opacity:0},{opacity:1}],250)}',
  'function f(el:^HTMLElement){^el.attributeStyleMap.set("width","32px")}',
  'function f(el:^SVGElement){^el.setPointerCapture(1)}',
  'function f(el:{current:^HTMLDialogElement}){^el.current.showModal()}',
  'function f(el:^CSSStyleSheet){^el.replaceSync("div{}")}',
  'function f<T extends ^Element>(el:T){return ^el.getRootNode()}',
  'type Focusable=Pick<^HTMLElement,"focus"|"blur">;function f(el:Focusable){^el.focus()}',
  'type Setter=Pick<^HTMLElement,"setAttribute">;function f(el:Setter){^el.setAttribute("style","color:red")}',
  'type Sheet=Pick<^CSSStyleSheet,"insertRule">;function f(s:Sheet){^s.insertRule("body{color:red}")}',
  'interface MyEl extends Pick<^HTMLElement,"scrollIntoView"> {} function f(el:MyEl){^el.scrollIntoView()}',
  'const f=(el:Pick<^HTMLFormElement,"requestSubmit">)=>^el.requestSubmit()',
  'const f=(el:Readonly<^HTMLFormElement>)=>^el.action',
  'const f=(el:Readonly<^HTMLElement>)=>^el.offsetWidth',
  'const f=(el:Partial<^HTMLElement>)=>^el.blur?.()',
  'const f=(el:Omit<^HTMLElement,"id">)=>^el["blur"]()',
  'const f=(el:Pick<^HTMLElement,"offsetTop">)=>{const {^offsetTop:y}=el; return y}',
  'const f=(cb:^HTMLElement["blur"])=>^cb()',
  'function f(C:(p:Pick<^HTMLElement,"lang">)=>null){return <C ^lang="en"/>}',
  'function f(C:(p:Pick<^HTMLElement,"lang">)=>null){return <C ^{...{lang:"en"}}/>}',
])
  pair(web, safe, code)
const domain = 'domains/identity/src/host.ts'
pair(domain, 'type T={title:string}', 'type T=^HTMLElement')
for (const code of [
  '<div ref={el=>{^el?.setAttribute("style","width:32px")}}/>',
  '<div ref={el=>{^el?.attributeStyleMap.set("width","32px")}}/>',
  '<div ref={el=>{^el?.animate([],100)}}/>',
  'function f(el:HTMLElement){^~el.style.color="red"}',
  'function f(el:HTMLElement){^~el.className="red"}',
  'function f(el:HTMLElement){^el.classList.add("red")}',
  'function f(el:HTMLElement){^el["classList"].add("red")}',
  'function f(el:HTMLElement){const {^classList}=el;^classList.add("red")}',
  'function f(el:HTMLElement){const {^style:s}=el;^~s.color="red"}',
  'function f(el:HTMLElement){^el.toggleAttribute("hidden")}',
  'function f(el:Pick<HTMLElement,"setAttributeNS">){^el.setAttributeNS(null,"style","top:0")}',
])
  pair(ui, '<div ref={el=>{el?.focus()}}/>', code)
const capture = [
  'setPointerCapture',
  'releasePointerCapture',
  'hasPointerCapture',
]
for (const method of capture)
  pair(
    ui,
    `function f(el:Element){el.${method}(1)}`,
    'function f(el:Element){^el.remove()}',
  )
for (const owner of ['grid', 'timeline']) {
  const file = 'packages/' + owner + '/src/'
  const refs = 'function f(el:HTMLElement,div:HTMLDivElement){return [el,div]}'
  for (const member of [
    'focus()',
    'clientHeight',
    'style',
    ...capture.map((method) => method + '(1)'),
  ])
    pair(
      file + 'refs.ts',
      refs,
      'function f(el:HTMLDivElement){return ^el.' + member + '}',
    )
  pair(file + 'refs.ts', refs, 'const value=~HTMLElement')
  pair(file + 'geometry.ts', refs, 'type T=^Element')
  pair(file + 'refs.worker.ts', safe, 'type T=^HTMLDivElement')
}
const px =
  'function px(value:number,min:number,max:number):string{const v=Math.max(min,Math.min(max,value));return `${String(v)}px`}'
for (const { file, variable, min, max } of json(
  'tooling/check-ui-policy/geometry.json',
)) {
  const call = (lo, hi) =>
    px +
    `function f(el:HTMLElement,x:number){^el.style.setProperty("${variable}",px(x,${lo},${hi}))}`
  const valid = call(min, max)
  const good = valid.replace('^', '')
  for (const bad of [
    call(min - 1, max),
    call(min, max + 1),
    call('x', max),
    valid.replace(variable, '--unknown'),
    valid.replace('}px', '}em'),
    valid.replace('Math.max(min,Math.min(max,value))', 'value'),
    valid.replace('String(v)', 'String(value)'),
    valid.replace('const v=', 'const {}=').replace('String(v)', 'String({})'),
    valid.replace('const v=', 'const other=value,v='),
    valid.replace('px(x,' + min + ',' + max + ')', '`${String(x)}px`'),
    valid.replace('))}', '),"important")}'),
    valid.replace('x:number', 'x:number,px:typeof String'),
  ])
    pair(file, good, bad, 'UI-GEOMETRY')
  pair(ui, safe, valid, 'UI-GEOMETRY')
}
const actual = checkHost([...inputs.keys()], inputs).map(
  ({ file, id, line, column }) => [file, id, line, column],
)
const byLocation = (a, b) => a.join().localeCompare(b.join())
assert.deepEqual(actual.sort(byLocation), expected.sort(byLocation))

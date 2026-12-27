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
pair(
  ui,
  'function f(el:HTMLElement){el.focus()}',
  'function f(el:HTMLElement){const r=^el.getBoundingClientRect();return ^r.left+^r.right}',
)
// One adapter saves a file that the server sent, the other sends and reads one.
pair(
  'packages/platform/src/save-file.ts',
  'function f(link:HTMLAnchorElement){link.download="a.csv";link.click()}',
  'function f(link:HTMLAnchorElement){^link.remove()}',
)
pair(
  'packages/platform/src/kept.ts',
  'function f(kept:Storage){return kept.getItem("a")}',
  'function f(kept:Storage){^kept.clear()}',
)
pair(
  'packages/transport/src/form.ts',
  'function f(form:FormData){form.append("a","b")}',
  'function f(form:FormData){^form.delete("a")}',
)
pair(
  'packages/transport/src/index.ts',
  'function f(answer:Response){return answer.blob()}',
  'function f(answer:Response){return ^answer.formData()}',
)
pair(
  web,
  'const saved="a.csv"',
  'function f(answer:^Response){return ^answer.blob()}',
)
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
const bulkWidth = 'packages/ui/src/bulk-width.ts'
const watch =
  'function watchWidth(element:HTMLElement,deliver:(n:number)=>void){function measure(){const rect=element.getBoundingClientRect();deliver(rect.width)} measure();const observer=new ResizeObserver(measure);observer.observe(element);return ()=>{observer.disconnect()}}'
inputs.set(bulkWidth, 'export ' + watch + '\n')
pair(
  bulkWidth,
  'function f(el:HTMLSpanElement){watchWidth(el,()=>{})}',
  'function f(el:HTMLDivElement,observer:ResizeObserver){const r=^el.getBoundingClientRect();^r.width;^observer.observe(el);^observer.disconnect()}',
)
const edge = 'packages/ui/src/edge-scroll.ts'
const messageSize = 'packages/ui/src/agent-log-size.ts'
const watchMessages =
  'export function watchMessages(){const listeners=new Map<Element,()=>void>();function measure(entries:ResizeObserverEntry[]){for(const entry of entries)listeners.get(entry.target)?.()}const observer=new ResizeObserver(measure);return function watch(element:HTMLElement,listener:()=>void){listeners.set(element,listener);observer.observe(element);listener();return ()=>{listeners.delete(element);observer.unobserve(element)}}}'
inputs.set(messageSize, watchMessages + '\n')
pair(
  messageSize,
  'const watch=watchMessages()',
  'function other(entry:ResizeObserverEntry,observer:ResizeObserver,element:HTMLElement){void ^entry.target;^observer.observe(element);^observer.unobserve(element)}',
)
const paneFocus = 'packages/ui/src/pane-focus.ts'
const markPane =
  'function markPaneFocus(element:HTMLElement|null,focused:boolean){^element?.toggleAttribute("data-pane-focused",focused)}'
inputs.set(paneFocus, 'export ' + markPane.replace('^', '') + '\n')
pair(ui, safe, markPane)
const panelFocus = 'packages/ui/src/panel-focus.ts'
const watchPanel =
  'function watchPanel(panel:HTMLElement,focused:HTMLElement,restore:()=>void){const doc=^panel.ownerDocument;function recover(){if(!^focused.isConnected && ^doc.activeElement===^doc.body)restore()}const observer=new ~MutationObserver(recover);^observer.observe(panel,{childList:true,subtree:true});recover();return ()=>{^observer.disconnect();recover()}}'
const focusInside =
  'function usePanelFocus(other:HTMLElement){function enter(e:{currentTarget:HTMLElement,target:HTMLElement}){if(!^e.currentTarget.contains(e.target))return}}'
inputs.set(
  panelFocus,
  [watchPanel, focusInside, ''].join('\n').replace(/[~^]/g, ''),
)
pair(
  panelFocus,
  'function run(el:HTMLElement){return watchPanel(el,el,()=>{})}',
  watchPanel.replace('watchPanel', 'other'),
)
for (const bad of [
  focusInside.replace('usePanelFocus', 'otherHook'),
  focusInside.replace('enter', 'leave'),
  focusInside.replace('e.currentTarget', 'other'),
  focusInside.replace('e.target', 'other'),
])
  pair(panelFocus, 'function run(el:HTMLElement){usePanelFocus(el)}', bad)
const sidebar = 'packages/ui/src/sidebar.tsx'
inputs.set(sidebar, "import {followLink} from './nav-target'\n")
const revealCurrent =
  "function reveal(link:HTMLAnchorElement|null){^link?.scrollIntoView({block:'nearest',behavior:'instant'})}function SidebarItem(current:boolean,item){return <a href={item.href} onClick={followLink(item,null)} ref={current?reveal:undefined}/>}"
for (const bad of [
  'function Sidebar(){function update(event:{currentTarget:HTMLDivElement}){Boolean(^event.currentTarget.scrollTop>0)}return <div data-sidebar-scroll="" onScrollCapture={update}/>}',
  revealCurrent.replace("'instant'", "'smooth'"),
  revealCurrent.replace('SidebarItem', 'Other'),
  revealCurrent.replace(
    '(current:boolean,',
    '(current:boolean,reveal:unknown,',
  ),
])
  pair(sidebar, revealCurrent.replace('^', ''), bad)
const sections = 'packages/ui/src/page-sections.tsx'
inputs.set(sections, "import {followLink} from './nav-target'\n")
pair(
  sections,
  revealCurrent.replace('SidebarItem', 'SectionLink').replace('^', ''),
  revealCurrent,
)
const header = 'packages/ui/src/page-header.tsx'
const revealTab =
  "function PageHeader(other:{target:Element}){function revealTab(event:{target:Element,currentTarget:Element}){^event.target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})}return <div data-header-tabs='' onFocus={revealTab}/>}"
for (const bad of [
  revealTab.replace('^event.', '^other.'),
  revealTab.replace('^event.target', '^event.currentTarget'),
  revealTab.replace("inline:'nearest'", "inline:'center'"),
  revealTab.replace("'instant'", "'smooth'"),
])
  pair(header, revealTab.replace('^', ''), bad)
const flow = 'packages/ui/src/node-flow-parts.tsx'
inputs.set(
  flow,
  "import {useRef} from 'react';import {ScrollArea as S} from '@base-ui/react/scroll-area'\n",
)
const reveal =
  'function FlowFrame(){const viewport=useRef<HTMLDivElement>(null);function reveal(tab:HTMLButtonElement){const view=viewport.current;if(!view)return;const item=^tab.getBoundingClientRect();const frame=^view.getBoundingClientRect();^view.scrollBy(Math.round((^item.left+^item.right-^frame.left-^frame.right)/2),0)}return <S.Viewport ref={viewport}/>}'
const centered = reveal.replaceAll('^', '')
for (const bad of [
  reveal.replace('S.Viewport', 'S.Root'),
  reveal.replace('FlowFrame()', 'FlowFrame(S:unknown)'),
  reveal.replace('return <S.', '<div ref={viewport}/>;return <S.'),
  reveal.replace('view.scrollBy', 'tab.scrollBy'),
  reveal.replace('view.getBoundingClientRect', 'tab.getBoundingClientRect'),
  reveal.replace(',0)', ',1)'),
  reveal.replace('item.left', 'item.top'),
  reveal.replace('frame.right', 'frame.width'),
  reveal.replace('/2', '/3'),
  reveal.replace('Math.round', 'Math.floor'),
  reveal.replace('FlowFrame()', 'FlowFrame(Math:unknown)'),
])
  pair(flow, centered, bad)
const boardParts = 'packages/ui/src/board-frame.tsx'
inputs.set(
  boardParts,
  'export {}\nfunction titleClipped(element:Element){return element.scrollHeight>element.clientHeight}\n',
)
pair(
  boardParts,
  safe,
  'function other(element:Element){return ^element.scrollHeight>^element.clientHeight}',
)
pair(
  boardParts,
  safe,
  'function titleClipped(el:Element,other:Element){return ^el.scrollHeight>^other.clientHeight}',
)
const reorder = 'packages/ui/src/reorder-list/geometry.ts'
const listGeometry =
  'function rowHeight(row:HTMLElement){return row.offsetHeight} function scrollList(view:HTMLElement,dy:number,other:HTMLElement){if(dy!==0)view.scrollBy(0,dy);return {top:view.scrollTop,height:view.clientHeight}}'
inputs.set(reorder, 'export {}\n' + listGeometry + '\n')
pair(
  reorder,
  safe,
  'function other(el:HTMLElement){^el.scrollBy(0,1);return ^el.scrollTop+^el.clientHeight+^el.offsetHeight}',
)
const boardDrag = 'packages/ui/src/board-drag.ts'
const touchListener =
  'function listen(card:HTMLElement,dragging:()=>boolean){function move(e:TouchEvent){if(dragging())e.preventDefault()}card.addEventListener("touchmove",move,{passive:false});return ()=>{card.removeEventListener("touchmove",move)}}'
inputs.set(boardDrag, 'export {}\n' + touchListener + '\n')
pair(boardDrag, safe, 'function other(e:TouchEvent){^e.preventDefault()}')
pair(ui, safe, touchListener.replace(/(e\.preventDefault|card\.)/g, '^$1'))
const copy = 'packages/ui/src/grid-clipboard.ts'
const position =
  'function position(view:HTMLElement,other:HTMLElement){const rect=view.getBoundingClientRect();return [rect.left,rect.top]}'
const listener =
  'function listen(table:HTMLTableElement){const doc=table.ownerDocument;function copy(e:ClipboardEvent){if(doc.activeElement!==table)return;const data=e.clipboardData;if(!data)return;if(e.type==="paste"&&data.types.includes("text/plain"))data.getData("text/plain");e.preventDefault();data.setData("text/plain","");data.setData("text/html","");data.setData("application/x-aster-cells+json","")}doc.addEventListener("copy",copy);doc.addEventListener("cut",copy);doc.addEventListener("paste",copy);return ()=>{doc.removeEventListener("copy",copy);doc.removeEventListener("cut",copy);doc.removeEventListener("paste",copy)}}'
inputs.set(edge, 'export {}\n' + position + '\n')
inputs.set(copy, 'export {}\n' + listener + '\n')
for (const bad of [
  'function other(view:HTMLElement){^view.getBoundingClientRect()}',
  'function f(rect:DOMRect){return ^rect.left}',
  'function f(el:HTMLElement){^el["getBoundingClientRect"]()}',
])
  pair(edge, safe, bad)
for (const bad of [
  'function f(el:HTMLTableElement){return ^el.ownerDocument}',
  'function f(doc:Document){return ^doc.activeElement}',
  'function f(doc:Document){^doc.addEventListener("copy",()=>{})}',
  'function f(e:ClipboardEvent){^e.preventDefault();return ^e.clipboardData}',
  'function f(data:DataTransfer){^data.setData("text/plain","");^data.getData("text/plain")}',
])
  pair(copy, safe, bad)
pair(ui, safe, 'function f(el:HTMLElement){^el.getBoundingClientRect()}')
pair(ui, safe, 'function f(e:ClipboardEvent){return ^e.clipboardData}')
for (const method of capture)
  pair(
    ui,
    `function f(el:Element){el.${method}(1)}`,
    'function f(el:Element){^el.remove()}',
  )
const panBridge = 'packages/ui/src/pan-bridge.ts'
const panOk =
  'function attach(el:HTMLElement,strip:HTMLElement){function delta(e:{deltaX:number,deltaY:number,deltaMode:number,ctrlKey:boolean,metaKey:boolean,shiftKey:boolean}){return e.ctrlKey||e.metaKey?0:e.shiftKey?e.deltaY:e.deltaX+e.deltaMode}function h(e:WheelEvent){strip.scrollLeft+=delta(e)}el.addEventListener("wheel",h,{passive:true});return ()=>{el.removeEventListener("wheel",h)}}'
function panBad(bad) {
  const src = inputs.get(panBridge) ?? 'export {}\n{' + panOk + '}\n'
  const line = src.split('\n').length
  const marks = [...bad.matchAll(/[~^]/g)]
  assert.ok(marks.length, bad)
  for (const [i, m] of marks.entries()) {
    const rule = m[0] === '~' ? 'ARCH-NETWORK' : 'ARCH-DOM'
    expected.push([panBridge, rule, line, m.index - i + 2])
  }
  inputs.set(panBridge, src + '{' + bad.replace(/[~^]/g, '') + '}\n')
}
for (const bad of [
  panOk
    .replace('el.remove', 'if(el===strip)el.remove')
    .replace(
      /strip\.scrollLeft|el\.addEventListener|el\.removeEventListener/g,
      '^~$&',
    ),
  'function f(e:WheelEvent){return [^e.ctrlKey,^e.metaKey,^e.shiftKey,^e.deltaY,^e.deltaX,^e.deltaMode]}',
  // Receiver aliases & parameter reassignment
  'function f(el:HTMLElement,strip:HTMLElement){const s=el;function h(e:WheelEvent){^~strip.scrollLeft+=1}^~s.addEventListener("wheel",h,{passive:true});return ()=>{^~s.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){const t=strip;function h(e:WheelEvent){^~t.scrollLeft+=1}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){strip=el;function h(e:WheelEvent){^~strip.scrollLeft+=1}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  // Literal and computed bracket keys
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){^~strip.scrollLeft+=1}^~el["addEventListener"]("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){^~strip["scrollLeft"]+=1}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){const k="scrollLeft" as const;function h(e:WheelEvent){^~strip[k]+=1}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){const k="addEventListener" as const;function h(e:WheelEvent){^~strip.scrollLeft+=1}^~el[k]("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  // ++ and other update/assignment forms
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){void e;^~strip.scrollLeft++}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){void e;++^~strip.scrollLeft}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(strip:HTMLElement){^~strip["scrollLeft"]++}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){void e;^~strip.scrollLeft=0}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){^~strip.scrollLeft-=1}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  // Destructuring
  'function f(strip:HTMLElement){const {^~scrollLeft}=strip;return scrollLeft}',
  'function f(el:HTMLElement){const {^~addEventListener}=el;return addEventListener}',
  'function f({el}:{el:HTMLElement},strip:HTMLElement){function h(e:WheelEvent){^~strip.scrollLeft+=1}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  // Reads outside the increment
  'function f(strip:HTMLElement){return ^~strip.scrollLeft}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){const x=^~strip.scrollLeft+=1;return x}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){const x=^~strip.scrollLeft;^~strip.scrollLeft+=1+x}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  // Writes to elements other than strip or outside handler
  'function f(el:HTMLElement,strip:HTMLElement){void strip;function h(e:WheelEvent){^~el.scrollLeft+=1}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){void e}^~strip.scrollLeft+=10;^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(strip:HTMLElement){^~strip.scrollLeft+=10}',
  'function f(strip:HTMLElement){^~strip.scrollTop+=10}',
  'function f(strip:HTMLElement){^~strip.scrollTop=0}',
  // Mismatched or missing removeEventListener
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){^~strip.scrollLeft+=1}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("scroll",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){^~strip.scrollLeft+=1}function h2(){}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~el.removeEventListener("wheel",h2)}}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){^~strip.scrollLeft+=1}^~el.addEventListener("wheel",h,{passive:true});return ()=>{^~strip.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){^~strip.scrollLeft+=1}^~el.addEventListener("wheel",h,{passive:true})}',
  // Non-passive, capture, extra, or non-literal options and non-wheel events
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){^~strip.scrollLeft+=1}^~el.addEventListener("wheel",h,{passive:false});return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){^~strip.scrollLeft+=1}^~el.addEventListener("wheel",h);return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){const o={passive:true};function h(e:WheelEvent){^~strip.scrollLeft+=1}^~el.addEventListener("wheel",h,o);return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){^~strip.scrollLeft+=1}^~el.addEventListener("wheel",h,{passive:true,capture:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){^~strip.scrollLeft+=1}^~el.addEventListener("wheel",h,{passive:true,once:true});return ()=>{^~el.removeEventListener("wheel",h)}}',
  'function f(el:HTMLElement){^~el.addEventListener("scroll",()=>{},{passive:true})}',
  'function f(el:HTMLElement){^~el.addEventListener("click",()=>{},{passive:true})}',
  'function f(el:HTMLElement){const ev="wheel";^~el.addEventListener(ev,()=>{},{passive:true})}',
  // event.target, preventDefault, and broad DOM access
  'function f(e:WheelEvent,strip:HTMLElement){return ^~e.target===strip}',
  'function f(e:WheelEvent){const {^~target}=e;return target}',
  'function f(e:WheelEvent){^~e.preventDefault()}',
  'function f(el:HTMLElement){return ^el.clientWidth}',
  'function f(el:HTMLElement){return ^el.querySelector("div")}',
  'function f(el:HTMLElement){^~el.style.color="red"}',
  'function f(el:HTMLElement){^el.focus()}',
])
  panBad(bad)
pair(
  ui,
  '<div ref={el=>{el?.focus()}}/>',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:WheelEvent){^~strip.scrollLeft+=^e.deltaX}^el.addEventListener("wheel",h,{passive:true});^el.removeEventListener("wheel",h)}',
)
pair(
  'packages/timeline/src/other.ts',
  'function f(el:HTMLElement){return el}',
  'function f(el:HTMLElement,strip:HTMLElement){function h(e:^WheelEvent){^~strip.scrollLeft+=^e.deltaX}^el.addEventListener("wheel",h,{passive:true});^el.removeEventListener("wheel",h)}',
)
const motionFile = 'packages/ui/src/motion.ts'
const motionSubOk =
  'function sub(h:()=>void){const q=window.matchMedia("(prefers-reduced-motion: reduce)");q.addEventListener("change",h);return ()=>{q.removeEventListener("change",h)}}'
const motionSnapOk =
  'function snap(){return window.matchMedia("(prefers-reduced-motion: reduce)").matches}'
function motionBad(bad) {
  const src =
    inputs.get(motionFile) ??
    'export {}\n{' + motionSubOk + '}\n{' + motionSnapOk + '}\n'
  const line = src.split('\n').length
  const marks = [...bad.matchAll(/[~^]/g)]
  assert.ok(marks.length, bad)
  for (const [i, m] of marks.entries()) {
    const rule = m[0] === '~' ? 'ARCH-NETWORK' : 'ARCH-DOM'
    expected.push([motionFile, rule, line, m.index - i + 2])
  }
  inputs.set(motionFile, src + '{' + bad.replace(/[~^]/g, '') + '}\n')
}
for (const bad of [
  // Non-literal or different query
  'function f(){const s="(prefers-reduced-motion: reduce)";return ^~window.matchMedia(s).matches}',
  'function f(s:string){return ^~window.matchMedia(s).matches}',
  'function f(){return ^~window.matchMedia(`(prefers-reduced-motion: reduce)`).matches}',
  'function f(){return ^~window.matchMedia("(prefers-color-scheme: dark)").matches}',
  'function f(){return ^~window.matchMedia("(prefers-reduced-motion: no-preference)").matches}',
  'function f(){return ^~window.matchMedia("(hover: hover)").matches}',
  'function f(h:()=>void){const q=^~window.matchMedia("(prefers-color-scheme: dark)");^~q.addEventListener("change",h);^~q.removeEventListener("change",h)}',
  // Unpaired add or mismatched remove
  'function f(h:()=>void){const q=^~window.matchMedia("(prefers-reduced-motion: reduce)");^~q.addEventListener("change",h)}',
  'function f(h:()=>void){const q=^~window.matchMedia("(prefers-reduced-motion: reduce)");^~q.removeEventListener("change",h)}',
  'function f(h:()=>void,h2:()=>void){const q=^~window.matchMedia("(prefers-reduced-motion: reduce)");^~q.addEventListener("change",h);^~q.removeEventListener("change",h2)}',
  'function f(){const q=^~window.matchMedia("(prefers-reduced-motion: reduce)");function h(){^~q.removeEventListener("change",h)}^~q.addEventListener("change",h)}',
  // Different event type, extra options, deprecated listener API, or aliasing
  'function f(h:()=>void){const q=^~window.matchMedia("(prefers-reduced-motion: reduce)");^~q.addEventListener("click",h);^~q.removeEventListener("click",h)}',
  'function f(h:()=>void){const q=^~window.matchMedia("(prefers-reduced-motion: reduce)");^~q.addEventListener("change",h);^~q.removeEventListener("click",h)}',
  'function f(h:()=>void){const ev="change";const q=^~window.matchMedia("(prefers-reduced-motion: reduce)");^~q.addEventListener(ev,h);^~q.removeEventListener(ev,h)}',
  'function f(h:()=>void){const q=^~window.matchMedia("(prefers-reduced-motion: reduce)");^~q.addEventListener("change",h,{once:true});^~q.removeEventListener("change",h)}',
  'function f(h:()=>void){const q=^~window.matchMedia("(prefers-reduced-motion: reduce)");const a=q;^~a.addEventListener("change",h);^~q.removeEventListener("change",h)}',
  'function f(h:()=>void){let q=^~window.matchMedia("(prefers-reduced-motion: reduce)");^~q.addEventListener("change",h);^~q.removeEventListener("change",h)}',
  'function f(){return ^~window["matchMedia"]("(prefers-reduced-motion: reduce)").matches}',
  'function f(){const {^~matches}=^~window.matchMedia("(prefers-reduced-motion: reduce)");return matches}',
  'function f(h:(e:MediaQueryListEvent)=>void){const q=^~window.matchMedia("(prefers-reduced-motion: reduce)");^~q.addListener(h)}',
])
  motionBad(bad)
// Another file calling matchMedia
pair(
  ui,
  '<div ref={el=>{el?.focus()}}/>',
  'function f(h:()=>void){const q=^~window.matchMedia("(prefers-reduced-motion: reduce)");^q.addEventListener("change",h);^q.removeEventListener("change",h);return ^q.matches}',
)
pair(
  'packages/timeline/src/other.ts',
  'function f(el:HTMLElement){return el}',
  'function f(){return ^~window.matchMedia("(prefers-reduced-motion: reduce)").matches}',
)
pair(
  'packages/grid/src/paste-job.ts',
  'function f(w:Worker){w.addEventListener("message",(event:MessageEvent)=>w.postMessage(event.data));w.terminate()}',
  'function f(w:Worker,event:MessageEvent){return [^w.onerror,^event.origin]}',
)
pair(
  'packages/grid/src/worker/entry.ts',
  'function f(event:MessageEvent){return event.data}',
  'function f(event:MessageEvent){return ^event.source}',
)
pair(
  'packages/ui/src/choice-search.ts',
  'function f(){const c=new AbortController();c.abort();return c.signal}',
  'function f(c:AbortController){return ^c.signal.reason}',
)
pair(
  'packages/grid/src/grid.tsx',
  'function f(){return true}',
  'function f(c:^AbortController){^c.abort()}',
)
pair(
  'packages/ui/src/date-range-picker.tsx',
  'function f(node:HTMLElement, child:HTMLElement){return node.contains(child)}',
  'function f(node:HTMLElement){return ^node.parentNode}',
)
for (const name of ['days', 'field', 'presets'])
  pair(
    `packages/ui/src/date-range-${name}.tsx`,
    'function f(node:HTMLElement){node.focus()}',
    'function f(node:HTMLElement,child:HTMLElement){return ^node.contains(child)}',
  )
pair(
  'packages/ui/src/grid-picker.tsx',
  'function f(node:HTMLElement){node.focus()}',
  'function f(node:HTMLElement,child:HTMLElement){return ^node.contains(child)}',
)
pair(
  'packages/grid/src/window.ts',
  'function f(node:HTMLElement){return node.offsetHeight}',
  'function f(node:HTMLElement){return ^node.offsetWidth}',
)
pair(
  'packages/ui/src/field.tsx',
  "function f(node:HTMLElement){return node.matches(':focus-within')}",
  "function f(node:HTMLElement){return ^node.closest(':focus-within')}",
)
const editorSelector =
  'input:not([type="hidden"]):enabled, textarea:enabled, button:enabled'
const focusSample = `function Field(el:HTMLDivElement){const editor={current:el};<div ref={editor}/>;return editor.current.querySelector('${editorSelector}')}`
pair(
  'packages/ui/src/field.tsx',
  focusSample,
  focusSample.replace('editor.current.querySelector', '^el.querySelector'),
)
pair(
  'packages/ui/src/field.tsx',
  focusSample,
  focusSample
    .replace(editorSelector, '*')
    .replace('editor.current', '^editor.current'),
)
const changeSample =
  'function change(value:string){};<textarea onChange={(e:{currentTarget:HTMLTextAreaElement})=>change(e.currentTarget.value)}/>'
pair(
  'packages/ui/src/textarea.tsx',
  changeSample,
  'function f(e:{currentTarget:HTMLTextAreaElement}){return ^e.currentTarget.value}',
)
pair(
  'packages/ui/src/textarea.tsx',
  changeSample,
  changeSample.replace(
    'change(e.currentTarget.value)',
    '~^e.currentTarget.value++',
  ),
)
const composerDom = 'packages/editor/src/dom.ts'
const composerDomOk =
  "function f(el:HTMLElement,e:DragEvent){return [el.closest('p'),el.querySelectorAll('tr'),el.textContent,el.getAttribute('a'),e.dataTransfer?.types,e.dataTransfer?.files]}"
for (const bad of [
  'function f(el:HTMLElement){return ^el.innerText}',
  'function f(el:HTMLElement){^el.focus()}',
  'function f(el:HTMLElement){^el.setAttribute("a","b")}',
  'function f(e:DragEvent){return ^e.dataTransfer?.items}',
])
  pair(composerDom, composerDomOk, bad)
const files = 'packages/ui/src/file-transfer.ts'
const filesOk =
  'function f(el:HTMLInputElement,data:DataTransfer){return [el.files,data.files,data.types]}'
for (const bad of [
  'function f(el:HTMLInputElement){^el.click()}',
  'function f(file:File){return ^file.arrayBuffer()}',
  'function f(data:DataTransfer){return ^data.items}',
])
  pair(files, filesOk, bad)
pair(
  'packages/ui/src/file-input.tsx',
  'function f(el:HTMLInputElement){el.click()}',
  'function f(el:HTMLInputElement){return ^el.files}',
)
const composerParts = 'packages/ui/src/composer-parts.tsx'
const composerPartsOk =
  "function f(el:HTMLElement){el.scrollIntoView({block:'nearest'});return el.contains(el.ownerDocument.activeElement)}"
for (const bad of [
  'function f(el:HTMLElement){^el.focus()}',
  'function f(el:HTMLElement){^el.scrollTo(0,0)}',
  'function f(el:HTMLElement){return ^el.textContent}',
])
  pair(composerParts, composerPartsOk, bad)
const gridEditor = 'packages/ui/src/grid-editor.tsx'
pair(
  gridEditor,
  'function f(el:HTMLInputElement){el.focus({preventScroll:true});return el.value}',
  'function f(el:HTMLInputElement){^el.select();return ^el.ownerDocument}',
)
const inputFocus = 'packages/ui/src/input-focus.ts'
const inputFocusOk =
  'function f(el:HTMLInputElement,e:KeyboardEvent){el.select();return e.isComposing && el.ownerDocument.activeElement === el && el.contains(el.ownerDocument.activeElement)}'
for (const bad of [
  'function f(el:HTMLInputElement){^el.setSelectionRange(0,1)}',
  'function f(el:HTMLInputElement){^el.blur()}',
  'function f(el:HTMLInputElement){^el.focus()}',
  'function f(el:HTMLInputElement){return ^el.value}',
  'function f(el:HTMLInputElement){return ^el.defaultValue}',
  'function f(el:HTMLInputElement){return ^el.ownerDocument.title}',
  'function f(root:ShadowRoot){return ^root.activeElement}',
  'function f(el:HTMLInputElement){^el.setPointerCapture(1)}',
  'function f(e:KeyboardEvent){return ^e.key}',
  'function f(e:KeyboardEvent){^e.preventDefault()}',
  'function f(c:AbortController){^c.abort()}',
])
  pair(inputFocus, inputFocusOk, bad)
pair(
  inputFocus,
  'function f(el:HTMLElement){return el.ownerDocument.activeElement===el}',
  'function f(node:Node){return [^node.ownerDocument,^node.parentNode]}',
)
for (const bad of [
  'function f(el:HTMLInputElement){^el.select()}',
  'function f(e:KeyboardEvent){return ^e.isComposing}',
  'function f(el:HTMLInputElement){return ^el.ownerDocument}',
  'function f(node:Node){return ^node.ownerDocument}',
  'function f(doc:Document){return ^doc.activeElement}',
])
  pair(ui, '<div ref={el=>{el?.focus()}}/>', bad)
pair(
  'packages/grid/src/refs.ts',
  'function f(el:HTMLElement,div:HTMLDivElement){return [el,div]}',
  'function f(e:^KeyboardEvent){return ^e.isComposing}',
)
pair(
  'packages/grid/src/refs.ts',
  'function f(el:HTMLElement,div:HTMLDivElement){return [el,div]}',
  'function f(el:^HTMLInputElement){^el.select()}',
)
for (const owner of ['grid', 'timeline', 'board', 'calendar']) {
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

function rejectedGridAccess(file, marked) {
  const code = 'export {}\n' + marked.replaceAll('^', '')
  const issues = checkHost([file], new Map([[file, code]]))
  assert.deepEqual(
    issues.map(({ id, line, column }) => [id, line, column]),
    [...marked.matchAll(/\^/g)].map((m, i) => ['ARCH-DOM', 2, m.index - i + 1]),
    code,
  )
}
for (const mutation of [
  markPane.replace('markPaneFocus', 'other'),
  markPane.replace('data-pane-focused', 'hidden'),
  markPane.replace('HTMLElement', 'HTMLButtonElement'),
  markPane.replace(',focused)', ',true)'),
  'const element=null as HTMLElement|null;' +
    markPane.replace('element:', 'pane:'),
  'const focused=false;' + markPane.replace('focused:', 'state:'),
])
  rejectedGridAccess(paneFocus, mutation)
const markedWatch = watchMessages
  .replace(/entry.target|observer.unobserve|observer.observe/g, '^$&')
  .replace('watchMessages()', 'watchMessages(other:HTMLElement)')
for (const mutation of [
  markedWatch.replace('unobserve(element)', 'unobserve(other)'),
  markedWatch.replace('delete(element)', 'has(element)'),
  markedWatch.replace('delete(element)', 'delete(other)'),
  markedWatch.replace('set(element,listener)', 'set(element,()=>{})'),
  markedWatch.replace('new Map', 'new WeakMap'),
])
  rejectedGridAccess(messageSize, mutation)
rejectedGridAccess(
  reorder,
  listGeometry
    .replace('view.scrollBy(0,dy)', '^view.scrollBy(dy,0)')
    .replace('view.scrollTop', '^other.scrollTop')
    .replace('view.clientHeight', '^other.clientHeight')
    .replace('row.offsetHeight', '^row.offsetWidth'),
)
rejectedGridAccess(
  edge,
  position.replace('rect.top', '^rect.width,^other.getBoundingClientRect()'),
)
rejectedGridAccess(
  copy,
  listener.replace(
    'data.setData("text/html","")',
    '^data.setData("text/other","");^data.getData("text/other")',
  ),
)
const deniedTouch = touchListener.replace(/(e\.preventDefault|card\.)/g, '^$1')
for (const mutation of [
  deniedTouch.replace('if(dragging())', ''),
  deniedTouch.replace('if(dragging())', 'if(!dragging())'),
  deniedTouch.replace('"touchmove"', '"touchstart"'),
  deniedTouch.replace('passive:false', 'passive:true'),
  deniedTouch.replace('passive:false', 'passive:false,capture:true'),
  deniedTouch.replace(
    'return ()=>{^card',
    'const alias=card;return ()=>{^alias',
  ),
  deniedTouch.replace(
    'removeEventListener("touchmove",move)',
    'removeEventListener("touchmove",()=>{})',
  ),
])
  rejectedGridAccess(boardDrag, mutation)
const deniedListener = listener.replace(
  /(table\.ownerDocument|doc\.|e\.preventDefault|e\.clipboardData|e\.type|data\.types|data\.getData|data\.setData)/g,
  '^$1',
)
for (const mutation of [
  deniedListener.replace('"copy",copy', '"paste",copy'),
  deniedListener.replace('"cut",copy', '"drag",copy'),
  deniedListener.replace(
    'removeEventListener("paste",copy)',
    'removeEventListener("cut",copy)',
  ),
  deniedListener.replace('!==table', '===table'),
  deniedListener
    .replace('return ()=>{^doc', 'const alias=copy;return ()=>{^doc')
    .replace(
      'removeEventListener("copy",copy)',
      'removeEventListener("copy",alias)',
    ),
  deniedListener.replace(
    'return ()=>{^doc',
    'const alias=doc;return ()=>{^alias',
  ),
])
  rejectedGridAccess(copy, mutation)

// Also verify standalone bridge cases that would affect per-file bridge uniqueness.
for (const [code, rules] of [
  [
    panOk.replace(
      'strip.scrollLeft',
      'if(e.target===strip)return;strip.scrollLeft',
    ),
    ['ARCH-DOM', 'ARCH-NETWORK'],
  ],
  [
    panOk.replace('strip.scrollLeft', 'e.preventDefault();strip.scrollLeft'),
    ['ARCH-DOM', 'ARCH-NETWORK'],
  ],
  [
    `export {}\n${panOk}\n${panOk.replace('attach', 'attach2')}\n`,
    [
      'ARCH-DOM',
      'ARCH-DOM',
      'ARCH-DOM',
      'ARCH-DOM',
      'ARCH-DOM',
      'ARCH-DOM',
      'ARCH-NETWORK',
      'ARCH-NETWORK',
      'ARCH-NETWORK',
      'ARCH-NETWORK',
      'ARCH-NETWORK',
      'ARCH-NETWORK',
    ],
  ],
]) {
  const found = checkHost([panBridge], new Map([[panBridge, code]]))
    .map((item) => item.id)
    .sort()
  assert.deepEqual(found, rules)
}

for (const [code, rules] of [
  [
    `export {}\n${motionSubOk}\n${motionSubOk.replace('sub', 'sub2')}\n`,
    [
      'ARCH-DOM',
      'ARCH-DOM',
      'ARCH-DOM',
      'ARCH-DOM',
      'ARCH-DOM',
      'ARCH-DOM',
      'ARCH-NETWORK',
      'ARCH-NETWORK',
      'ARCH-NETWORK',
      'ARCH-NETWORK',
      'ARCH-NETWORK',
      'ARCH-NETWORK',
    ],
  ],
  [
    `export {}\n${motionSnapOk}\n${motionSnapOk.replace('snap', 'snap2')}\n`,
    ['ARCH-DOM', 'ARCH-DOM', 'ARCH-NETWORK', 'ARCH-NETWORK'],
  ],
]) {
  const found = checkHost([motionFile], new Map([[motionFile, code]]))
    .map((item) => item.id)
    .sort()
  assert.deepEqual(found, rules)
}

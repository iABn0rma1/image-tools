import type { Field, Options, Tool } from '../kit/types'
import { Friendly } from '../kit/types'
import { el, stem } from '../kit/dom'
import { bytes, MIME, open, sniff, write } from '../engine/image'

const quality: Field = { id: 'quality', label: 'Quality', type: 'range', value: 90, min: 20, max: 100, step: 5, unit: '%', when: (o) => ['jpg', 'webp', 'avif'].includes(String(o.to ?? 'jpg')) }
const paper: Field = { id: 'paper', label: 'Colour for see-through parts', type: 'color', value: '#ffffff', when: (o) => ['jpg', 'bmp'].includes(String(o.to ?? 'jpg')) }
const run = (to?: string) => async (files: File[], o: Options, ctx: { progress(n: number, t?: string): void }) => {
  const outs = [], kind = to ?? String(o.to)
  for (const [i, f] of files.entries()) { ctx.progress(i / files.length, `Converting ${f.name}`); const c = await open(f, Number(o.width) || 0); outs.push({ name: `${stem(f.name)}.${kind}`, blob: await write(c, kind, Number(o.quality ?? 90) / 100, String(o.paper ?? '#ffffff')), note: `${c.width} × ${c.height}` }) }
  return outs
}
const NAMES: Record<string, string> = { jpg: 'JPG', png: 'PNG', webp: 'WebP', avif: 'AVIF' }
export const any: Tool = { action: 'Convert', fields: [{ id: 'to', label: 'Convert to', type: 'select', value: 'jpg', choices: [['jpg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP'], ['avif', 'AVIF'], ['gif', 'GIF (still)'], ['bmp', 'BMP'], ['tiff', 'TIFF'], ['ico', 'ICO (icon)'], ['svg', 'SVG (traced)']] }, quality, paper], run: run() }
export const pair = (to: string, start = 90, clear = false): Tool => ({ action: `Convert to ${NAMES[to]}`, fields: [...(to === 'png' ? [] : [{ ...quality, value: start, when: undefined }]), ...(to === 'jpg' && clear ? [{ ...paper, when: undefined }] : [])], run: run(to) })
export const svgToPng: Tool = { action: 'Convert to PNG', fields: [{ id: 'width', label: 'Width', type: 'number', value: 1024, min: 1, max: 10000, unit: 'pixels' }], async run(f, o, c) { if (!(Number(o.width) >= 1 && Number(o.width) <= 10000)) throw new Friendly('Type a width between 1 and 10000 pixels.'); return run('png')(f, o, c) } }
export const jfif: Tool = {
  action: 'Convert to JPG',
  async run(files) { return Promise.all(files.map(async (f) => { const b = await bytes(f); if (sniff(b) !== 'jpg') throw new Friendly(`${f.name} isn’t really a JFIF picture. Try the image converter.`); return { name: `${stem(f.name)}.jpg`, blob: new Blob([b as BlobPart], { type: MIME.jpg }), note: 'Identical picture' } })) },
}
export const toSvg: Tool<{ blob: Blob }> = {
  action: 'Save as SVG',
  fields: [{ id: 'colours', label: 'Colours', type: 'range', value: 8, min: 2, max: 32, step: 1 }, { id: 'detail', label: 'Detail', type: 'select', value: 'normal', choices: [['low', 'Smooth'], ['normal', 'Normal'], ['high', 'Fine, larger file']] }],
  async stage(host, [file], options) {
    const c = await open(file), { trace } = await import('../engine/trace'), img = el<'img'>('img', { alt: 'Preview of the traced drawing', style: { width: '100%', maxHeight: '36rem', objectFit: 'contain' } }), state = { blob: new Blob() }; img.className = 'checker'
    const draw = () => { state.blob = trace(c, Number(options().colours), String(options().detail)); URL.revokeObjectURL(img.src); img.src = URL.createObjectURL(state.blob) }
    let t = 0; draw(); host.replaceChildren(img); return { get: () => { clearTimeout(t); draw(); return state }, changed: () => { clearTimeout(t); t = window.setTimeout(draw, 250) } }
  },
  async run([file], _, __, s) { return [{ name: `${stem(file.name)}.svg`, blob: s.blob }] },
}
export const base64: Tool<string> = {
  action: 'Save as text',
  fields: [{ id: 'as', label: 'Write it as', type: 'select', value: 'uri', choices: [['uri', 'Data URI'], ['plain', 'Only the Base64'], ['html', 'HTML image tag'], ['css', 'CSS background']] }],
  async stage(host, [file], options) {
    const b = await bytes(file), kind = sniff(b); if (!kind) throw new Friendly('This isn’t a picture type that browsers know.')
    let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); const code = btoa(s), uri = `data:${MIME[kind]};base64,${code}`
    const make = () => ({ uri, plain: code, html: `<img src="${uri}" alt="">`, css: `background-image: url("${uri}");` })[String(options().as)]!, box = el('div.out', { tabIndex: 0, style: { overflowWrap: 'anywhere', fontFamily: 'ui-monospace, Consolas, monospace' } }), told = el('span', { role: 'status' })
    const copy = el('button.btn.small', { type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(make()); told.textContent = 'Copied.' } catch { told.textContent = 'Your browser blocked copying. Save it as text instead.' } } }, 'Copy')
    const draw = () => { const t = make(); box.textContent = t.length > 6000 ? `${t.slice(0, 6000)}…` : t; told.textContent = `${t.length.toLocaleString('en')} characters` }
    host.replaceChildren(el('div.bar', {}, copy, told), box); draw(); return { get: make, changed: draw }
  },
  async run([file], _, __, t) { return [{ name: `${stem(file.name)}-base64.txt`, blob: new Blob([t], { type: 'text/plain' }) }] },
}

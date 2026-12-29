import type { Field, Options, Output, Tool } from '../kit/types'
import { Friendly } from '../kit/types'
import { drag, el, stem } from '../kit/dom'
import { boxed, type Rect } from '../kit/box'
import { bytes, canvas, like, open, pen, png8, scaled, sniff, write, type Canvas } from '../engine/image'

type Ctx = { progress(n: number, t?: string): void }
/** Runs one change over every file and keeps each picture's own type */
const each = (suffix: string, job: (c: Canvas, o: Options) => Canvas, to?: string) => async (files: File[], o: Options, ctx: Ctx) => {
  const outs: Output[] = []; for (const [i, f] of files.entries()) { ctx.progress(i / files.length, f.name); const kind = to ?? (await like(f)), c = job(await open(f), o); outs.push({ name: `${stem(f.name)}-${suffix}.${kind}`, blob: await write(c, kind, 0.92, String(o.paper ?? '#ffffff')), note: `${c.width} × ${c.height}` }) } return outs
}
/** Shows the change on the first picture while the settings move */
const live = (job: (c: Canvas, o: Options) => Canvas, most = 1000): Tool['stage'] => async (host, [file], options) => {
  let c = await open(file); const k = Math.min(1, most / Math.max(c.width, c.height)); if (k < 1) c = scaled(c, c.width * k, c.height * k)
  const holder = el('div.board', { role: 'img', 'aria-label': 'Preview' }); let wait = 0
  const draw = () => { wait = 0; const r = job(c, options()); r.className = 'checker'; r.style.maxHeight = '36rem'; r.style.objectFit = 'contain'; holder.replaceChildren(r) }
  host.replaceChildren(holder); draw(); return { get: () => null, changed: () => { if (!wait) wait = requestAnimationFrame(draw) }, close: () => cancelAnimationFrame(wait) }
}

const READY: Record<string, [string, number, number]> = { post: ['Instagram post, 1080 × 1350', 1080, 1350], square: ['Square post, 1080 × 1080', 1080, 1080], story: ['Story or Reel, 1080 × 1920', 1080, 1920], yt: ['YouTube thumbnail, 1280 × 720', 1280, 720], x: ['X post, 1600 × 900', 1600, 900], li: ['Link preview, 1200 × 630', 1200, 630], hd: ['Full HD, 1920 × 1080', 1920, 1080] }
export const resize: Tool = {
  action: 'Resize',
  fields: [
    { id: 'how', label: 'Resize by', type: 'select', value: 'percent', choices: [['percent', 'Percentage'], ['size', 'Width and height'], ['ready', 'Ready-made size']] },
    { id: 'percent', label: 'Size', type: 'range', value: 50, min: 5, max: 300, step: 5, unit: '%', when: (o) => o.how === 'percent' },
    { id: 'w', label: 'Width', type: 'number', value: 1200, min: 0, max: 12000, unit: 'pixels', when: (o) => o.how === 'size' },
    { id: 'h', label: 'Height', type: 'number', value: 0, min: 0, max: 12000, unit: 'pixels', hint: 'Leave one at 0 to keep the shape.', when: (o) => o.how === 'size' },
    { id: 'ready', label: 'Size', type: 'select', value: 'post', choices: Object.entries(READY).map(([k, v]) => [k, v[0]]), when: (o) => o.how === 'ready' },
    { id: 'fit', label: 'If the shape is different', type: 'select', value: 'inside', choices: [['inside', 'Fit inside'], ['fill', 'Fill and cut the edges'], ['pad', 'Fit and add a background'], ['stretch', 'Stretch']], when: (o) => o.how !== 'percent' },
    { id: 'paper', label: 'Background colour', type: 'color', value: '#ffffff', when: (o) => o.how !== 'percent' && o.fit === 'pad' },
  ],
  async run(files, o, ctx) {
    if (o.how === 'size' && !(Number(o.w) > 0 || Number(o.h) > 0)) throw new Friendly('Type a width or a height.')
    return each('resized', (c) => {
      if (o.how === 'percent') return scaled(c, (c.width * Number(o.percent)) / 100, (c.height * Number(o.percent)) / 100)
      let [w, h] = o.how === 'ready' ? [READY[String(o.ready)][1], READY[String(o.ready)][2]] : [Number(o.w), Number(o.h)]; if (!w) w = (h * c.width) / c.height; if (!h) h = (w * c.height) / c.width; w = Math.round(w); h = Math.round(h)
      const a = Math.min(w / c.width, h / c.height), b = Math.max(w / c.width, h / c.height)
      if (o.fit === 'stretch') return scaled(c, w, h); if (o.fit === 'inside') return scaled(c, c.width * a, c.height * a)
      const k = o.fit === 'fill' ? b : a, s = scaled(c, c.width * k, c.height * k), r = canvas(w, h), x = pen(r); if (o.fit === 'pad') { x.fillStyle = String(o.paper); x.fillRect(0, 0, w, h) } x.drawImage(s, Math.round((w - s.width) / 2), Math.round((h - s.height) / 2)); return r
    })(files, o, ctx)
  },
}

/** The best quality that fits in `limit` bytes; shrinks the picture itself when quality alone isn't enough */
async function under(c: Canvas, kind: string, limit: number): Promise<{ blob: Blob; c: Canvas }> {
  for (let step = 0; ; step++) {
    if (kind === 'png') { for (const n of [256, 128, 64, 32]) { const blob = await png8(c, n); if (blob.size <= limit) return { blob, c } } } else {
      let lo = 0.25, hi = 0.95, best: Blob | undefined; const low = await write(c, kind, lo); if (low.size <= limit) { best = low; for (let i = 0; i < 6; i++) { const q = (lo + hi) / 2, b = await write(c, kind, q); if (b.size <= limit) { best = b; lo = q } else hi = q } return { blob: best, c } }
    }
    if (step > 14 || Math.min(c.width, c.height) < 16) throw new Friendly('That size is too small for this picture. Try a larger number.')
    c = scaled(c, c.width * 0.8, c.height * 0.8)
  }
}
export const compress: Tool = {
  action: 'Compress',
  fields: [
    { id: 'how', label: 'How small?', type: 'select', value: 'balanced', choices: [['light', 'Light, best look'], ['balanced', 'Balanced'], ['strong', 'Smallest'], ['kb', 'A size in KB']] },
    { id: 'kb', label: 'Largest size', type: 'number', value: 100, min: 2, max: 50000, unit: 'KB', when: (o) => o.how === 'kb' },
    { id: 'to', label: 'Save as', type: 'select', value: 'same', choices: [['same', 'Same type as before'], ['jpg', 'JPG'], ['webp', 'WebP, usually smallest']] },
  ],
  async run(files, o, ctx) {
    const outs: Output[] = [], q = { light: 0.85, balanced: 0.72, strong: 0.5 }[String(o.how)] ?? 0.7
    if (o.how === 'kb' && !(Number(o.kb) >= 2)) throw new Friendly('Type a size of at least 2 KB.')
    for (const [i, f] of files.entries()) {
      ctx.progress(i / files.length, f.name); const kind = o.to === 'same' ? await like(f) : String(o.to), limit = Number(o.kb) * 1000, own = sniff(await bytes(f.slice(0, 4096)))
      if (o.how === 'kb' && f.size <= limit && own === kind) { outs.push({ name: f.name, blob: f, note: 'Already small enough, so nothing was changed' }); continue }
      let c = await open(f), blob: Blob
      if (o.how === 'kb') ({ blob, c } = await under(c, kind, limit)); else blob = kind === 'png' ? await png8(c, o.how === 'strong' ? 64 : 256) : await write(c, kind, q)
      outs.push(blob.size >= f.size && own === kind ? { name: f.name, blob: f, note: 'It was already small, so this is your original' } : { name: `${stem(f.name)}-smaller.${kind}`, blob, note: `${Math.max(0, Math.round((1 - blob.size / f.size) * 100))}% smaller, ${c.width} × ${c.height}` })
    }
    return outs
  },
}

const SHAPES: Record<string, number> = { '1:1': 1, '4:5': 0.8, '9:16': 9 / 16, '16:9': 16 / 9, '3:2': 1.5, '4:3': 4 / 3, '35:45': 35 / 45 }
const show = (c: Canvas) => { const k = Math.min(1, 1600 / Math.max(c.width, c.height)), v = scaled(c, c.width * k, c.height * k); v.style.maxHeight = '40rem'; const holder = el('div.board.shadewrap'), layer = el('div', { style: { position: 'absolute', inset: '0' } }); v.classList.add('checker'); holder.append(v, layer); return { holder, layer } }
export const crop: Tool<{ c: Canvas; box: Rect }> = {
  action: 'Crop', fields: [{ id: 'shape', label: 'Shape', type: 'select', value: 'free', choices: [['free', 'Any shape'], ['1:1', 'Square'], ['4:5', '4:5, portrait post'], ['9:16', '9:16, story'], ['16:9', '16:9, wide'], ['3:2', '3:2, photo print'], ['4:3', '4:3'], ['35:45', '35 × 45 mm, passport']] }],
  async stage(host, [file], options) {
    const c = await open(file), size = { w: c.width, h: c.height }, { holder, layer } = show(c), told = el('p', { role: 'status', style: { marginBottom: '.8rem', fontWeight: '600' } }), box: Rect = { x: c.width * 0.1, y: c.height * 0.1, w: c.width * 0.8, h: c.height * 0.8 }; let shape = 'free'
    const draw = () => { layer.replaceChildren(); boxed(layer, size, box, { cls: 'shade', label: 'The part to keep', both: true, ratio: shape !== 'free', change: () => (told.textContent = `${Math.round(box.w)} × ${Math.round(box.h)} pixels`) }) }
    host.replaceChildren(told, holder); draw()
    return { get: () => ({ c, box }), changed() { const s = String(options().shape); if (s === shape) return; shape = s; const r = SHAPES[s]; if (r) { const w = Math.min(c.width * 0.9, c.height * 0.9 * r); Object.assign(box, { w, h: w / r, x: (c.width - w) / 2, y: (c.height - w / r) / 2 }) } draw() } }
  },
  async run([file], _, __, { c, box }) { const kind = await like(file), w = Math.max(1, Math.round(box.w)), h = Math.max(1, Math.round(box.h)), r = canvas(w, h); pen(r).drawImage(c, Math.round(box.x), Math.round(box.y), w, h, 0, 0, w, h); return [{ name: `${stem(file.name)}-cropped.${kind}`, blob: await write(r, kind, 0.95), note: `${w} × ${h}` }] },
}

const turned = (c: Canvas, o: Options) => { const a = ((Number(o.turn) + Number(o.tilt)) * Math.PI) / 180, w = Math.abs(c.width * Math.cos(a)) + Math.abs(c.height * Math.sin(a)), h = Math.abs(c.width * Math.sin(a)) + Math.abs(c.height * Math.cos(a)), r = canvas(w, h), x = pen(r); if (Number(o.tilt)) { x.fillStyle = String(o.paper); x.fillRect(0, 0, r.width, r.height) } x.imageSmoothingQuality = 'high'; x.translate(r.width / 2, r.height / 2); x.rotate(a); x.scale(o.flip === 'h' || o.flip === 'both' ? -1 : 1, o.flip === 'v' || o.flip === 'both' ? -1 : 1); x.drawImage(c, -c.width / 2, -c.height / 2); return r }
export const rotate: Tool = {
  action: 'Save',
  fields: [
    { id: 'turn', label: 'Turn', type: 'select', value: '90', choices: [['0', 'Don’t turn'], ['90', 'A quarter turn right'], ['270', 'A quarter turn left'], ['180', 'Upside down']] }, { id: 'flip', label: 'Flip', type: 'select', value: 'no', choices: [['no', 'Don’t flip'], ['h', 'Sideways, like a mirror'], ['v', 'Top to bottom'], ['both', 'Both']] },
    { id: 'tilt', label: 'Straighten', type: 'range', value: 0, min: -45, max: 45, step: 0.5, unit: '°' }, { id: 'paper', label: 'Corner colour', type: 'color', value: '#ffffff', when: (o) => Number(o.tilt) !== 0 },
  ], stage: live(turned), run: each('turned', turned),
}
const rounded = (c: Canvas, o: Options) => { const r = canvas(c.width, c.height), x = pen(r); x.beginPath(); x.roundRect(0, 0, r.width, r.height, (Math.min(r.width, r.height) / 2) * (Number(o.radius) / 100)); x.clip(); x.drawImage(c, 0, 0); return r }
export const round: Tool = { action: 'Save as PNG', fields: [{ id: 'radius', label: 'Roundness', type: 'range', value: 25, min: 0, max: 100, step: 1, unit: '%' }], stage: live(rounded), run: each('rounded', rounded, 'png') }

const cuts = (n: number, k: number) => Array.from({ length: k + 1 }, (_, i) => Math.round((n * i) / k)), count = (v: unknown) => Math.max(1, Math.min(20, Math.floor(Number(v)) || 1))
export const split: Tool = {
  action: 'Split', fields: [{ id: 'rows', label: 'Rows', type: 'number', value: 3, min: 1, max: 20 }, { id: 'cols', label: 'Columns', type: 'number', value: 3, min: 1, max: 20 }],
  stage: live((c, o) => { const r = canvas(c.width, c.height), x = pen(r); x.drawImage(c, 0, 0); for (const [w, s] of [[6, '#fff'], [3, '#0088f8']] as const) { x.lineWidth = w; x.strokeStyle = s; x.beginPath(); for (const v of cuts(c.width, count(o.cols)).slice(1, -1)) { x.moveTo(v, 0); x.lineTo(v, c.height) } for (const v of cuts(c.height, count(o.rows)).slice(1, -1)) { x.moveTo(0, v); x.lineTo(c.width, v) } x.stroke() } return r }),
  async run([file], o) {
    const c = await open(file), kind = await like(file), xs = cuts(c.width, count(o.cols)), ys = cuts(c.height, count(o.rows)), outs: Output[] = []; if (xs.length * ys.length < 5) throw new Friendly('Choose at least two rows or two columns.')
    for (let r = 0, n = 1; r < ys.length - 1; r++) for (let k = 0; k < xs.length - 1; k++, n++) { const t = canvas(xs[k + 1] - xs[k], ys[r + 1] - ys[r]); pen(t).drawImage(c, -xs[k], -ys[r]); outs.push({ name: `${stem(file.name)}-${String(n).padStart(2, '0')}.${kind}`, blob: await write(t, kind, 0.95), note: `Row ${r + 1}, column ${k + 1}` }) }
    return outs
  },
}

function joined(pics: Canvas[], o: Options): Canvas {
  const gap = Math.max(0, Number(o.gap) || 0), cols = o.way === 'side' ? pics.length : o.way === 'stack' ? 1 : Math.ceil(Math.sqrt(pics.length)), rows: Canvas[][] = []; for (let i = 0; i < pics.length; i += cols) rows.push(pics.slice(i, i + cols))
  // Every row is as wide as the widest picture (or the row itself), with equal heights inside it
  const base = o.way === 'side' ? 0 : Math.max(...rows.map((r) => (o.way === 'stack' ? r[0].width : r.reduce((n, p) => n + p.width, 0))))
  const plan = rows.map((r) => { const ratio = r.reduce((n, p) => n + p.width / p.height, 0), full = r.length === cols, h = o.way === 'side' ? Math.max(...r.map((p) => p.height)) : full ? (base - gap * (r.length - 1)) / ratio : 0; return { r, ratio, h } })
  if (plan.length > 1 && !plan.at(-1)!.h) { const l = plan.at(-1)!; l.h = Math.min(plan[0].h, (base - gap * (l.r.length - 1)) / l.ratio) }
  const W = Math.max(...plan.map((p) => p.h * p.ratio + gap * (p.r.length - 1))) + gap * 2, H = plan.reduce((n, p) => n + p.h, 0) + gap * (plan.length + 1), k = Math.min(1, 12000 / Math.max(W, H), Math.sqrt(1e8 / (W * H)))
  const out = canvas(W * k, H * k), x = pen(out); x.fillStyle = String(o.paper); x.fillRect(0, 0, out.width, out.height); let y = gap * k
  for (const p of plan) { let at = (o.way === 'grid' ? (W - (p.h * p.ratio + gap * (p.r.length - 1))) / 2 : gap) * k; for (const c of p.r) { const w = (p.h * c.width * k) / c.height; x.drawImage(scaled(c, w, p.h * k), Math.round(at), Math.round(y), Math.round(at + w) - Math.round(at), Math.round(y + p.h * k) - Math.round(y)); at += w + gap * k } y += (p.h + gap) * k }
  return out
}
export const combine: Tool<Canvas[]> = {
  action: 'Combine',
  fields: [{ id: 'way', label: 'Layout', type: 'select', value: 'side', choices: [['side', 'Side by side'], ['stack', 'Stacked'], ['grid', 'Grid']] }, { id: 'gap', label: 'Gap', type: 'number', value: 0, min: 0, max: 400, unit: 'pixels' }, { id: 'paper', label: 'Gap colour', type: 'color', value: '#ffffff', when: (o) => Number(o.gap) > 0 || o.way === 'grid' }, { id: 'to', label: 'Save as', type: 'select', value: 'jpg', choices: [['jpg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP']] }],
  async stage(host, files, options) { const pics = await Promise.all(files.map((f) => open(f))), k = Math.min(1, 700 / Math.max(...pics.map((p) => Math.max(p.width, p.height)))), small = pics.map((p) => scaled(p, p.width * k, p.height * k)), holder = el('div.board', { role: 'img', 'aria-label': 'Preview' }), draw = () => { const c = joined(small, { ...options(), gap: Number(options().gap) * k }); c.style.maxHeight = '36rem'; c.style.objectFit = 'contain'; holder.replaceChildren(c) }; host.replaceChildren(holder); draw(); return { get: () => pics, changed: draw } },
  async run(files, o, _, pics) { if (files.length < 2) throw new Friendly('Add at least two pictures to combine.'); const c = joined(pics, o); return [{ name: `combined.${o.to}`, blob: await write(c, String(o.to), 0.92), note: `${c.width} × ${c.height}` }] },
}

function marked(c: Canvas, o: Options) {
  const r = canvas(c.width, c.height), x = pen(r), t = String(o.text).trim(); x.drawImage(c, 0, 0); if (!t) return r
  const font = (n: number) => (x.font = `600 ${n}px "Helvetica Neue", Arial, "Noto Sans", sans-serif`); font(100); const goal = c.width * (Number(o.size) / 100), n = Math.min((100 * goal) / x.measureText(t).width, c.height * 0.5); font(n)
  const w = x.measureText(t).width, h = n * 1.2, a = (-Number(o.turn) * Math.PI) / 180, bw = Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a)), bh = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a)), m = Math.min(c.width, c.height) * 0.03; x.textAlign = 'center'; x.textBaseline = 'middle'; x.globalAlpha = Number(o.opacity) / 100; x.fillStyle = String(o.color)
  const at = (cx: number, cy: number) => { x.save(); x.translate(cx, cy); x.rotate(a); x.fillText(t, 0, 0); x.restore() }, p = String(o.at)
  if (p === 'tile') for (let y = bh / 2, k = 0; y < c.height + bh; y += bh + n * 1.5, k++) for (let q = k % 2 ? 0 : bw / 2; q < c.width + bw; q += bw + n * 1.5) at(q, y)
  else at(p[1] === 'l' ? m + bw / 2 : p[1] === 'r' ? c.width - m - bw / 2 : c.width / 2, p[0] === 't' ? m + bh / 2 : p[0] === 'b' ? c.height - m - bh / 2 : c.height / 2)
  return r
}
export const watermark: Tool = {
  action: 'Add watermark',
  fields: [{ id: 'text', label: 'Text', type: 'text', value: '© Your name' }, { id: 'at', label: 'Position', type: 'select', value: 'br', choices: [['br', 'Bottom right'], ['bl', 'Bottom left'], ['bc', 'Bottom middle'], ['cc', 'Middle'], ['tl', 'Top left'], ['tr', 'Top right'], ['tile', 'Repeated all over']] }, { id: 'size', label: 'Width', type: 'range', value: 25, min: 5, max: 100, step: 1, unit: '% of the picture' }, { id: 'opacity', label: 'Strength', type: 'range', value: 60, min: 5, max: 100, step: 5, unit: '%' }, { id: 'turn', label: 'Angle', type: 'range', value: 0, min: -90, max: 90, step: 5, unit: '°' }, { id: 'color', label: 'Colour', type: 'color', value: '#ffffff' }],
  stage: live(marked), async run(f, o, c) { if (!String(o.text).trim()) throw new Friendly('Type the watermark text first.'); return each('marked', marked)(f, o, c) },
}

function filtered(c: Canvas, o: Options) {
  const r = canvas(c.width, c.height), x = pen(r); x.drawImage(c, 0, 0); const d = x.getImageData(0, 0, r.width, r.height), p = d.data, b = (Number(o.light) / 100) * 128, k = Number(o.contrast), f = (259 * (k * 1.28 + 255)) / (255 * (259 - k * 1.28)), s = 1 + Number(o.colour) / 100, w = Number(o.warm) * 0.4
  const curve = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) curve[i] = f * (i + b - 128) + 128
  for (let i = 0; i < p.length; i += 4) {
    let R = curve[p[i]] + w, V = curve[p[i + 1]], B = curve[p[i + 2]] - w; const g = R * 0.299 + V * 0.587 + B * 0.114
    if (o.look === 'grey') R = V = B = g; else if (o.look === 'sepia') { R = g * 1.07 + 18; V = g * 0.95 + 6; B = g * 0.76 } else { R = g + (R - g) * s; V = g + (V - g) * s; B = g + (B - g) * s; if (o.look === 'invert') { R = 255 - R; V = 255 - V; B = 255 - B } }
    p[i] = R; p[i + 1] = V; p[i + 2] = B
  }
  x.putImageData(d, 0, 0); return r
}
const slide = (id: string, label: string): Field => ({ id, label, type: 'range', value: 0, min: -100, max: 100, step: 5 })
export const filters: Tool = { action: 'Save', fields: [{ id: 'look', label: 'Look', type: 'select', value: 'none', choices: [['none', 'In colour'], ['grey', 'Black and white'], ['sepia', 'Sepia, like an old print'], ['invert', 'Negative']] }, slide('light', 'Brightness'), slide('contrast', 'Contrast'), { ...slide('colour', 'Colour strength'), when: (o) => o.look === 'none' || o.look === 'invert' }, slide('warm', 'Warmth')], stage: live(filtered), run: each('edited', filtered) }

export function hide(c: Canvas, boxes: Rect[], how: string, strength: number) {
  const r = canvas(c.width, c.height), x = pen(r); x.drawImage(c, 0, 0)
  for (const b of boxes) {
    const X = Math.max(0, Math.floor(b.x)), Y = Math.max(0, Math.floor(b.y)), w = Math.min(c.width - X, Math.ceil(b.w)), h = Math.min(c.height - Y, Math.ceil(b.h)); if (w < 1 || h < 1) continue
    if (how === 'black') { x.fillStyle = '#000'; x.fillRect(X, Y, w, h); continue }
    // Shrink the area to a handful of blocks and draw it back: hard blocks for pixels, soft for blur
    const n = Math.max(2, Math.round(14 - strength / 10)), k = n / Math.max(w, h), t = canvas(Math.max(1, w * k), Math.max(1, h * k)), part = canvas(w, h); pen(part).drawImage(c, X, Y, w, h, 0, 0, w, h)
    const s = scaled(part, t.width, t.height); x.imageSmoothingEnabled = how === 'blur'; x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, s.width, s.height, X, Y, w, h)
  }
  return r
}
export const blur: Tool<{ c: Canvas; boxes: Rect[] }> = {
  action: 'Save', fields: [{ id: 'how', label: 'Hide with', type: 'select', value: 'blur', choices: [['blur', 'Blur'], ['pixels', 'Pixels'], ['black', 'Solid black']] }, { id: 'strength', label: 'Strength', type: 'range', value: 60, min: 10, max: 100, step: 10, unit: '%', when: (o) => o.how !== 'black' }],
  async stage(host, [file], options) {
    const c = await open(file), size = { w: c.width, h: c.height }, boxes: Rect[] = [], { holder, layer } = show(c), hint = el('p', { role: 'status', style: { marginBottom: '.8rem' } }, 'Drag on the picture to draw a box.'), k = holder.querySelector('canvas')!.width / c.width, base = scaled(c, c.width * k, c.height * k)
    const paint = () => { const v = holder.querySelector('canvas')!; pen(v).drawImage(hide(base, boxes.map((b) => ({ x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k })), String(options().how), Number(options().strength)), 0, 0) }
    const draw = () => { layer.replaceChildren(); boxes.forEach((b) => boxed(layer, size, b, { label: 'Hidden area', both: true, change: paint, kill: () => { boxes.splice(boxes.indexOf(b), 1); draw() } })); paint() }
    layer.style.cursor = 'crosshair'; let end = () => {}
    drag(layer, (e) => { const r = layer.getBoundingClientRect(), q = c.width / r.width, X = (e.clientX - r.left) * q, Y = (e.clientY - r.top) * q, b: Rect = { x: X, y: Y, w: 0, h: 0 }, ghost = el('div.box'); layer.append(ghost); end = () => { ghost.remove(); if (b.w * k > 5 && b.h * k > 5) { boxes.push(b); hint.textContent = `${boxes.length} area${boxes.length > 1 ? 's' : ''} hidden.` } draw() }; return (dx, dy) => { const a = Math.max(0, Math.min(c.width, X + dx * q)), z = Math.max(0, Math.min(c.height, Y + dy * q)); Object.assign(b, { x: Math.min(X, a), y: Math.min(Y, z), w: Math.abs(a - X), h: Math.abs(z - Y) }); Object.assign(ghost.style, { left: `${(b.x / c.width) * 100}%`, top: `${(b.y / c.height) * 100}%`, width: `${(b.w / c.width) * 100}%`, height: `${(b.h / c.height) * 100}%` }) } }, () => end())
    host.replaceChildren(hint, el('div.bar', {}, el('button.btn.line.small', { type: 'button', onclick: () => { boxes.push({ x: c.width * 0.35, y: c.height * 0.35, w: c.width * 0.3, h: c.height * 0.2 }); draw(); (layer.lastElementChild as HTMLElement).focus() } }, 'Add a box')), holder)
    return { get: () => ({ c, boxes }), changed: paint }
  },
  async run([file], o, _, { c, boxes }) { if (!boxes.length) throw new Friendly('Draw a box over what you want to hide first.'); const kind = await like(file); return [{ name: `${stem(file.name)}-hidden.${kind}`, blob: await write(hide(c, boxes, String(o.how), Number(o.strength)), kind, 0.93) }] },
}

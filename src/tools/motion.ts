import type { Tool } from '../kit/types'
import { Friendly } from '../kit/types'
import { el, stem } from '../kit/dom'
import { canvas, flat, frames, gif, native, open, pen, scaled, type Canvas, type Shot } from '../engine/image'

export const split: Tool<{ shots: Shot[]; off: Set<number> }> = {
  action: 'Save frames', fields: [{ id: 'to', label: 'Save as', type: 'select', value: 'png', choices: [['png', 'PNG'], ['jpg', 'JPG']] }],
  async stage(host, [file]) {
    const shots = await frames(file), off = new Set<number>(), told = el('span', { role: 'status', style: { fontWeight: '600' } }), grid = el('ul.pages')
    const draw = () => { told.textContent = `${shots.length - off.size} of ${shots.length} frames chosen`; [...grid.children].forEach((li, i) => { li.classList.toggle('off', off.has(i)); li.firstElementChild!.setAttribute('aria-pressed', String(!off.has(i))) }) }
    shots.forEach((s, i) => { const k = Math.min(1, 300 / Math.max(s.canvas.width, s.canvas.height)), c = k < 1 ? scaled(s.canvas, s.canvas.width * k, s.canvas.height * k) : pen(s.canvas) && s.canvas; const t = canvas(c.width, c.height); pen(t).drawImage(c, 0, 0); grid.append(el('li.pg', {}, el('button.sheet', { type: 'button', 'aria-label': `Frame ${i + 1}`, onclick: () => { off.has(i) ? off.delete(i) : off.add(i); draw() } }, t), el('small', {}, `${i + 1}`))) })
    host.replaceChildren(el('div.bar', {}, told, el('button.btn.line.small', { type: 'button', onclick: () => { off.clear(); draw() } }, 'Choose all'), el('button.btn.line.small', { type: 'button', onclick: () => { shots.forEach((_, i) => off.add(i)); draw() } }, 'Choose none')), grid); draw()
    return { get: () => ({ shots, off }) }
  },
  async run([file], o, ctx, { shots, off }) {
    const outs = [], width = String(shots.length).length, to = String(o.to)
    for (const [i, s] of shots.entries()) { if (off.has(i)) continue; ctx.progress(i / shots.length); outs.push({ name: `${stem(file.name)}-frame-${String(i + 1).padStart(width, '0')}.${to}`, blob: await native(to === 'jpg' ? flat(s.canvas) : s.canvas, to, 0.92), note: `${s.canvas.width} × ${s.canvas.height}` }) }
    if (!outs.length) throw new Friendly('Tap at least one frame to save it.'); return outs
  },
}
const fit = (c: Canvas, w: number, h: number, colour: string) => { const o = canvas(w, h), x = pen(o), k = Math.min(w / c.width, h / c.height), s = scaled(c, c.width * k, c.height * k); x.fillStyle = colour; x.fillRect(0, 0, w, h); x.drawImage(s, Math.round((w - s.width) / 2), Math.round((h - s.height) / 2)); return o }
export const maker: Tool<Canvas[]> = {
  action: 'Make GIF',
  fields: [{ id: 'delay', label: 'Each picture shows for', type: 'range', value: 0.5, min: 0.05, max: 5, step: 0.05, unit: ' seconds' }, { id: 'width', label: 'Width', type: 'number', value: 480, min: 16, max: 1600, unit: 'pixels' }, { id: 'paper', label: 'Background colour', type: 'color', value: '#ffffff' }, { id: 'loop', label: 'Repeat forever', type: 'check', value: true }],
  async stage(host, files, options) {
    const pics = await Promise.all(files.map((f) => open(f))), view = canvas(480, Math.max(1, Math.round((480 * pics[0].height) / pics[0].width))); view.style.maxWidth = '100%'; view.setAttribute('role', 'img'); view.setAttribute('aria-label', 'Preview of the animation'); let i = 0, t = 0
    const small = pics.map((c) => scaled(c, c.width * Math.min(1, 900 / Math.max(c.width, c.height)), c.height * Math.min(1, 900 / Math.max(c.width, c.height))))
    const step = () => { pen(view).drawImage(fit(small[i], view.width, view.height, String(options().paper)), 0, 0); i = (i + 1) % pics.length; t = window.setTimeout(step, Number(options().delay) * 1000) }
    host.replaceChildren(el('p', { style: { marginBottom: '.6rem', fontWeight: '600' } }, 'Preview'), view); step(); return { get: () => pics, close: () => clearTimeout(t) }
  },
  async run(files, o, ctx, pics) {
    if (files.length < 2) throw new Friendly('Add at least two pictures, so there’s something to animate.')
    const w = Math.round(Math.max(16, Math.min(1600, Number(o.width) || 480))), h = Math.max(1, Math.round((w * pics[0].height) / pics[0].width))
    return [{ name: 'animation.gif', blob: await gif(pics.map((c) => ({ canvas: fit(c, w, h, String(o.paper)), delay: Math.round(Number(o.delay) * 1000) })), !!o.loop, (n) => ctx.progress(n)), note: `${w} × ${h}, ${pics.length} pictures` }]
  },
}
export const video: Tool<HTMLVideoElement> = {
  action: 'Make GIF',
  fields: [{ id: 'start', label: 'Start at', type: 'number', value: 0, min: 0, step: 0.1, unit: 'seconds' }, { id: 'length', label: 'Length', type: 'number', value: 3, min: 0.2, max: 20, step: 0.1, unit: 'seconds' }, { id: 'width', label: 'Width', type: 'number', value: 480, min: 32, max: 1000, unit: 'pixels' }, { id: 'fps', label: 'Frames per second', type: 'range', value: 12, min: 4, max: 25, step: 1 }],
  async stage(host, [file], _, set) {
    const v = el<'video'>('video', { src: URL.createObjectURL(file), controls: true, muted: true, playsInline: true, preload: 'auto', style: { width: '100%', maxHeight: '32rem', background: '#000', borderRadius: '.6rem' } })
    host.replaceChildren(v, el('div.bar', { style: { marginTop: '1rem' } }, el('button.btn.small', { type: 'button', onclick: () => { v.pause(); set({ start: Math.round(v.currentTime * 10) / 10 }) } }, 'Start here')))
    await new Promise<void>((ok, no) => { v.onloadeddata = () => ok(); v.onerror = () => no(new Friendly('Your browser can’t play this video. Try an MP4 or WebM file.')) })
    if (!v.videoWidth) throw new Friendly('This file has sound but no picture.')
    return { get: () => v, close: () => { v.pause(); URL.revokeObjectURL(v.src) } }
  },
  async run([file], o, ctx, v) {
    v.pause(); if (v.duration === Infinity) { v.currentTime = 1e7; await new Promise((r) => (v.onseeked = r)) } // some recordings don't know their own length
    const start = Math.max(0, Number(o.start) || 0), len = Math.min(20, Math.max(0.2, Number(o.length) || 3)), end = Math.min(v.duration, start + len), fps = Number(o.fps)
    if (start >= v.duration) throw new Friendly(`The video is only ${v.duration.toFixed(1)} seconds long.`)
    const w = Math.round(Math.max(32, Math.min(1000, Number(o.width) || 480))), h = Math.max(1, Math.round((w * v.videoHeight) / v.videoWidth)), n = Math.max(1, Math.round((end - start) * fps)), shots: Shot[] = []
    for (let i = 0; i < n; i++) {
      const t = Math.min(v.duration - 0.01, start + i / fps); if (Math.abs(v.currentTime - t) > 0.001) await new Promise((r) => { v.onseeked = r; v.currentTime = t })
      const c = canvas(w, h), x = pen(c); x.imageSmoothingQuality = 'high'; x.drawImage(v, 0, 0, w, h); shots.push({ canvas: c, delay: 1000 / fps }); ctx.progress((i / n) * 0.5, 'Reading the video')
    }
    ctx.progress(0.5, 'Making the GIF'); return [{ name: `${stem(file.name)}.gif`, blob: await gif(shots, true, (k) => ctx.progress(0.5 + k / 2)), note: `${w} × ${h}, ${n} frames` }]
  },
}

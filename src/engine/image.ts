import { Friendly } from '../kit/types'
import { el } from '../kit/dom'

export type Canvas = HTMLCanvasElement
export const canvas = (w: number, h: number) => el<'canvas'>('canvas', { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) })
export const pen = (c: Canvas) => c.getContext('2d', { willReadFrequently: true })!
export const bytes = async (f: Blob) => new Uint8Array(await f.arrayBuffer())
const text = (b: Uint8Array, a: number, z: number) => String.fromCharCode(...b.subarray(a, z))
/** What a file really is, from its first bytes. Names lie: many ".jpg" files from phones are HEIC. */
export function sniff(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg'
  if (b[0] === 0x89 && text(b, 1, 4) === 'PNG') return 'png'
  if (text(b, 0, 4) === 'GIF8') return 'gif'
  if (text(b, 0, 4) === 'RIFF' && text(b, 8, 12) === 'WEBP') return 'webp'
  if (text(b, 4, 8) === 'ftyp') return /avif|avis/.test(text(b, 8, 32)) ? 'avif' : /hei|hev|mif1|msf1/.test(text(b, 8, 32)) ? 'heic' : ''
  if (text(b, 0, 2) === 'BM') return 'bmp'
  if ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 42) || (b[0] === 0x4d && b[1] === 0x4d && b[3] === 42)) return 'tiff'
  if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return 'ico'
  return /<svg[\s>]/i.test(new TextDecoder().decode(b.subarray(0, 4000))) ? 'svg' : ''
}
async function shown(blob: Blob) { const i = new Image(), u = URL.createObjectURL(blob); i.src = u; try { await i.decode(); return i } finally { setTimeout(() => URL.revokeObjectURL(u), 5000) } }
/** Any picture → a canvas, the right way up. `width` sets the size an SVG is drawn at. */
export async function open(file: File, width = 0): Promise<Canvas> {
  const b = await bytes(file), kind = sniff(b), whole = (s: CanvasImageSource, w: number, h: number) => { const c = canvas(w, h); const x = pen(c); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, c.width, c.height); return c }
  try {
    if (kind === 'svg') {
      const doc = new DOMParser().parseFromString(new TextDecoder().decode(b), 'image/svg+xml'), root = doc.documentElement, box = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number), n = (k: string) => { const v = root.getAttribute(k) ?? ''; return /^[\d.]+(px)?$/.test(v) ? parseFloat(v) : 0 }
      const w = n('width') || box?.[2] || 512, h = n('height') || (box ? (w * box[3]) / box[2] : 0) || 512; root.setAttribute('width', String(w)); root.setAttribute('height', String(h)); if (!box) root.setAttribute('viewBox', `0 0 ${w} ${h}`)
      const k = (width || Math.max(w, 1024)) / w; root.setAttribute('width', String(w * k)); root.setAttribute('height', String(h * k))
      return whole(await shown(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' })), w * k, h * k)
    }
    if (kind === 'tiff') { const U = await import('utif2'), pages = U.decode(b.buffer as ArrayBuffer), p = pages.reduce((a, c) => ((c.t256 as number[])[0] * (c.t257 as number[])[0] > (a.t256 as number[])[0] * (a.t257 as number[])[0] ? c : a)); U.decodeImage(b.buffer as ArrayBuffer, p); const c = canvas(p.width, p.height); pen(c).putImageData(new ImageData(new Uint8ClampedArray(U.toRGBA8(p)), p.width, p.height), 0, 0); return c }
    if (kind === 'heic') { try { const i = await shown(new Blob([b as BlobPart], { type: 'image/heic' })); return whole(i, i.naturalWidth, i.naturalHeight) } catch { const { heicTo } = await import('heic-to/csp'); const m = await heicTo({ blob: new Blob([b as BlobPart]), type: 'bitmap' }); return whole(m, m.width, m.height) } }
    const i = await shown(new Blob([b as BlobPart], { type: MIME[kind] ?? file.type })); return whole(i, i.naturalWidth, i.naturalHeight)
  } catch (e) { console.warn(e); throw new Friendly(`${file.name} can’t be opened as a picture. It may be damaged, or too large for this device.`) }
}
export const MIME: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', bmp: 'image/bmp', tiff: 'image/tiff', ico: 'image/x-icon', svg: 'image/svg+xml', heic: 'image/heic' }

export const native = (c: Canvas, kind: string, quality = 0.9) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b && b.type === MIME[kind] ? ok(b) : no(new Friendly(b ? 'Your browser can’t make this type of picture. Choose JPG or PNG.' : 'That picture is too large for this device. Make it smaller first.'))), MIME[kind], quality))
/** Paper behind see-through parts, for types that can't be see-through */
export function flat(c: Canvas, colour = '#ffffff') { const o = canvas(c.width, c.height), x = pen(o); x.fillStyle = colour; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, 0, 0); return o }
export function scaled(c: Canvas, w: number, h: number): Canvas {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h))
  // Halving in steps keeps thin lines that a single big jump would lose
  while (c.width / 2 >= w && c.height / 2 >= h) { const o = canvas(c.width / 2, c.height / 2); const x = pen(o); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); c = o }
  const o = canvas(w, h), x = pen(o); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h); return o
}
export function bmp(c: Canvas): Blob {
  const { width: w, height: h } = c, d = pen(c).getImageData(0, 0, w, h).data, row = Math.ceil((w * 3) / 4) * 4, out = new Uint8Array(54 + row * h), v = new DataView(out.buffer)
  v.setUint16(0, 0x424d); v.setUint32(2, out.length, true); v.setUint32(10, 54, true); v.setUint32(14, 40, true); v.setInt32(18, w, true); v.setInt32(22, h, true); v.setUint16(26, 1, true); v.setUint16(28, 24, true); v.setUint32(34, row * h, true); v.setUint32(38, 2835, true); v.setUint32(42, 2835, true)
  for (let y = 0; y < h; y++) for (let x = 0, o = 54 + (h - 1 - y) * row, i = y * w * 4; x < w; x++, i += 4) { out[o++] = d[i + 2]; out[o++] = d[i + 1]; out[o++] = d[i] }
  return new Blob([out], { type: MIME.bmp })
}
/** A square copy with the whole picture inside it */
export function square(c: Canvas, n: number) { const k = Math.min(n / c.width, n / c.height), s = scaled(c, c.width * k, c.height * k), o = canvas(n, n); pen(o).drawImage(s, Math.round((n - s.width) / 2), Math.round((n - s.height) / 2)); return o }
export async function ico(c: Canvas, sizes: number[]): Promise<Blob> {
  const parts = await Promise.all(sizes.map(async (n) => bytes(await native(square(c, n), 'png')))), head = new Uint8Array(6 + 16 * parts.length), v = new DataView(head.buffer); v.setUint16(2, 1, true); v.setUint16(4, parts.length, true)
  let at = head.length; parts.forEach((p, i) => { const o = 6 + i * 16; head[o] = head[o + 1] = sizes[i] % 256; v.setUint16(o + 4, 1, true); v.setUint16(o + 6, 32, true); v.setUint32(o + 8, p.length, true); v.setUint32(o + 12, at, true); at += p.length })
  return new Blob([head, ...parts] as BlobPart[], { type: MIME.ico })
}
const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
/** PNG with up to 256 colours: a fraction of the size, and hard to tell apart */
export async function png8(c: Canvas, colours = 256): Promise<Blob> {
  const { quantize, applyPalette } = await import('gifenc'), { zlibSync } = await import('fflate'), { width: w, height: h } = c, d = pen(c).getImageData(0, 0, w, h).data
  let clear = false; for (let i = 3; i < d.length; i += 4) if (d[i] < 255) { clear = true; break }
  const format = clear ? 'rgba4444' : 'rgb565', pal = quantize(d, colours, { format }) as number[][], idx = applyPalette(d, pal, format), raw = new Uint8Array((w + 1) * h); for (let y = 0; y < h; y++) raw.set(idx.subarray(y * w, (y + 1) * w), y * (w + 1) + 1)
  const chunk = (type: string, data: Uint8Array) => { const o = new Uint8Array(12 + data.length), v = new DataView(o.buffer); v.setUint32(0, data.length); for (let i = 0; i < 4; i++) o[4 + i] = type.charCodeAt(i); o.set(data, 8); let crc = ~0; for (let i = 4; i < 8 + data.length; i++) crc = TABLE[(crc ^ o[i]) & 255] ^ (crc >>> 8); v.setUint32(8 + data.length, ~crc >>> 0); return o }
  const head = new Uint8Array(13), v = new DataView(head.buffer); v.setUint32(0, w); v.setUint32(4, h); head[8] = 8; head[9] = 3
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', new Uint8Array(pal.flatMap((p) => p.slice(0, 3)))), ...(clear ? [chunk('tRNS', new Uint8Array(pal.map((p) => p[3])))] : []), chunk('IDAT', zlibSync(raw, { level: 9 })), chunk('IEND', new Uint8Array())] as BlobPart[], { type: MIME.png })
}
export interface Shot { canvas: Canvas; delay: number }
export async function gif(shots: Shot[], loop = true, tick?: (n: number) => void): Promise<Blob> {
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc'), g = GIFEncoder()
  for (const [i, s] of shots.entries()) {
    const { width: w, height: h } = s.canvas, d = pen(s.canvas).getImageData(0, 0, w, h).data; let clear = false; for (let k = 3; k < d.length; k += 4) if (d[k] < 128) { clear = true; break }
    const format = clear ? 'rgba4444' : 'rgb565', pal = quantize(d, 256, { format, oneBitAlpha: clear }) as number[][], idx = applyPalette(d, pal, format), t = pal.findIndex((p) => p[3] === 0)
    g.writeFrame(idx, w, h, { palette: pal, delay: s.delay, repeat: loop ? 0 : -1, dispose: clear ? 2 : 1, ...(clear && t >= 0 ? { transparent: true, transparentIndex: t } : {}) }); tick?.((i + 1) / shots.length); await new Promise((r) => setTimeout(r))
  }
  g.finish(); return new Blob([g.bytes() as BlobPart], { type: MIME.gif })
}
/** Every frame of a GIF as it looks on screen */
export async function frames(file: File): Promise<Shot[]> {
  const { parseGIF, decompressFrames } = await import('gifuct-js'); let list, size
  try { const g = parseGIF(await file.arrayBuffer()); size = g.lsd; list = decompressFrames(g, true) } catch { throw new Friendly(`${file.name} isn’t a GIF that can be read.`) }
  if (!list.length) throw new Friendly(`${file.name} has no frames.`)
  const page = canvas(size.width, size.height), x = pen(page), out: Shot[] = []
  for (const f of list) {
    const before = f.disposalType === 3 ? x.getImageData(0, 0, page.width, page.height) : null, patch = canvas(f.dims.width, f.dims.height); pen(patch).putImageData(new ImageData(new Uint8ClampedArray(f.patch), f.dims.width, f.dims.height), 0, 0)
    x.drawImage(patch, f.dims.left, f.dims.top); const shot = canvas(page.width, page.height); pen(shot).drawImage(page, 0, 0); out.push({ canvas: shot, delay: f.delay || 100 })
    if (f.disposalType === 2) x.clearRect(f.dims.left, f.dims.top, f.dims.width, f.dims.height); else if (before) x.putImageData(before, 0, 0)
  }
  return out
}
/** Writes a canvas as any type this site offers */
export async function write(c: Canvas, kind: string, quality = 0.9, paper = '#ffffff'): Promise<Blob> {
  if (kind === 'jpg') return native(flat(c, paper), 'jpg', quality)
  if (kind === 'bmp') return bmp(flat(c, paper))
  if (kind === 'gif') return gif([{ canvas: c, delay: 0 }])
  if (kind === 'ico') return ico(c, [16, 32, 48, 256])
  if (kind === 'tiff') { const U = await import('utif2'); return new Blob([U.encodeImage(pen(c).getImageData(0, 0, c.width, c.height).data as any, c.width, c.height)], { type: MIME.tiff }) }
  if (kind === 'avif') { const { default: encode } = await import('@jsquash/avif/encode'); return new Blob([await encode(pen(c).getImageData(0, 0, c.width, c.height), { quality: Math.round(quality * 100 * 0.75), speed: 7 })], { type: MIME.avif }) }
  if (kind === 'svg') { const { trace } = await import('./trace'); return trace(c, 16, 'normal') }
  return native(c, kind, quality)
}
/** Keeps a picture's own type when the browser can write it */
export async function like(file: File): Promise<string> { const k = sniff(await bytes(file.slice(0, 4096))); return ['jpg', 'png', 'webp'].includes(k) ? k : k === 'heic' || k === 'tiff' ? 'jpg' : 'png' }

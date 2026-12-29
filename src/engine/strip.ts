import { sniff } from './image'
const join = (parts: Uint8Array[]) => { const o = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { o.set(p, at); at += p.length } return o }
function orientation(b: Uint8Array): number { // of an "Exif\0\0" block
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), le = v.getUint16(6) === 0x4949, at = 6 + v.getUint32(10, le)
  try { for (let i = 0, n = v.getUint16(at, le); i < n; i++) if (v.getUint16(at + 2 + i * 12, le) === 0x112) return v.getUint16(at + 10 + i * 12, le) } catch { /* damaged block */ } return 1
}
/** Removes hidden details without touching the picture itself. Null when the type isn't one it can clean. */
export function strip(b: Uint8Array): Uint8Array | null {
  const kind = sniff(b), v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  if (kind === 'jpg') {
    const keep = [b.subarray(0, 2)]; let at = 2, way = 1
    while (at + 4 <= b.length) {
      if (b[at] !== 0xff) return null
      const m = b[at + 1]; if (m === 0xff) { at++; continue }
      if (m === 0xda) break
      const len = v.getUint16(at + 2), part = b.subarray(at, at + 2 + len), id = String.fromCharCode(...part.subarray(4, 15)); at += 2 + len
      if (m === 0xe1 && id.startsWith('Exif\0\0')) way = orientation(part.subarray(4))
      const icc = m === 0xe2 && id.startsWith('ICC_PROFILE'); if (m === 0xfe || (m >= 0xe1 && m <= 0xef && m !== 0xee && !icc)) continue
      keep.push(part)
    }
    // Only which way up it goes is kept, so the photo doesn't turn on its side
    if (way > 1 && way <= 8) keep.splice(1, 0, new Uint8Array([0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, way, 0, 0, 0, 0, 0, 0]))
    // Everything after the picture's end marker (such as a hidden preview or a live-photo clip) goes too
    let end = b.length; for (let i = at + 2; i + 1 < b.length; i++) if (b[i] === 0xff && b[i + 1] === 0xd9) { end = i + 2; break }
    keep.push(b.subarray(at, end)); return join(keep)
  }
  if (kind === 'png') { const keep = [b.subarray(0, 8)]; for (let at = 8; at + 12 <= b.length; ) { const len = v.getUint32(at), t = String.fromCharCode(...b.subarray(at + 4, at + 8)); if (!['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME'].includes(t)) keep.push(b.subarray(at, at + 12 + len)); at += 12 + len; if (t === 'IEND') break } return join(keep) }
  if (kind === 'webp') {
    const keep = [b.slice(0, 12)]; for (let at = 12; at + 8 <= b.length; ) { const t = String.fromCharCode(...b.subarray(at, at + 4)), len = v.getUint32(at + 4, true), end = at + 8 + len + (len & 1); if (t !== 'EXIF' && t !== 'XMP ') { const c = b.slice(at, end); if (t === 'VP8X') c[8] &= ~0x0c; keep.push(c) } at = end }
    const o = join(keep); new DataView(o.buffer).setUint32(4, o.length - 8, true); return o
  }
  return null
}

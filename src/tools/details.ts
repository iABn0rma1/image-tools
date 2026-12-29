import type { Tool } from '../kit/types'
import { Friendly } from '../kit/types'
import { el, stem } from '../kit/dom'
import { bytes, canvas, ico, MIME, native, open, pen, scaled, sniff, square, write } from '../engine/image'
import { strip } from '../engine/strip'

export const favicon: Tool = {
  action: 'Make icons', fields: [{ id: 'name', label: 'Website name', type: 'text', value: 'My website' }, { id: 'fill', label: 'Add a background', type: 'check', value: false }, { id: 'paper', label: 'Background colour', type: 'color', value: '#ffffff', when: (o) => !!o.fill }, { id: 'pad', label: 'Space around it', type: 'range', value: 0, min: 0, max: 40, step: 5, unit: '%' }],
  async run([file], o) {
    const c = await open(file), make = (n: number, solid = false) => { const s = canvas(n, n), x = pen(s), m = Math.round((n * Number(o.pad)) / 200); if (o.fill || solid) { x.fillStyle = o.fill ? String(o.paper) : '#ffffff'; x.fillRect(0, 0, n, n) } x.drawImage(square(c, n - 2 * m), m, m); return s }, big = make(512), png = (n: number, solid = false) => native(make(n, solid), 'png'), t = (s: string, type: string) => new Blob([s], { type }), color = o.fill ? String(o.paper) : '#ffffff'
    return [
      { name: 'favicon.ico', blob: await ico(big, [16, 32, 48]), note: '16, 32 and 48 pixels' }, { name: 'apple-touch-icon.png', blob: await png(180, true), note: 'iPhone and iPad' }, { name: 'icon-192.png', blob: await png(192), note: 'Android' }, { name: 'icon-512.png', blob: await native(big, 'png'), note: 'Android and app stores' },
      { name: 'site.webmanifest', blob: t(JSON.stringify({ name: String(o.name), short_name: String(o.name).slice(0, 12), icons: [192, 512].map((n) => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })), theme_color: color, background_color: color, display: 'browser' }, null, 2), 'application/manifest+json') },
      { name: 'paste-into-head.html', blob: t('<link rel="icon" href="/favicon.ico" sizes="48x48">\n<link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n<link rel="manifest" href="/site.webmanifest">\n', 'text/html'), note: 'The HTML for your page' },
    ]
  },
}

async function clean(files: File[]) {
  const outs = []
  for (const f of files) {
    const b = await bytes(f), kind = sniff(b), s = strip(b)
    if (s) outs.push({ name: `${stem(f.name)}-clean.${kind}`, blob: new Blob([s as BlobPart], { type: MIME[kind] }), note: s.length < b.length ? `${b.length - s.length < 1000 ? `${b.length - s.length} bytes` : `${Math.round((b.length - s.length) / 1000)} KB`} of details removed` : 'There were no hidden details' })
    else { const to = kind === 'gif' || kind === 'svg' || kind === 'ico' ? 'png' : 'jpg'; outs.push({ name: `${stem(f.name)}-clean.${to}`, blob: await write(await open(f), to, 0.95), note: `Saved as a new ${to.toUpperCase()}` }) }
  }
  return outs
}
export const removeExif: Tool = { action: 'Remove details', run: clean }

const SAY: Record<string, string> = { Make: 'Camera maker', Model: 'Camera', LensModel: 'Lens', DateTimeOriginal: 'Taken on', CreateDate: 'Saved on', ModifyDate: 'Changed on', ExposureTime: 'Shutter speed', FNumber: 'Aperture', ISO: 'ISO', FocalLength: 'Focal length', FocalLengthIn35mmFormat: 'Focal length (35 mm)', Flash: 'Flash', Software: 'Software', Artist: 'Photographer', Copyright: 'Copyright', ImageDescription: 'Description', GPSAltitude: 'Height above sea', Orientation: 'Which way up', ColorSpace: 'Colour space' }
export const viewer: Tool = {
  action: 'Save a clean copy',
  async stage(host, [file]) {
    const c = await open(file), k = Math.min(1, 700 / Math.max(c.width, c.height)), pic = scaled(c, c.width * k, c.height * k); pic.style.maxWidth = '100%'; pic.style.maxHeight = '18rem'; pic.style.width = 'auto'
    const { default: exifr } = await import('exifr'); let d: Record<string, any> = {}; try { d = (await exifr.parse(await file.arrayBuffer(), { tiff: true, exif: true, gps: true, xmp: true, iptc: true, icc: false } as any)) ?? {} } catch { /* no details */ }
    const say = (n: string, v: any): string => v instanceof Date ? v.toLocaleString() : n === 'ExposureTime' ? (v < 1 ? `1/${Math.round(1 / v)} s` : `${v} s`) : n === 'FNumber' ? `f/${v}` : n.startsWith('FocalLength') ? `${v} mm` : n === 'GPSAltitude' ? `${Math.round(v)} m` : String(v)
    const rows: [string, string | Node][] = [['Size', `${c.width} × ${c.height} pixels`]]
    if (typeof d.latitude === 'number' && isFinite(d.latitude)) rows.push(['Location', el('a', { href: `https://www.openstreetmap.org/?mlat=${d.latitude}&mlon=${d.longitude}#map=16/${d.latitude}/${d.longitude}`, target: '_blank', rel: 'noopener noreferrer' }, `${d.latitude.toFixed(5)}, ${d.longitude.toFixed(5)} (open a map)`)])
    for (const [n, label] of Object.entries(SAY)) if (d[n] != null && d[n] !== '') rows.push([label, say(n, d[n])])
    const extra = Object.entries(d).filter(([n, v]) => !(n in SAY) && !/^GPS|latitude|longitude/.test(n) && (typeof v === 'string' || typeof v === 'number') && String(v).length < 200), table = (r: [string, string | Node][]) => el('dl', { style: { display: 'grid', gridTemplateColumns: 'minmax(8rem, auto) minmax(0, 1fr)', gap: '.5rem 1.2rem' } }, ...r.flatMap(([a, b]) => [el('dt', { style: { fontWeight: '600' } }, a), el('dd', { style: { overflowWrap: 'anywhere' } }, b)]))
    host.replaceChildren(pic, el('p', { role: 'status', style: { margin: '1rem 0', fontWeight: '600' } }, d.latitude ? 'This photo says where it was taken.' : rows.length > 1 ? 'This photo carries some details, but no location.' : 'There are no hidden details in this picture.'), table(rows), extra.length && el('details', { style: { marginTop: '1rem' } }, el('summary', { style: { cursor: 'pointer', fontWeight: '600', padding: '.6rem 0' } }, `${extra.length} more`), table(extra.map(([a, b]) => [a.replace(/([a-z])([A-Z])/g, '$1 $2'), String(b)]))) || '')
    return { get: () => null }
  }, run: clean,
}

const hex = (p: ArrayLike<number>) => '#' + [p[0], p[1], p[2]].map((n) => n.toString(16).padStart(2, '0')).join('')
export function hsl(r: number, g: number, b: number) { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, h = d ? (M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 : 0; return `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)` }
export const picker: Tool<string[]> = {
  action: 'Save palette',
  async stage(host, [file]) {
    const c = await open(file), x = pen(c), { quantize } = await import('gifenc'), k = Math.min(1, 200 / Math.max(c.width, c.height)), s = scaled(c, c.width * k, c.height * k), d = pen(s).getImageData(0, 0, s.width, s.height).data, solid: number[] = []; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) solid.push(d[i], d[i + 1], d[i + 2], 255)
    if (!solid.length) throw new Friendly('This picture is completely see-through.')
    const pal = quantize(new Uint8ClampedArray(solid), 8, { format: 'rgb565' }).map(hex), chosen: string[] = [], v = scaled(c, c.width * Math.min(1, 1600 / c.width), c.height * Math.min(1, 1600 / c.width)), board = el('div.board', { tabIndex: 0, role: 'application', 'aria-label': 'Picture. Move with the arrow keys and press Enter to take a colour.' }), dot = el('div', { style: { position: 'absolute', width: '1.6rem', height: '1.6rem', margin: '-.8rem 0 0 -.8rem', borderRadius: '50%', border: '3px solid #fff', boxShadow: '0 0 0 2px #06213f', pointerEvents: 'none' }, hidden: true })
    const told = el('p', { role: 'status', style: { margin: '1rem 0', fontWeight: '600' } }, 'Click the picture to take a colour.'), row = (label: string, list: string[]) => el('div', { style: { marginTop: '1rem' } }, el('p', { style: { fontWeight: '600', marginBottom: '.4rem' } }, label), el('div.row', { style: { gap: '.5rem' } }, ...list.map((h) => el('button.tiny', { type: 'button', 'aria-label': `Copy ${h}`, style: { background: h, minWidth: '5.4rem', color: parseInt(h.slice(1, 3), 16) * 0.299 + parseInt(h.slice(3, 5), 16) * 0.587 + parseInt(h.slice(5), 16) * 0.114 > 140 ? '#06213f' : '#fff', border: '1px solid var(--line)' }, onclick: () => copy(h) }, h)))), mine = el('div'), copy = async (h: string) => { try { await navigator.clipboard.writeText(h); told.textContent = `${h} copied.` } catch { told.textContent = h } }
    v.style.maxHeight = '32rem'; v.style.cursor = 'crosshair'; v.className = 'checker'; board.append(v, dot); let px = 0.5, py = 0.5
    const take = () => { const p = x.getImageData(Math.min(c.width - 1, Math.floor(px * c.width)), Math.min(c.height - 1, Math.floor(py * c.height)), 1, 1).data, h = hex(p); dot.hidden = false; dot.style.left = `${px * 100}%`; dot.style.top = `${py * 100}%`; dot.style.background = h; if (!chosen.includes(h)) chosen.unshift(h); mine.replaceChildren(row('Your colours', chosen.slice(0, 12))); copy(h).then(() => (told.textContent = `${h}, rgb(${p[0]} ${p[1]} ${p[2]}), ${hsl(p[0], p[1], p[2])}${/copied/.test(told.textContent ?? '') ? '. HEX copied.' : ''}`)) }
    v.onclick = (e) => { const r = v.getBoundingClientRect(); px = (e.clientX - r.left) / r.width; py = (e.clientY - r.top) / r.height; take() }
    board.onkeydown = (e) => { const m = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key]; if (m) { e.preventDefault(); const n = e.shiftKey ? 0.05 : 0.005; px = Math.max(0, Math.min(0.999, px + m[0] * n)); py = Math.max(0, Math.min(0.999, py + m[1] * n)); dot.hidden = false; dot.style.left = `${px * 100}%`; dot.style.top = `${py * 100}%` } else if (e.key === 'Enter') { e.preventDefault(); take() } }
    host.replaceChildren(board, told, row('Main colours', pal), mine); return { get: () => [...new Set([...chosen, ...pal])] }
  },
  async run([file], _, __, list) { return [{ name: `${stem(file.name)}-colours.css`, blob: new Blob([`:root {\n${list.map((h, i) => `  --colour-${i + 1}: ${h};`).join('\n')}\n}\n`], { type: 'text/css' }), note: `${list.length} colours` }] },
}

import { expect, test } from 'vitest'
import { strip } from './strip'
import { sniff } from './image'
const seg = (m: number, body: number[]) => [0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255, ...body], s = (t: string) => [...t].map((c) => c.charCodeAt(0))
const has = (b: Uint8Array, t: string) => Buffer.from(b).includes(t)
test('JPEG: location and notes go, colour profile and picture stay, hidden tail goes', () => {
  const scan = [0xff, 0xda, 0, 2, 1, 2, 0xff, 0, 3, 0xff, 0xd9], j = new Uint8Array([0xff, 0xd8, ...seg(0xe0, s('JFIF\0')), ...seg(0xe1, s('http://ns.adobe.com/xap SECRET')), ...seg(0xe2, s('ICC_PROFILE\0sRGB')), ...seg(0xe2, s('MPF\0SECRET')), ...seg(0xed, s('SECRET')), ...seg(0xfe, s('SECRET')), ...seg(0xdb, [1, 2]), ...scan, ...s('SECRET')]), o = strip(j)!
  expect(has(o, 'SECRET')).toBe(false); expect(has(o, 'ICC_PROFILE')).toBe(true); expect([...o.slice(-scan.length)]).toEqual(scan)
})
test('PNG: text chunks go', () => { const c = (t: string, d: string) => [0, 0, 0, d.length, ...s(t), ...s(d), 0, 0, 0, 0], o = strip(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...c('IHDR', 'x'), ...c('tEXt', 'SECRET'), ...c('eXIf', 'SECRET'), ...c('IDAT', 'pix'), ...c('IEND', '')]))!; expect(has(o, 'SECRET')).toBe(false); expect(has(o, 'IDATpix')).toBe(true) })
test('WebP: details go and the size and flags are put right', () => { const c = (t: string, d: number[]) => [...s(t), d.length, 0, 0, 0, ...d], o = strip(new Uint8Array([...s('RIFF'), 0, 0, 0, 0, ...s('WEBP'), ...c('VP8X', [0x2c, 0, 0, 0, 0, 0, 0, 0, 0, 0]), ...c('VP8 ', [1, 2]), ...c('EXIF', s('SECRET')), ...c('XMP ', s('SECRET'))]))!; expect(has(o, 'SECRET')).toBe(false); expect(o[20]).toBe(0x20); expect(new DataView(o.buffer).getUint32(4, true)).toBe(o.length - 8) })
test('a file is known by its contents, not its name', () => { expect(sniff(new Uint8Array(s('\0\0\0\x18ftypheic\0\0\0\0mif1')))).toBe('heic'); expect(sniff(new Uint8Array(s('<?xml version="1.0"?><svg xmlns="x">')))).toBe('svg'); expect(sniff(new Uint8Array(s('hello')))).toBe('') })

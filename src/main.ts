import { startHub, startTool, type Thumb } from './kit/app'
import type { Tool } from './kit/types'
import { site } from './catalog'

const convert = () => import('./tools/convert'), motion = () => import('./tools/motion'), shape = () => import('./tools/shape'), details = () => import('./tools/details')
const to = (kind: string, start?: number, clear?: boolean) => async () => (await convert()).pair(kind, start, clear)
const code: Record<string, () => Promise<Tool>> = {
  'image-converter': async () => (await convert()).any, 'heic-to-jpg': to('jpg'), 'heic-to-png': to('png'), 'webp-to-jpg': to('jpg', 90, true), 'webp-to-png': to('png'), 'png-to-jpg': to('jpg', 90, true), 'jpg-to-png': to('png'), 'jpg-to-webp': to('webp', 80), 'png-to-webp': to('webp', 90), 'avif-to-jpg': to('jpg', 90, true), 'jpg-to-avif': to('avif', 75), 'tiff-to-jpg': to('jpg', 90, true),
  'jfif-to-jpg': async () => (await convert()).jfif, 'svg-to-png': async () => (await convert()).svgToPng, 'png-to-svg': async () => (await convert()).toSvg, 'image-to-base64': async () => (await convert()).base64,
  'gif-to-images': async () => (await motion()).split, 'gif-maker': async () => (await motion()).maker, 'video-to-gif': async () => (await motion()).video,
  'resize-image': async () => (await shape()).resize, 'compress-image': async () => (await shape()).compress, 'crop-image': async () => (await shape()).crop, 'rotate-image': async () => (await shape()).rotate, 'round-corners': async () => (await shape()).round, 'split-image': async () => (await shape()).split,
  'combine-images': async () => (await shape()).combine, 'watermark-image': async () => (await shape()).watermark, 'image-filters': async () => (await shape()).filters, 'blur-image': async () => (await shape()).blur,
  'favicon-generator': async () => (await details()).favicon, 'remove-exif': async () => (await details()).removeExif, 'exif-viewer': async () => (await details()).viewer, 'color-picker': async () => (await details()).picker,
}
const thumb: Thumb = async (file) => {
  if (!/^image\/(jpeg|png|webp|gif|avif|svg|bmp|x-icon)/.test(file.type)) throw 0
  const i = new Image(); i.src = URL.createObjectURL(file); i.alt = ''; await i.decode(); return i
}
const slug = document.querySelector<HTMLElement>('main')!.dataset.tool
if (slug) startTool(site, site.tools.find((t) => t.slug === slug)!, code[slug], thumb)
else startHub(site)
export { code }

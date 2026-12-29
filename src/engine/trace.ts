import tracer from 'imagetracerjs'
import { pen, scaled, type Canvas } from './image'
export function trace(c: Canvas, colours: number, detail: string): Blob {
  const most = detail === 'high' ? 1600 : detail === 'low' ? 500 : 1000, k = Math.min(1, most / Math.max(c.width, c.height)); if (k < 1) c = scaled(c, c.width * k, c.height * k)
  const svg: string = tracer.imagedataToSVG(pen(c).getImageData(0, 0, c.width, c.height), { numberofcolors: colours, pathomit: detail === 'high' ? 4 : detail === 'low' ? 20 : 8, ltres: 1, qtres: 1, colorsampling: 2, colorquantcycles: 3, strokewidth: 1, roundcoords: 1, viewbox: true, desc: false, blurradius: detail === 'low' ? 1 : 0 })
  return new Blob([svg], { type: 'image/svg+xml' })
}

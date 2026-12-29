declare module 'gifenc' {
  export function GIFEncoder(): { writeFrame(i: Uint8Array, w: number, h: number, o: object): void; finish(): void; bytes(): Uint8Array }
  export function quantize(d: Uint8ClampedArray, n: number, o?: object): number[][]
  export function applyPalette(d: Uint8ClampedArray, p: number[][], f?: string): Uint8Array
}
declare module 'imagetracerjs' { const t: { imagedataToSVG(d: ImageData, o: object): string }; export default t }

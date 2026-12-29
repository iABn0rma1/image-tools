# Image tools

33 free image tools that run in the browser: convert HEIC, WebP, AVIF, GIF and more, resize, compress, crop, blur and clean photos. Pictures are never uploaded.

**Use them at [tools.iabnormal.com/image](https://tools.iabnormal.com/image).** No sign-up, no adverts, no watermark.

## Run it yourself

```sh
npm install
npm run build    # writes one HTML page per tool into dist/, to be served under /image
```

## How it's put together

- `src/catalog.ts` is what each page says. `src/tools/` is what each tool does, loaded only when its page opens.
- `src/kit/` is the page around the tools: dropping files, options, progress and downloads. The PDF and image tools share it.
- `scripts/prerender.mjs` writes the pages, so search engines see all of the text.
- To add a tool, add its page to the catalog, its code to `src/tools/`, and a line to `src/main.ts`.

## Built with

- [heic-to](https://github.com/hoppergee/heic-to) (LGPL-3.0, built on libheif) opens HEIC. It is loaded as its own unmodified file
- [@jsquash/avif](https://github.com/jamsinclair/jSquash) (Apache-2.0) writes AVIF
- [gifenc](https://github.com/mattdesl/gifenc) and [gifuct-js](https://github.com/matt-way/gifuct-js) (MIT) write and read GIFs
- [UTIF2](https://github.com/photopea/UTIF.js) (MIT) handles TIFF
- [ImageTracer.js](https://github.com/jankovicsandras/imagetracerjs) (Unlicense) traces SVGs
- [exifr](https://github.com/MikeKovarik/exifr) and [fflate](https://github.com/101arrowz/fflate) (MIT) read photo details and pack ZIPs

If these saved you time, you can [buy me a coffee](https://buymeacoffee.com/iabnormal). MIT licensed.

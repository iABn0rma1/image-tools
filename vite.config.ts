import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
export default defineConfig({
  base: '/image/', build: { target: 'es2022', chunkSizeWarningLimit: 4000 }, worker: { format: 'es' },
  // The several-threads AVIF writer needs special server headers, so only the ordinary one is shipped
  resolve: { alias: [{ find: /^.*avif_enc_mt\.js$/, replacement: fileURLToPath(new URL('node_modules/@jsquash/avif/codec/enc/avif_enc.js', import.meta.url)) }] },
})

import { build } from 'esbuild'

await build({
  entryPoints: ['src/extension/background.ts', 'src/extension/content.ts'],
  outdir: 'dist',
  bundle: true,
  format: 'iife',
  target: 'chrome116',
  sourcemap: false,
  logLevel: 'info',
})

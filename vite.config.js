import { defineConfig } from 'vite';

/**
 * One page, one bundle.
 *
 * The build emits a single classic script instead of ES modules with
 * code-splitting. That shape comes from the days when this repo also produced
 * a double-clickable `Scoreboard.html` — module scripts are the one thing
 * browsers refuse to run over `file://`, a plain script runs there fine.
 *
 * That file is gone. The shape stays because it is what the deployed site has
 * been built from all along, and reshaping the bundle is something to test
 * against a taping rather than change in passing. It is also why the build
 * warns about a chunk over 500 kB — the whole app, three.js included, is that
 * one chunk.
 *
 * Asset names carry a content hash so a redeploy can never serve a cached
 * photo or stylesheet left over from the previous taping.
 */
export default defineConfig({
  build: {
    assetsInlineLimit: 4096,
    cssCodeSplit: false,
    modulePreload: { polyfill: false },
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'assets/app-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});

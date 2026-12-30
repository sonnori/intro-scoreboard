import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  build: {
    // three.js is ~600 kB of the bundle and only อารีน่านีออน needs it, so the
    // stage is imported dynamically (see ui/board/Stage.jsx) and lands in its
    // own chunk. A สกอร์แบทเทิล board never downloads it at all.
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
        },
      },
    },
  },
});

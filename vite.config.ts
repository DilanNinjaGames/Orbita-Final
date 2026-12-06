import { defineConfig } from 'vite';

/**
 * Nombre del repositorio en GitHub. CAMBIAR aquí si el repo tiene otro nombre.
 * GitHub Pages sirve el sitio en https://<usuario>.github.io/<NOMBRE_REPO>/,
 * por eso Vite necesita `base` para que los assets se resuelvan bien.
 */
const NOMBRE_REPO = 'Orbita-Final';

export default defineConfig({
  base: `/${NOMBRE_REPO}/`,
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        // Three.js en su propio chunk: carga más ordenada.
        manualChunks: { three: ['three'] },
      },
    },
  },
});

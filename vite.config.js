import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Builds everything into one docs/index.html, which GitHub Pages can serve as it is.
export default defineConfig({
  root: 'src',
  base: './',
  publicDir: false,
  plugins: [viteSingleFile()],
  build: { outDir: '../docs', emptyOutDir: false, target: 'es2020', chunkSizeWarningLimit: 2000 },
});

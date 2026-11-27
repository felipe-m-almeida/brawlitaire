import { defineConfig } from 'vite';

// base relativo para o build funcionar no GitHub Pages (servido em /brawlitaire/).
export default defineConfig({
  base: './',
  server: { port: 8766, strictPort: true },
});

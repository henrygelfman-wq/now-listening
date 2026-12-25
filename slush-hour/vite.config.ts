import { defineConfig } from 'vite';
// relative base: the build works from any folder on GitHub Pages
export default defineConfig({ base: './', build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 } });

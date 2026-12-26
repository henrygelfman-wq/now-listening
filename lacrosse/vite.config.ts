import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
export default defineConfig({ base: './', plugins: [viteSingleFile()], assetsInclude: ['**/*.bin'], build: { target: 'es2022', chunkSizeWarningLimit: 5000 }, server: { port: 5173, hmr: false, watch: { ignored: ['**/tools/**', '**/shots/**', '**/dist/**'] } } });

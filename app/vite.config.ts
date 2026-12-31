import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// npm run build:celular: as telas da Academia para dentro do app Android (android/), sem o Tauri
const mobile = {
  base: './',
  resolve: { alias: { '@tauri-apps/api/core': fileURLToPath(new URL('./src/mobile/device.ts', import.meta.url)) } },
  build: { target: 'es2022', outDir: '../android/build/www', assetsDir: '', // sem subpasta: o aapt2 no Windows grava a barra invertida
    emptyOutDir: true, rollupOptions: { input: 'mobile.html' } },
};

export default defineConfig(({ mode }) => ({
  plugins: [svelte()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  build: { target: 'es2022' },
  ...(mode === 'celular' ? mobile : {}),
}));

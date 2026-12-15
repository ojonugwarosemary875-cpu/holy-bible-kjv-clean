import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative asset paths are required for the Capacitor Android WebView.
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});

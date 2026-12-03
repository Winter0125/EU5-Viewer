import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Relative base './' ensures seamless deployment on both GitHub Pages subpaths (/EU5-Viewer/) and custom domains
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          xyflow: ['@xyflow/react', '@dagrejs/dagre'],
        },
      },
    },
  },
});

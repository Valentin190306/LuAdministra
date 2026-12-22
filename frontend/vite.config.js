import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '',
  build: {
    outDir: '../backend/src/main/resources/static',
    emptyOutDir: true,
    // exceljs se carga dinámicamente solo al exportar (chunk ~940 kB).
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('/exceljs/')) return 'exceljs';
          if (id.includes('/react-hook-form/')) return 'react-hook-form';
          if (id.includes('/@tanstack/')) return 'tanstack-query';
          if (id.includes('/@radix-ui/') || id.includes('/@floating-ui/')) return 'radix';
          if (id.includes('/react-router')) return 'router';
          if (id.includes('/react-dom/') || id.includes('/react/') || id.includes('/scheduler/')) return 'react';
          return 'vendor';
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
});

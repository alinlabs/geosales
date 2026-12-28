import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [tailwindcss(), reactRouter()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
    dedupe: ['react', 'react-dom', 'react-router', 'react-router/dom'],
  },
  optimizeDeps: {
    include: [
      'react',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'react-dom',
      'react-dom/client',
      'react-router',
      'react-router/dom',
      'isbot',
      'lucide-react',
      'zod',
      'leaflet',
      'exceljs',
      'jspdf',
      'jspdf-autotable',
    ],
  },
  ssr: {
    noExternal: [
      /^(?!(node:|react$|react\/|react-dom$|react-dom\/|react-router$|react-router\/|@react-router\/|exceljs|jspdf|leaflet|pdfjs-dist))/,
    ],
  },
  server: {
    // HMR is disabled in AI Studio via DISABLE_HMR env var.
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {},
  },
});

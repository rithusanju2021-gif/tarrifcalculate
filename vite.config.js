import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawApiBase = (env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api').trim();
  const proxyTarget = rawApiBase.startsWith('http')
    ? rawApiBase.replace(/\/api\/?$/, '')
    : 'http://127.0.0.1:8000';

  return {
    plugins: [react()],
    build: {
      outDir: 'dist',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
              return 'vendor';
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'ui';
            }
            if (id.includes('node_modules/jspdf')) {
              return 'pdf';
            }
          },
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
          secure: false,
        },
      },
    },
    define: {
      __APP_VERSION__: JSON.stringify('3.0.0'),
    },
  };
});

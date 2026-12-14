import {defineConfig, loadEnv} from 'vite';
import react from '@vitejs/plugin-react';
import {localVkCallback} from './vite-vk-callback.js';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), 'MATCHFLOW_');
  const target = process.env.MATCHFLOW_BACKEND_URL || env.MATCHFLOW_BACKEND_URL || 'http://localhost:8080';
  const proxy = {
    '/api': {target, changeOrigin: true},
    '/media': {target, changeOrigin: true},
    '/ws': {target, changeOrigin: true, ws: true, rewriteWsOrigin: true},
  };
  return {plugins: [react(), localVkCallback(target)], server: {host: '127.0.0.1', port: 5173, strictPort: true, proxy}, preview: {host: '127.0.0.1', proxy}};
});

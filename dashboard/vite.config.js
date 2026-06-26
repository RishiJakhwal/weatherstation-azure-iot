import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// During `npm run dev`, proxy /api/* to the local Azure Functions host (func start)
export default defineConfig({
    plugins: [react()],
    server: {
        port: 5173,
        proxy: {
            '/api': {
                target: 'http://localhost:7071',
                changeOrigin: true
            }
        }
    }
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// La API vive en el Worker local; en Pages la reenvía la Pages Function (mismo origen).
// E2E_API_PORT cambia el puerto del Worker (los e2e usan puertos propios). El preview también la proxea para que los e2e usen la API real.
const proxy = {
  '/api': {
    target: `http://localhost:${process.env.E2E_API_PORT ?? '8787'}`,
    ws: true,
    // WebKit no guarda cookies Secure llegadas por http://localhost (Chromium sí): solo en este proxy local
    // (nunca en Pages) se les quita Secure para que los e2e anden también en WebKit.
    configure: (server: { on: (event: 'proxyRes', listener: (res: { headers: Record<string, unknown> }) => void) => void }) => {
      server.on('proxyRes', (res) => {
        const cookies = res.headers['set-cookie'];
        if (Array.isArray(cookies)) res.headers['set-cookie'] = cookies.map((line) => String(line).replace(/;\s*Secure/gi, ''));
      });
    },
  },
};

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
});

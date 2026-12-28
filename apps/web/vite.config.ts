import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// La API vive en el Worker local; en Pages la reenvía la Pages Function (mismo origen).
// El preview también la proxea para que los e2e usen la API real.
const proxy = { '/api': { target: 'http://localhost:8787', ws: true } };

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
});

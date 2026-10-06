import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Calls to /api go to the FastAPI backend on port 8000.
// host: true lets a phone on the same Wi-Fi open the app, so Passport QR codes work when scanned.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, host: true, allowedHosts: true, proxy: { '/api': 'http://127.0.0.1:8000' } },
})

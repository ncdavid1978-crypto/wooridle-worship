import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { handleApiRequest } from './server/apiHandler.js'

function contiApiPlugin() {
  return {
    name: 'selah-conti-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        const handled = await handleApiRequest(req, res)
        if (!handled) next()
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), contiApiPlugin()],
  optimizeDeps: {
    include: ['pptxgenjs'],
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
})

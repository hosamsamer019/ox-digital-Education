/// <reference types="vitest" />
import { defineConfig } from 'vitest/config'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'


function figmaAssetResolver() {
  return {
    name: 'figma-asset-resolver',
    resolveId(id: string) {
      if (id.startsWith('figma:asset/')) {
        const filename = id.replace('figma:asset/', '')
        return path.resolve(__dirname, 'src/assets', filename)
      }
    },
  }
}

export default defineConfig({
  optimizeDeps: {
    include: ['@shared/utils/dist/academicConfig']
  },
  plugins: [
    figmaAssetResolver(),
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],

  server: {
    host: '127.0.0.1',
    port: parseInt(process.env.PORT || '5173'),
    allowedHosts: true,
    hmr: true,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
    proxy: {
      '/api/auth': {
        target: process.env.VITE_AUTH_API_TARGET || 'http://127.0.0.1:4001',
        changeOrigin: true,
        secure: false,
      },
      '/api/ai': {
        target: process.env.VITE_AI_API_TARGET || 'http://127.0.0.1:4003',
        changeOrigin: true,
        secure: false,
      },
      '/api/courses': {
        target: process.env.VITE_COURSE_API_TARGET || 'http://127.0.0.1:4004',
        changeOrigin: true,
        secure: false,
      },
      '/api/homework': {
        target: process.env.VITE_COURSE_API_TARGET || 'http://127.0.0.1:4004',
        changeOrigin: true,
        secure: false,
      },
      '/api/exams': {
        target: process.env.VITE_COURSE_API_TARGET || 'http://127.0.0.1:4004',
        changeOrigin: true,
        secure: false,
      },
      '/api/questions': {
        target: process.env.VITE_COURSE_API_TARGET || 'http://127.0.0.1:4004',
        changeOrigin: true,
        secure: false,
      },
      '/api/assessments': {
        target: process.env.VITE_COURSE_API_TARGET || 'http://127.0.0.1:4004',
        changeOrigin: true,
        secure: false,
      },
      '/api/upload': {
        target: process.env.VITE_COURSE_API_TARGET || 'http://127.0.0.1:4004',
        changeOrigin: true,
        secure: false,
      },
      '/api/payments': {
        target: process.env.VITE_COURSE_API_TARGET || 'http://127.0.0.1:4004',
        changeOrigin: true,
        secure: false,
      },
      '/api/analytics': {
        target: process.env.VITE_ANALYTICS_API_TARGET || 'http://127.0.0.1:4005',
        changeOrigin: true,
        secure: false,
      },
      '/api': {
        target: process.env.VITE_BACKEND_PROXY_URL || 'http://127.0.0.1:4002',
        changeOrigin: true,
        secure: false,
      },
      '/socket.io': {
        target: process.env.VITE_COURSE_API_TARGET || 'http://127.0.0.1:4004',
        changeOrigin: true,
        secure: false,
        ws: true,
      },
      '/uploads': {
        target: process.env.VITE_COURSE_API_TARGET || 'http://127.0.0.1:4004',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: path.resolve(__dirname, './src/test/setup.ts'),
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
})

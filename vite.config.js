import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The Gemini key may be named VITE_GEMINI_API_KEY or GEMINI_KEY (in .env.local or the host's
// environment). Either way it is exposed to the browser bundle as VITE_GEMINI_API_KEY.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const geminiKey = env.VITE_GEMINI_API_KEY || env.GEMINI_KEY || ''
  return {
    plugins: [react(), tailwindcss()],
    define: { 'import.meta.env.VITE_GEMINI_API_KEY': JSON.stringify(geminiKey) }
  }
})

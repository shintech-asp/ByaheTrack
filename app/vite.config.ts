import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative asset paths, so the build works inside the Android app and from any folder of the website.
  base: './',
  plugins: [react()],
})

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 5210, strictPort: false },
  // 3D 묶음(three)은 지연 로딩이라 첫 화면과 무관
  build: { chunkSizeWarningLimit: 1100 },
})

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  build: { license: { fileName: 'THIRD-PARTY.md' } },
  server: { fs: { deny: ['**/.env*', '**/.git/**', '**/.foundry/**', '**/server/**', '**/*.pem'] } },
})

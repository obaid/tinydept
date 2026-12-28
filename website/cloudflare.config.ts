import { defineConfig } from 'cf/config'
export default defineConfig({
  worker: {
    name: 'tinydept',
    compatibilityDate: '2026-12-18',
    domains: ['tinydept.dev'],
    assets: { notFoundHandling: '404-page' },
    workersDev: false,
    previewUrls: false,
  },
})

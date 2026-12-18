import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { staticSeo } from './scripts/static-seo.js'

export default defineConfig(({ mode }) => ({
  base: './',
  appType: 'mpa',
  plugins: [vue(), staticSeo(loadEnv(mode, process.cwd(), 'SITE_').SITE_URL)],
}))

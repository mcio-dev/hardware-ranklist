import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { loadEnv } from 'vite'
import { site } from '../site.config.js'
import { staticSeo } from './static-seo.js'

const url = loadEnv('production', process.cwd(), 'SITE_').SITE_URL ?? site.url
const base = url ? new URL(url.endsWith('/') ? url : `${url}/`) : null
const readDist = (path) => readFile(new URL(`../dist/${path}`, import.meta.url), 'utf8')
const template = await readFile(new URL('../index.html', import.meta.url), 'utf8')
const plugin = staticSeo(url)
let middleware
const server = {
  config: { root: process.cwd() },
  middlewares: {
    use: (handler) => {
      middleware = handler
    },
  },
}
server.transformIndexHtml = (path, html) => plugin.transformIndexHtml(html, { path, server })
plugin.configureServer(server)

async function request(path) {
  const result = { headers: {}, body: '' }
  const response = {
    writeHead(code, headers) {
      Object.assign(result, { code, headers })
    },
    setHeader(key, value) {
      result.headers[key] = value
    },
    end(body = '') {
      result.body = body
    },
  }
  await middleware({ method: 'GET', url: path }, response, (error) => {
    throw error ?? new Error(`未匹配开发路由：${path}`)
  })
  return result
}

const sitemap = base ? await readDist('sitemap.xml') : null
assert((await readDist('404.html')).includes('<h1>404 页面未找到</h1>'))
for (const route of site.routes) {
  const html = await readDist(`${route.path}/index.html`)
  assert(html.includes(`data-kind="${route.kind}"`))
  assert(html.includes('class="boot-skeleton" aria-hidden="true"'))
  assert(html.includes('class="boot-axis"'))
  assert(!html.includes('boot-spinner'))
  assert(html.includes('href="../favicon.ico"'))
  for (const [attribute, extension] of [
    ['href', 'css'],
    ['src', 'js'],
  ]) {
    const pattern = new RegExp(`${attribute}="\\.\\./(assets/[^"/]+\\.${extension})"`, 'g')
    const assets = [...html.matchAll(pattern)]
    assert(assets.length, `${route.path} 缺少 ${extension} 入口`)
    for (const [, asset] of assets) {
      const content = await readDist(asset)
      assert(content.trim() && !/^\s*</.test(content), `静态资源内容无效：${asset}`)
    }
  }
  assert(html.includes('<title>') && html.includes('name="keywords"'))
  assert(!html.includes('<!-- seo -->') && !html.includes('<!-- boot-style -->'))
  if (base) {
    const canonical = new URL(`${route.path}/`, base).href
    assert(html.includes(`<link rel="canonical" href="${canonical}">`))
    assert(sitemap.includes(`<loc>${canonical}</loc>`))
  }
  const dev = await request(`/${route.path}/`)
  assert.equal(dev.headers['Content-Type'], 'text/html; charset=utf-8')
  assert(dev.body.includes(`data-kind="${route.kind}"`))
  const redirect = await request(`/${route.path}?test=1`)
  assert.equal(redirect.code, 302)
  assert.equal(redirect.headers.Location, `/${route.path}/?test=1`)
}
assert(template.includes('<!-- seo -->'))
const icon = await readFile(new URL('../dist/favicon.ico', import.meta.url))
assert.deepEqual([...icon.subarray(0, 4)], [0, 0, 1, 0])
console.log(
  '静态路由、入口资源、404 页面、开发中间件与网页图标检查通过' +
    (base ? '，站点地图与规范链接检查通过' : ''),
)

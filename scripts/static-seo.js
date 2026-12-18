import { readFileSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

import { site } from '../site.config.js'

const { routes } = site
const defaultPage = routes.find((route) => route.path === site.defaultRoute)

const escape = (value) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

function parseSiteUrl(value) {
  if (!value) return null
  const url = new URL(value)
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  ) {
    throw new Error('SITE_URL 必须是无查询参数、片段和凭据的 HTTP(S) 部署地址')
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/'
  return url
}

export function staticSeo(siteUrl = site.url) {
  const base = parseSiteUrl(siteUrl)
  const bootCss = readFileSync(new URL('./boot.css', import.meta.url), 'utf8')
  const canonical = (route) => new URL(`${route.path}/`, base).href

  function render(html, route, prefix) {
    const { kind, heading, description, keywords } = route
    const title = `${route.title} / ${site.name}`
    const url = base ? canonical(route) : null
    if (!html.includes('<!-- seo -->') || !html.includes('<!-- ranking -->')) {
      throw new Error('静态入口缺少 SEO 或排行榜模板占位')
    }
    return html
      .replace('<!-- boot-style -->', () => `<style>\n${bootCss}</style>`)
      .replace('<!-- seo -->', () =>
        [
          `<title>${escape(title)}</title>`,
          `<meta name="description" content="${escape(description)}">`,
          `<meta name="keywords" content="${escape(keywords)}">`,
          '<meta property="og:type" content="website">',
          `<meta property="og:site_name" content="${escape(site.name)}">`,
          '<meta property="og:locale" content="zh_CN">',
          `<meta property="og:title" content="${escape(title)}">`,
          `<meta property="og:description" content="${escape(description)}">`,
          ...(url
            ? [
                `<link rel="canonical" href="${escape(url)}">`,
                `<meta property="og:url" content="${escape(url)}">`,
              ]
            : []),
        ].join('\n    '),
      )
      .replace(
        '<!-- ranking -->',
        () => `<div id="app" data-kind="${kind}" data-route-prefix="${prefix}">
      <div class="boot-skeleton" aria-hidden="true">
        <div class="boot-header"><span></span></div>
        <div class="boot-main">
          <div class="boot-filters">
            <span></span>
            <span></span>
            <span></span>
            <span></span>
          </div>
          <div class="boot-chart">
            <span></span>
            <span class="boot-axis"></span>
            <span></span>
          </div>
        </div>
      </div>
      <noscript>
        <style>.boot-skeleton { display: none; }</style>
        <main class="boot-main">
          <h1>${escape(heading)}</h1>
          <nav aria-label="硬件天梯图">
            ${routes.map((item) => `<a href="${prefix}${escape(item.path)}/"${item === route ? ' aria-current="page"' : ''}>${escape(item.heading)}</a>`).join('\n            ')}
          </nav>
          <p>${escape(description)}</p>
          <p>启用 JavaScript 后即可查看和筛选跑分。</p>
        </main>
      </noscript>
    </div>`,
      )
  }

  return {
    name: 'static-ranking-seo',
    configureServer(server) {
      const template = resolve(server.config.root, 'index.html')
      server.middlewares.use(async (request, response, next) => {
        if (!['GET', 'HEAD'].includes(request.method)) return next()
        const { pathname, search } = new URL(request.url, 'http://localhost')
        const route = routes.find((item) =>
          [`/${item.path}`, `/${item.path}/`, `/${item.path}/index.html`].includes(pathname),
        )
        if (!route) return next()
        if (pathname === `/${route.path}`) {
          response.writeHead(302, { Location: `${pathname}/${search}` })
          return response.end()
        }
        try {
          const html = await readFile(template, 'utf8')
          const result = await server.transformIndexHtml(request.url, html)
          response.setHeader('Content-Type', 'text/html; charset=utf-8')
          response.end(request.method === 'HEAD' ? undefined : result)
        } catch (error) {
          next(error)
        }
      })
    },
    transformIndexHtml(html, context) {
      if (!context.server) return html
      const route = routes.find((item) => context.path.startsWith(`/${item.path}/`))
      return render(html, route ?? defaultPage, route ? '../' : './')
    },
    async writeBundle({ dir }) {
      const entry = resolve(dir, 'index.html')
      const html = await readFile(entry, 'utf8')
      // 复用 Vite 编译后的资源引用，子路由仅调整相对路径。
      const nested = html.replace(/\b(src|href)="\.\//g, '$1="../')
      for (const route of routes) {
        const folder = resolve(dir, route.path)
        await mkdir(folder, { recursive: true })
        await writeFile(resolve(folder, 'index.html'), render(nested, route, '../'))
      }
      await writeFile(entry, render(html, defaultPage, './'))
      if (!base) return
      const urls = routes.map((route) => `  <url><loc>${escape(canonical(route))}</loc></url>`)
      await writeFile(
        resolve(dir, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
      )
      if (base.pathname === '/') {
        await writeFile(
          resolve(dir, 'robots.txt'),
          `User-agent: *\nAllow: /\nSitemap: ${new URL('sitemap.xml', base).href}\n`,
        )
      }
    },
  }
}

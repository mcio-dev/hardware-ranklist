import { expect, test } from '@playwright/test'
import { site } from '../../site.config.js'

test('静态路由在应用脚本加载前只显示骨架', async ({ page }) => {
  await page.route('**/assets/index-*.js', (route) => route.abort())
  for (const path of ['cpu', 'gpu']) {
    await page.goto(`/${path}/`)
    await expect(page).toHaveTitle(new RegExp(`^${path.toUpperCase()} 天梯图`))
    await expect(page.locator('.boot-header')).toHaveCSS('background-color', 'rgb(18, 23, 42)')
    await expect(page.locator('.boot-filters span').first()).toBeVisible()
    await expect(page.locator('.boot-axis')).toBeVisible()
    await expect(page.locator('.boot-skeleton')).toHaveText('')
    await expect(page.getByRole('heading')).toHaveCount(0)
    await expect(page.getByRole('navigation')).toHaveCount(0)
    await expect(page.getByRole('status')).toHaveCount(0)
    await expect(page.getByText('正在加载天梯图')).toBeHidden()
    await expect(page.locator('meta[name="keywords"]')).toHaveAttribute(
      'content',
      /桌面端.*移动端/,
    )
    const icon = await page.locator('link[rel="icon"]').getAttribute('href')
    const response = await page.request.get(new URL(icon, page.url()).href)
    expect(response.ok()).toBe(true)
    expect([...(await response.body()).subarray(0, 4)]).toEqual([0, 0, 1, 0])
  }
})

test('页眉图标、系统主题与手动主题在静态路由间生效', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/cpu/')
  const html = page.locator('html')
  const nav = page.locator('.topbar nav')
  await expect(html).toHaveCSS('background-color', 'rgb(16, 21, 34)')
  await expect(page.locator('.plot')).toHaveCSS('background-color', 'rgb(23, 30, 46)')
  await expect(nav.getByRole('link', { name: '天梯图' })).toHaveCount(0)
  if (site.githubUrl) {
    await expect(nav.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      site.githubUrl,
    )
  } else {
    await expect(nav.getByRole('button', { name: 'GitHub' })).toBeDisabled()
  }
  await nav.getByRole('button', { name: '数据来源' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveCSS('background-color', 'rgb(23, 30, 46)')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document)
    document.startViewTransition = (update) => {
      const transition = start(update)
      transition.ready.then(() => {
        document.documentElement.dataset.themeAnimated = 'true'
      })
      return transition
    }
  })
  await nav.getByRole('button', { name: '切换到浅色主题' }).click()
  await expect(html).toHaveAttribute('data-theme', 'light')
  await expect(html).toHaveAttribute('data-theme-animated', 'true')
  await expect(page.locator('.plot')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await page.route('**/assets/index-*.js', (route) => route.abort())
  await page.goto('/gpu/')
  await expect(html).toHaveAttribute('data-theme', 'light')
  await expect(page.locator('.boot-chart')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await page.unroute('**/assets/index-*.js')
  await page.reload()
  await nav.getByRole('button', { name: '切换到暗色主题' }).click()
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('.plot')).toHaveCSS('background-color', 'rgb(23, 30, 46)')
})

test('分数档位用实线分隔，背景大字居中并随跑分切换', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/cpu/')
  await pickMetric(page, 'Cinebench R23 / 多核')
  const plot = page.locator('.plot')
  const labels = plot.locator('.tier-label')
  const lines = plot.locator(':scope > .tier-boundary')
  await expect(labels).toHaveText(['高端', '中端', '低端'])
  await expect(lines).toHaveCount(2)
  await expect(lines.first()).toHaveCSS('border-top-style', 'solid')
  const gap = plot.locator('.tier-boundary-gap').filter({ hasText: '33,000' })
  await expect(gap).toHaveCount(1)
  const gapGeometry = await gap.evaluate((element) => {
    const scale = element.closest('.axis-bg')
    const tick = [...scale.querySelectorAll('.tick .score-label')].find(
      (label) => label.textContent === element.textContent,
    )
    const space = element.getBoundingClientRect()
    const number = tick.getBoundingClientRect()
    const line = element.parentElement
    return {
      left: number.left - space.left,
      right: space.right - number.right,
      lineStyle: getComputedStyle(line, '::before').borderTopStyle,
      centerY: space.top + space.height / 2 - (number.top + number.height / 2),
    }
  })
  expect(gapGeometry.left).toBeCloseTo(4, 1)
  expect(gapGeometry.right).toBeCloseTo(4, 1)
  expect(gapGeometry.centerY).toBeCloseTo(0, 1)
  expect(gapGeometry.lineStyle).toBe('solid')
  await expect(labels.first()).toHaveCSS('writing-mode', 'vertical-rl')
  const geometry = await plot.evaluate((element) => {
    const plot = element.getBoundingClientRect()
    const axis = element.querySelector('.axis-bg').getBoundingClientRect()
    const tick = element.querySelector('.tick')
    const edges = [...element.querySelectorAll(':scope > .tier-boundary')].map((line) => {
      const { top, height } = line.getBoundingClientRect()
      return top + height / 2
    })
    const labels = [...element.querySelectorAll('.tier-label')].map((label) => {
      const { top, height, left, right } = label.getBoundingClientRect()
      const style = getComputedStyle(label)
      return {
        centerX: (left + right) / 2,
        centerY: top + height / 2,
        behindTick: Number(style.zIndex) < Number(getComputedStyle(tick).zIndex),
        fontSize: parseFloat(style.fontSize),
        leftGap: left - axis.left,
        rightGap: axis.right - right,
      }
    })
    return {
      centerX: axis.left + axis.width / 2,
      edges: [plot.top, ...edges, plot.bottom],
      labels,
    }
  })
  for (const [index, label] of geometry.labels.entries()) {
    expect(label.behindTick).toBe(true)
    expect(label.fontSize).toBeLessThanOrEqual(88)
    expect(label.leftGap).toBeGreaterThanOrEqual(19)
    expect(label.rightGap).toBeGreaterThanOrEqual(19)
    expect(label.centerX).toBeCloseTo(geometry.centerX, 1)
    expect(label.centerY).toBeCloseTo(
      (geometry.edges[index] + geometry.edges[index + 1]) / 2,
      1,
    )
  }
  await pickMetric(page, 'Cinebench R15 / 多核')
  await expect(labels).toHaveCount(0)
  await expect(lines).toHaveCount(0)
})

test('窄屏横滑时标尺双向贴边，品牌和代际名称留在格内', async ({ page }) => {
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  })
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  await page.goto('/cpu/')
  const scroll = page.locator('.chart-scroll')
  const axis = page.locator('.axis-head')
  await expect(axis).toBeVisible()
  await expect(axis).toHaveCSS('position', 'sticky')
  await expect(scroll.locator('.axis-bg')).toHaveCSS('background-image', /linear-gradient/)
  await expect(scroll.locator('.axis-bg')).toHaveCSS('position', 'sticky')
  await expect(scroll.locator('.axis-bg .tick span').first()).toBeAttached()

  const geometry = () =>
    scroll.evaluate((area) => {
      const viewport = area.getBoundingClientRect()
      const head = area.closest('.ladder-chart').querySelector('.chart-head')
      const axis = head.querySelector('.axis-head').getBoundingClientRect()
      const scale = area.querySelector('.axis-bg').getBoundingClientRect()
      const tick = area.querySelector('.tick span').getBoundingClientRect()
      const labels = [...head.querySelectorAll('.header-label')]
        .filter((label) => label.style.getPropertyValue('--label-offset'))
        .map((label) => {
          const cell = label.parentElement.getBoundingClientRect()
          const rect = label.getBoundingClientRect()
          return {
            kind: label.parentElement.classList.contains('brand-head')
              ? 'brand'
              : 'generation',
            inside:
              rect.left >= cell.left &&
              rect.right <= cell.right &&
              rect.left >= viewport.left &&
              rect.right <= viewport.right,
          }
        })
      return {
        left: axis.left - viewport.left,
        right: viewport.right - axis.right,
        bodyOffset: scale.left - axis.left,
        tickOffset: (tick.left + tick.right - axis.left - axis.right) / 2,
        labels,
      }
    })

  await expect.poll(async () => Math.abs((await geometry()).right)).toBeLessThan(2)
  expect(Math.abs((await geometry()).bodyOffset)).toBeLessThan(2)
  expect(Math.abs((await geometry()).tickOffset)).toBeLessThan(2)
  await scroll.evaluate((area) => {
    area.scrollLeft = 90
  })
  await expect
    .poll(async () => (await geometry()).labels.map(({ kind }) => kind))
    .toEqual(expect.arrayContaining(['brand', 'generation']))
  expect((await geometry()).labels.every(({ inside }) => inside)).toBe(true)

  await scroll.evaluate((area) => {
    area.scrollLeft = (area.scrollWidth - area.clientWidth) / 2
  })
  const centered = await geometry()
  expect(Math.abs(centered.left - centered.right)).toBeLessThan(2)

  await scroll.evaluate((area) => {
    area.scrollLeft = area.scrollWidth
  })
  await expect.poll(async () => Math.abs((await geometry()).left)).toBeLessThan(2)
  expect(Math.abs((await geometry()).bodyOffset)).toBeLessThan(2)
  expect(Math.abs((await geometry()).tickOffset)).toBeLessThan(2)
})

test('窄屏筛选按行铺满，次级筛选等宽且菜单留在屏内', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await page.goto('/cpu/')
  const filters = page.getByRole('group', { name: '筛选条件' })
  const rows = await filters
    .locator('.category, .search, .benchmark-filter, .segment, .extra-filters')
    .evaluateAll((elements) =>
      elements.map((element) => {
        const { x, y, width } = element.getBoundingClientRect()
        return { x, y, width }
      }),
    )
  expect(rows).toHaveLength(5)
  for (let index = 1; index < rows.length; index++) {
    expect(rows[index].x).toBe(rows[0].x)
    expect(rows[index].width).toBe(rows[0].width)
    expect(rows[index].y).toBeGreaterThan(rows[index - 1].y)
  }
  const widths = await filters
    .locator('.extra-filters .dropdown-trigger')
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().width))
  expect(widths).toHaveLength(3)
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(1)
  await filters.getByRole('button', { name: /^代际：/ }).click()
  const menu = filters.getByRole('group', { name: '代际选项' })
  await expect(menu).toBeVisible()
  const panel = await menu.boundingBox()
  expect(panel.x).toBeGreaterThanOrEqual(0)
  expect(panel.x + panel.width).toBeLessThanOrEqual(320)
})

test('纵向滚动时只保留天梯标题和表头，轻点代际可读完整名称', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  try {
    await page.goto('/cpu/')
    const scroll = page.locator('.chart-scroll')
    await expect(scroll.locator('.axis-bg')).toBeVisible()
    await expect(page.locator('.catalog-results')).not.toHaveClass(
      /catalog-height-enter-active/,
    )
    await scroll.evaluate((area) => {
      area.scrollLeft = 90
      window.scrollBy(0, area.getBoundingClientRect().top + 250)
    })
    await expect
      .poll(() =>
        page.evaluate(() => {
          const toolbar = document.querySelector('.chart-toolbar').getBoundingClientRect()
          const head = document.querySelector('.chart-head').getBoundingClientRect()
          return Math.abs(toolbar.top) + Math.abs(head.top - toolbar.bottom)
        }),
      )
      .toBeLessThan(2)
    for (const selector of ['.topbar', '.toolbar']) {
      expect(
        await page.locator(selector).evaluate((el) => el.getBoundingClientRect().bottom),
      ).toBeLessThanOrEqual(0)
    }

    for (const delta of [180, 180, -140, -160]) {
      await page.evaluate((step) => window.scrollBy(0, step), delta)
      await expect
        .poll(() =>
          page.evaluate(() => {
            const toolbar = document.querySelector('.chart-toolbar').getBoundingClientRect()
            const head = document.querySelector('.sticky-chart-head').getBoundingClientRect()
            return Math.abs(head.top - toolbar.bottom)
          }),
        )
        .toBeLessThan(1)
    }

    const target = await page.locator('.generation-label').evaluateAll((labels) => {
      const label = labels.find((item) => {
        const rect = item.getBoundingClientRect()
        return (
          !item.disabled &&
          rect.left >= 0 &&
          rect.right <= innerWidth &&
          rect.width > 16 &&
          item.scrollWidth > item.clientWidth
        )
      })
      if (!label) return null
      const rect = label.getBoundingClientRect()
      return {
        name: label.textContent.trim(),
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      }
    })
    expect(target).not.toBeNull()
    const position = await scroll.evaluate((area) => area.scrollLeft)
    await page.touchscreen.tap(target.x, target.y)
    await expect(page.locator('.generation-tooltip')).toHaveText(target.name)
    await expect(page.locator('.generation-tooltip')).toBeVisible()
    expect(await scroll.evaluate((area) => area.scrollLeft)).toBe(position)
    await page.touchscreen.tap(8, 200)
    await expect(page.locator('.generation-tooltip')).toBeHidden()
  } finally {
    await page.close()
  }
})

test('详情弹窗只滚动正文，标题、分割线和关闭按钮保持在顶部', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 420 })
  await page.goto('/cpu/')
  const dialog = page.getByRole('dialog')
  const triggers = [
    page.getByRole('button', { name: '数据来源' }),
    page.getByRole('button', { name: '当前跑分项目说明' }),
    page.locator('.chip').first(),
  ]
  for (const trigger of triggers) {
    await trigger.click()
    const header = dialog.locator('.detail-header')
    const body = dialog.getByRole('region', { name: '详情正文' })
    const close = header.getByRole('button', { name: '关闭详情' })
    await expect(header.getByRole('heading', { level: 2 })).toBeVisible()
    await expect(header).toHaveCSS('border-bottom-style', 'solid')
    const before = await header.boundingBox()
    const scrollTop = await body.evaluate((element) => {
      element.scrollTop = element.scrollHeight
      return element.scrollTop
    })
    expect(scrollTop).toBeGreaterThan(0)
    expect(await header.boundingBox()).toEqual(before)
    expect(await dialog.evaluate((element) => element.scrollTop)).toBe(0)
    await close.click()
    await expect(dialog).toBeHidden()
  }
})

test('CPU 和 GPU 默认显示综合分，低覆盖型号只在天梯作参考', async ({ page }) => {
  for (const kind of ['cpu', 'gpu']) {
    await page.goto(`/${kind}/`)
    await expect(page.getByRole('button', { name: '跑分类型：综合分' })).toBeVisible()
    await expect(page.locator('.axis-head')).toContainText('综合分')
    await page.getByRole('button', { name: '当前跑分项目说明' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: '权重与固定基准' })).toBeVisible()
    await expect(dialog.getByText(/覆盖原定权重的 60%/)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()

    const reference = page.locator('.node-estimated .chip').first()
    await expect(reference).toHaveAccessibleName(/综合分参考/)
    await reference.click()
    await expect(dialog.getByText(/此分数仅供天梯参考/)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()

    await page.getByRole('button', { name: '隐藏估算' }).click()
    await expect(page.locator('.node-estimated')).toHaveCount(0)
    await page.getByRole('button', { name: '榜单', exact: true }).click()
    await expect(page.getByRole('table')).toBeVisible()
  }
})

async function pickMetric(page, name) {
  await page.getByRole('button', { name: /^跑分类型：/ }).click()
  await page
    .getByRole('group', { name: '跑分类型选项' })
    .getByRole('button', { name, exact: true })
    .click()
}

async function toggleFilter(page, name, option) {
  const trigger = page.getByRole('button', { name: new RegExp(`^${name}：`) })
  if ((await trigger.getAttribute('aria-expanded')) === 'false') await trigger.click()
  await page
    .getByRole('group', { name: `${name}选项` })
    .getByRole('checkbox', { name: option, exact: true })
    .click()
  await trigger.press('Escape')
}

test('代际与内存选项优先显示较新的规格', async ({ page }) => {
  await page.goto('/cpu/')
  await expect(page.locator('.chart')).toBeVisible()
  const memory = page.getByRole('button', { name: /^CPU 支持内存：/ })
  await memory.click()
  await expect(
    page.getByRole('group', { name: 'CPU 支持内存选项' }).locator('label.option'),
  ).toHaveText([
    'DDR5',
    'LPDDR5X',
    'LPDDR5',
    'DDR4',
    'LPDDR4X',
    'LPDDR4',
    'DDR3L',
    'DDR3',
    'LPDDR3',
  ])
  await memory.press('Escape')

  const generation = page.getByRole('button', { name: /^代际：/ })
  const options = page.getByRole('group', { name: '代际选项' }).locator('label.option')
  await generation.click()
  await expect(options.filter({ hasText: /Core Ultra/ })).toHaveText([
    'Core Ultra 3 系列',
    'Core Ultra 2 系列',
    'Core Ultra 1 系列',
  ])
  await expect(options.filter({ hasText: /^\s*Zen [345]/ })).toHaveText([
    'Zen 5',
    'Zen 4',
    'Zen 3+',
    'Zen 3',
  ])
  await generation.press('Escape')
  await toggleFilter(page, '品牌', 'AMD')
  await generation.click()
  await expect(options.first()).toHaveText('Zen 5')
  await expect(options.filter({ hasText: /Core Ultra/ })).toHaveCount(0)
})

test('窄屏显示方式靠右，左侧工具可横滑且缩放面板不裁剪', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto('/cpu/')
  const tools = page.locator('.ladder-tools')
  const controls = page.locator('.chart-controls')
  const view = controls.getByRole('group', { name: '显示方式' })
  const zoom = tools.getByRole('button', { name: /纵向缩放/ })
  await expect(zoom).toBeVisible()
  const before = await view.boundingBox()
  const row = await controls.boundingBox()
  expect(before.x + before.width).toBeCloseTo(row.x + row.width, 0)
  await zoom.click()
  const panel = page.locator('.zoom-panel')
  await expect(panel).toBeVisible()
  const panelBox = await panel.boundingBox()
  expect(panelBox.x).toBeGreaterThanOrEqual(0)
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(320)
  await panel.getByRole('button', { name: '200%', exact: true }).click()
  await expect(zoom).toHaveText('纵向缩放 200%')
  await panel.getByRole('button', { name: '200%', exact: true }).press('Escape')
  await expect(panel).toBeHidden()
  const offset = await tools.evaluate((element) => {
    element.scrollLeft = element.scrollWidth
    return element.scrollLeft
  })
  expect(offset).toBeGreaterThan(0)
  await tools.getByRole('button', { name: '隐藏估算' }).click()
  expect(await view.boundingBox()).toEqual(before)
  await view.getByRole('button', { name: '榜单' }).click()
  expect((await view.boundingBox()).x).toBe(before.x)
  await page.getByRole('button', { name: '桌面端', exact: true }).click()
  await expect(page.getByRole('button', { name: '重置筛选' })).toBeHidden()
  await page.setViewportSize({ width: 1280, height: 844 })
  await expect(page.getByRole('button', { name: '重置筛选' })).toBeVisible()
})

test('CPU 天梯切换跑分、筛选并打开详情', async ({ page }) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /CPU 性能天梯/ })).toBeVisible()
  const node = page.locator('.chip').filter({ hasText: 'Core Ultra 9 285K' })
  await expect(node).toHaveCount(1)
  const y = await node.evaluate((el) => el.parentElement.style.getPropertyValue('--anchor-y'))
  await pickMetric(page, 'Cinebench R23 / 单核')
  await expect
    .poll(() => node.evaluate((el) => el.parentElement.style.getPropertyValue('--anchor-y')))
    .not.toBe(y)
  await page.getByRole('button', { name: '桌面端', exact: true }).click()
  await toggleFilter(page, 'CPU 支持内存', 'DDR4')
  await toggleFilter(page, '品牌', 'Intel')
  await toggleFilter(page, '代际', '酷睿 14 代')
  await page.getByLabel('搜索硬件型号').fill('14900K')
  await expect(page.locator('.chip')).toHaveCount(1)
  await page.locator('.chip').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Core i9-14900K' })).toBeVisible()
  await expect(dialog.getByText('DDR4 / DDR5')).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'PassMark' })).toHaveAttribute(
    'href',
    /^https:/,
  )
  await expect(dialog).toHaveCSS('animation-duration', '0.24s')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveClass(/is-closing/)
  await expect(dialog).not.toBeVisible()
  await expect(page.locator('.chip')).toBeFocused()
  expect(errors).toEqual([])
})

test('下拉框支持多选，跑分保持单选，搜索焦点绘制在圆角容器', async ({ page }) => {
  await page.goto('/')
  const search = page.getByRole('searchbox', { name: '搜索硬件型号' })
  await search.focus()
  await expect(search).toHaveCSS('outline-style', 'none')
  await expect(page.locator('.search')).toHaveCSS('border-top-color', 'rgb(100, 118, 237)')

  const metric = page.getByRole('button', { name: /^跑分类型：/ })
  await metric.click()
  const metricOptions = page.getByRole('group', { name: '跑分类型选项' })
  await expect(metricOptions.getByRole('checkbox')).toHaveCount(0)
  await metricOptions.getByRole('button', { name: 'Cinebench R23 / 单核' }).click()
  await expect(metric).toHaveAttribute('aria-expanded', 'false')

  const brand = page.getByRole('button', { name: /^品牌：/ })
  await brand.click()
  const brandOptions = page.getByRole('group', { name: '品牌选项' })
  await brandOptions.getByRole('checkbox', { name: 'Intel' }).check()
  await brandOptions.getByRole('checkbox', { name: 'AMD' }).check()
  await expect(brand).toHaveAccessibleName('品牌：已选 2 项')
  await expect(brandOptions.getByRole('checkbox', { checked: true })).toHaveCount(2)
  await brand.press('Escape')
  await toggleFilter(page, 'CPU 支持内存', 'DDR4')
  await toggleFilter(page, 'CPU 支持内存', 'LPDDR5X')
  await expect(page.getByRole('button', { name: 'CPU 支持内存：已选 2 项' })).toBeVisible()
  await expect(page.locator('.chip').filter({ hasText: 'Ryzen 5 5600X' })).toBeVisible()
  await expect(page.locator('.chip').filter({ hasText: 'Core Ultra 9 288V' })).toBeVisible()
  await expect(page.locator('.chip').filter({ hasText: 'Ryzen 9 9950X3D' })).toHaveCount(0)
})

test('全宽天梯显示渐变标尺，筛选任一品牌后折叠对侧并加宽标尺', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto('/')
  const chart = page.locator('.ladder-chart')
  const axis = chart.locator('.axis-bg')
  const axisHeader = chart.locator('.axis-head')
  const headers = chart.locator('.brand-head:not(.lane-hidden)')
  await expect(headers).toHaveText(['Intel', 'AMD'])
  await expect(axisHeader).toContainText('分数标尺')
  await expect(axisHeader).toContainText('综合分')
  await expect(axisHeader.locator('small')).toHaveCSS('font-size', '14px')
  await expect(chart).toHaveCSS('border-top-width', '0px')
  await expect(headers.first()).toHaveCSS('border-right-width', '0px')
  await expect(axisHeader).toHaveAttribute('data-shape', 'center')
  await expect(axisHeader).toHaveCSS('height', '86px')
  const title = axisHeader.getByText('分数标尺', { exact: true })
  await expect(title).toHaveCSS('font-size', '16px')
  const titleBox = await title.boundingBox()
  const headerBox = await axisHeader.boundingBox()
  expect(titleBox.y - headerBox.y).toBeLessThan(49)
  expect(titleBox.width).toBeLessThan((headerBox.width * (titleBox.y - headerBox.y)) / 49)
  await expect(axisHeader).toHaveCSS(
    'background-image',
    /rgb\(238, 245, 255\).*rgb\(255, 240, 241\)/,
  )
  await expect(chart.getByText('非等距刻度')).toHaveCount(0)
  await expect(chart.getByText('分数档位参考')).toHaveCount(0)
  const generationRow = chart.locator('.generation-cell:not(.lane-hidden)').first()
  await expect(generationRow).toHaveCSS('height', '37px')
  const ticks = chart.locator('.tick span')
  await expect(ticks.first()).toHaveCSS('font-size', '17px')
  await expect(ticks.first()).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(ticks.first()).toHaveCSS('color', 'rgb(93, 41, 21)')
  await expect(ticks.last()).toHaveCSS('color', 'rgb(24, 57, 84)')
  await expect(chart.locator('.chip strong').first()).toHaveCSS('font-size', '15px')
  const crowns = chart.locator('.rank-crown')
  await expect(crowns).toHaveCount(3)
  await expect(crowns.first()).not.toHaveCSS('transform', 'none')
  const colors = await crowns.evaluateAll((icons) =>
    icons.map((icon) => getComputedStyle(icon).color),
  )
  expect(new Set(colors).size).toBe(3)
  await expect(chart.getByText('酷睿 12–14 代', { exact: true })).toBeVisible()
  const fullWidth = await chart.evaluate((element) => element.getBoundingClientRect().width)
  expect(fullWidth).toBe(await page.locator('body').evaluate((element) => element.clientWidth))
  const axisBox = await axis.boundingBox()
  const axisWidth = axisBox.width
  expect(axisBox.x + axisWidth / 2).toBeCloseTo(fullWidth / 2, 0)
  expect(
    await axis.evaluate((element) => getComputedStyle(element).backgroundImage),
  ).toContain('linear-gradient')

  for (const selected of ['Intel', 'AMD']) {
    await toggleFilter(page, '品牌', selected)
    await expect(headers).toHaveText([selected])
    await expect(axisHeader).toHaveAttribute(
      'data-shape',
      selected === 'Intel' ? 'right-edge' : 'left-edge',
    )
    const background = selected === 'Intel' ? 'rgb(238, 245, 255)' : 'rgb(255, 240, 241)'
    await expect(axisHeader).toHaveCSS(
      'background-image',
      `linear-gradient(to right, ${background} 50%, ${background} 50%)`,
    )
    await expect(generationRow).toHaveCSS('height', '37px')
    await expect
      .poll(async () => (await axis.boundingBox()).width)
      .toBeGreaterThan(axisWidth + 20)
    await expect.poll(() => chart.evaluate((element) => element.scrollWidth)).toBe(fullWidth)
    await expect(generationRow).toHaveCSS('height', '37px')
    await toggleFilter(page, '品牌', selected)
  }

  await expect(headers).toHaveText(['Intel', 'AMD'])
})

test('单行型号在悬停和键盘聚焦时显示成绩，缩放不改变刻度值', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(page.locator('.hero')).toHaveCount(0)
  const copyright = page.locator('footer small')
  await expect(copyright).toBeVisible()
  const rendered = await copyright.evaluate((element, html) => {
    const expected = document.createElement('small')
    expected.innerHTML = html
    return element.innerHTML === expected.innerHTML
  }, site.copyrightHtml)
  expect(rendered).toBe(true)
  await expect(page.locator('.wordmark svg')).toHaveCount(0)
  const node = page.locator('.node[data-rank="1"] .chip').first()
  const tip = page.locator('body > .chip-tooltip')
  await expect(node.locator('strong')).toHaveCSS('white-space', 'nowrap')
  await expect(tip).toBeHidden()
  await expect(node).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await node.hover()
  await expect(node).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(node.locator('strong')).toHaveCSS('text-decoration-line', 'underline')
  await expect(tip).toBeVisible()
  await expect(tip).toHaveText(/第 1 名.*分/)
  await page.mouse.move(0, 0)
  await expect(tip).toBeHidden()
  await page.keyboard.press('Tab')
  await node.focus()
  await expect(tip).toBeVisible()

  const zoom = page.getByRole('slider', { name: '纵向缩放' })
  await expect(zoom).toBeHidden()
  await page.getByRole('button', { name: '纵向缩放 100%' }).click()
  const plot = page.locator('.plot')
  const ticks = await plot.locator('.tick span').allTextContents()
  const height = () => plot.evaluate((element) => parseFloat(element.style.height))
  const defaultHeight = await height()
  await expect(zoom).toHaveValue('100')
  await zoom.press('Home')
  expect(await height()).toBeLessThan(defaultHeight)
  await zoom.press('End')
  await expect(zoom).toHaveValue('300')
  await expect(page.getByRole('button', { name: '纵向缩放 300%' })).toBeVisible()
  expect(await height()).toBeGreaterThan(defaultHeight)
  expect(await plot.locator('.tick span').allTextContents()).toEqual(ticks)
  await page.getByRole('button', { name: '200%', exact: true }).click()
  await expect(zoom).toHaveValue('200')
  await page.getByRole('button', { name: '100%', exact: true }).click()
  expect(await height()).toBe(defaultHeight)
  await page.getByRole('button', { name: '50%', exact: true }).click()
  await expect(zoom).toHaveValue('50')
  await page.keyboard.press('Escape')
  await expect(zoom).toBeHidden()
  await expect(page.getByRole('button', { name: '纵向缩放 50%' })).toBeFocused()
})

test('圆点连线指向各自型号，紧密分数段不遮挡文字', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await pickMetric(page, 'Cinebench R23 / 多核')
  const nodes = page.locator('.node')
  await expect.poll(() => nodes.count()).toBeGreaterThan(349)
  const measurements = await nodes.evaluateAll((elements) =>
    elements.map((element) => {
      const chip = element.querySelector('.chip').getBoundingClientRect()
      const dot = element.querySelector('.anchor').getBoundingClientRect()
      const line = element.querySelector('.connector')
      const style = getComputedStyle(line)
      const length = parseFloat(style.width)
      const angle = parseFloat(element.style.getPropertyValue('--connector-angle'))
      return {
        lane: element.style.gridColumn,
        top: chip.top,
        bottom: chip.bottom,
        height: chip.height,
        xError: Math.abs(dot.x + dot.width / 2 + length * Math.cos(angle) - chip.left),
        yError: Math.abs(
          dot.y + dot.height / 2 + length * Math.sin(angle) - chip.top - chip.height / 2,
        ),
      }
    }),
  )
  const previousByLane = new Map()
  for (const row of measurements) {
    expect(row.height).toBe(22)
    expect(row.xError).toBeLessThan(0.5)
    expect(row.yError).toBeLessThan(0.5)
    if (previousByLane.has(row.lane))
      expect(row.top).toBeGreaterThanOrEqual(previousByLane.get(row.lane))
    previousByLane.set(row.lane, row.bottom)
  }
})

test('跑分说明跟随所选项目，并区分官网和数据来源', async ({ page }) => {
  await page.goto('/')
  await pickMetric(page, 'Cinebench R23 / 多核')
  const info = page.getByRole('button', { name: '当前跑分项目说明' })
  const dialog = page.getByRole('dialog')
  await info.click()
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('Cinebench R23 / 多核')
  await expect(dialog.getByText('测试什么')).toBeVisible()
  await expect(dialog.getByText('分数怎么看')).toBeVisible()
  await expect(dialog.getByRole('link', { name: '基准测试官网' })).toHaveAttribute(
    'href',
    /^https:\/\/www\.maxon\.net\//,
  )
  await expect(dialog.getByRole('link', { name: '本榜单的数据来源' })).toHaveAttribute(
    'href',
    /^https:\/\/www\.notebookcheck\.net\//,
  )
  await page.keyboard.press('Escape')
  await expect(info).toBeFocused()
  await page.getByRole('link', { name: /^GPU/ }).click()
  await expect(page).toHaveURL(/\/gpu\/$/)
  await pickMetric(page, '3DMark / Time Spy Graphics')
  await info.click()
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(
    '3DMark / Time Spy Graphics',
  )
  await expect(dialog.getByText(/两项图形测试的得分/)).toBeVisible()
  await expect(dialog.getByRole('heading', { name: '分数档位参考' })).toBeVisible()
  await expect(dialog.getByText('18,000 分起')).toBeVisible()
})

test('按类别加载数据，短徽章只统计当前视图未展示的型号', async ({ page }) => {
  await page.addInitScript(() => {
    window.catalogPercentages = []
    new MutationObserver(() => {
      const label = document.querySelector('.catalog-percent')
      if (label) window.catalogPercentages.push(parseInt(label.textContent, 10))
    }).observe(document, { subtree: true, childList: true, characterData: true })
  })
  let releasePack
  const blocked = new Promise((resolve) => {
    releasePack = resolve
  })
  await page.route('**/assets/cpu-amd-*.js', async (route) => {
    await blocked
    await route.continue()
  })
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const progress = page.getByRole('progressbar', { name: '硬件数据加载进度' })
    await expect(progress).toHaveAttribute('aria-valuenow', '50')
    await expect(page.locator('.catalog-percent')).toHaveText('50%')
    await expect(page.locator('.catalog-progress-fill')).toHaveAttribute(
      'style',
      'width: 50%;',
    )
    await expect(page.locator('.chart')).toHaveCount(0)
    await expect(page.locator('.catalog-loading')).toHaveCSS('height', '200px')
    await page.evaluate(() => {
      window.catalogTransitions = []
      document.addEventListener('transitionrun', (event) => {
        const { target, propertyName } = event
        if (
          target.matches(
            '.catalog-height-leave-active.catalog-loading, .catalog-height-enter-active.catalog-results',
          )
        ) {
          const transition = target
            .getAnimations()
            .find((animation) => animation.transitionProperty === propertyName)
          window.catalogTransitions.push({
            stage: target.classList.contains('catalog-loading') ? 'loading' : 'results',
            property: propertyName,
            height: target.getBoundingClientRect().height,
            frames: transition?.effect.getKeyframes().map((frame) => frame[propertyName]),
          })
        }
      })
    })
  } finally {
    releasePack()
  }
  await expect(page.locator('.chart')).toBeVisible()
  const percentages = await page.evaluate(() => window.catalogPercentages)
  expect(percentages.some((value) => value > 0 && value < 50)).toBe(true)
  expect(percentages.some((value) => value > 50 && value < 100)).toBe(true)
  expect(percentages.at(-1)).toBe(100)
  await expect.poll(() => page.evaluate(() => window.catalogTransitions.length)).toBe(3)
  const transitions = await page.evaluate(() => window.catalogTransitions)
  expect(transitions[0]).toMatchObject({ stage: 'loading', property: 'opacity', height: 200 })
  const height = transitions.find(
    (entry) => entry.stage === 'results' && entry.property === 'height',
  )
  expect(height.frames[0]).toBe('200px')
  expect(parseFloat(height.frames[1])).toBeGreaterThan(200)
  expect(transitions).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ stage: 'results', property: 'opacity' }),
    ]),
  )
  const estimated = await page.locator('.node-estimated').count()
  expect(estimated).toBeGreaterThan(0)
  const badge = page.locator('.count.omitted')
  const omitted = Number((await badge.innerText()).match(/\d+/)[0])
  await page.getByRole('button', { name: '查看型号统计' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading')).toHaveText('天梯图型号统计')
  await expect(
    dialog.locator('dt').filter({ hasText: '低覆盖参考' }).locator('+ dd'),
  ).toHaveText(`${estimated} 款`)
  await expect(
    dialog.locator('dt').filter({ hasText: '暂无可用成绩' }).locator('+ dd'),
  ).toHaveText(`${omitted} 款`)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  const tools = page.locator('.ladder-tools')
  const hideEstimated = tools.getByRole('button', { name: '隐藏估算' })
  await expect(tools.getByRole('button', { name: /纵向缩放/ })).toBeVisible()
  await expect(page.locator('.chart-heading .legend span')).toHaveText(['桌面端', '移动端'])
  const measured = await page.locator('.node:not(.node-estimated)').count()
  await hideEstimated.click()
  await expect(hideEstimated).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.node-estimated')).toHaveCount(0)
  await expect(page.locator('.node')).toHaveCount(measured)
  await expect(page.locator('.chart-heading .count').first()).toHaveText(`${measured} 款型号`)
  await expect(badge).toHaveText(`未展示 ${omitted + estimated} 款`)
  await page.getByRole('button', { name: '查看型号统计' }).click()
  await expect(
    dialog.locator('dt').filter({ hasText: '未展示的参考' }).locator('+ dd'),
  ).toHaveText(`${estimated} 款`)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  await page.getByRole('button', { name: '榜单', exact: true }).click()
  await expect(hideEstimated).toHaveCount(0)
  await expect(badge).toHaveText(`未展示 ${omitted + estimated} 款`)
  await page.getByRole('button', { name: '天梯', exact: true }).click()
  await expect(hideEstimated).toHaveAttribute('aria-pressed', 'true')
  await hideEstimated.click()
  await expect(page.locator('.node-estimated')).toHaveCount(estimated)
  await expect(badge).toHaveText(`未展示 ${omitted} 款`)
})

test('1080p 容纳综合分天梯的全部显卡列', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('/')
  await page.getByRole('link', { name: /^GPU/ }).click()
  await expect(page.getByRole('button', { name: '跑分类型：综合分' })).toBeVisible()
  const chart = page.locator('.ladder-chart')
  await expect(chart.locator('.axis-head')).toContainText('综合分')
  const linearScale = page.getByRole('button', { name: '等距标尺' })
  await expect(linearScale).toHaveAttribute('aria-pressed', 'false')
  await linearScale.click()
  await expect(linearScale).toHaveAttribute('aria-pressed', 'true')
  await expect
    .poll(() =>
      chart.evaluate((element) => {
        const plot = element.querySelector('.plot')
        const ticks = [...plot.querySelectorAll('.tick')].map((tick) =>
          parseFloat(tick.style.getPropertyValue('--y')),
        )
        const first = plot.querySelector('.node')
        const anchor = parseFloat(first.style.getPropertyValue('--anchor-y'))
        return ticks[0] <= anchor && anchor < ticks[1]
      }),
    )
    .toBe(true)
  const intel = chart.locator('.brand-head.intel')
  const amd = chart.locator('.brand-head.amd')
  await expect(intel).toBeVisible()
  await expect(amd).toBeVisible()
  expect((await intel.boundingBox()).x).toBeGreaterThan((await amd.boundingBox()).x)
  await expect(chart.getByText('独显与核显', { exact: true })).toHaveCount(1)
  expect(await chart.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0)
})

test('切换大榜单时只给切换前后在视口内的型号启用过渡', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const nodes = page.locator('.plot .node')
  await expect.poll(() => nodes.count()).toBeGreaterThan(500)
  const last = page.locator('.node[data-rank="1"] .chip').first()
  await expect(last).toHaveCSS('transition-duration', '0s')
  await pickMetric(page, 'Cinebench R15 / 多核')

  const moving = page.locator('.plot .node-moving')
  const staticNodes = page.locator('.plot .node:not(.node-moving)')
  await expect.poll(() => moving.count()).toBeGreaterThan(0)
  expect(await moving.count()).toBeLessThan((await nodes.count()) / 2)
  await expect(moving.first().locator('.chip')).toHaveCSS('transition-duration', '0.43s')
  await expect(staticNodes.last().locator('.chip')).toHaveCSS('transition-duration', '0s')
  await expect(staticNodes.last().locator('.connector')).toHaveCSS('transition-duration', '0s')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await pickMetric(page, 'Cinebench R23 / 多核')
  await expect(moving).toHaveCount(0)
  await expect(page.locator('.node-entering')).toHaveCount(0)
})

test('窄屏可浏览 GPU 榜单，并提示缺失的测试成绩', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('link', { name: /^GPU/ }).click()
  await expect(page.getByRole('button', { name: /^CPU 支持内存：/ })).toHaveCount(0)
  const overflow = await page
    .locator('.chart-scroll')
    .evaluate((el) => el.scrollWidth > el.clientWidth)
  expect(overflow).toBe(true)
  await page.getByRole('button', { name: '榜单', exact: true }).click()
  await page.getByRole('button', { name: '移动端', exact: true }).click()
  await pickMetric(page, '3DMark / Time Spy Graphics')
  const table = page.getByRole('table')
  await expect(table.getByText('NVIDIA RTX 5090 Laptop')).toBeVisible()
  await page.getByRole('button', { name: '桌面端', exact: true }).click()
  await expect(table.getByText('NVIDIA RTX 5090 Laptop')).toHaveCount(0)
  await expect(page.getByText(/未展示 \d+ 款/)).toBeVisible()
})

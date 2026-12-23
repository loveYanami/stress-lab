import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:7100'
const output = new URL('../data/validation/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
await mkdir(output, { recursive: true })
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
})
const errors = []
const badResponses = []
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, reducedMotion: 'reduce' })
const page = await context.newPage()
page.on('pageerror', (error) => errors.push(String(error)))
page.on('console', (message) => { if (message.type() === 'error') errors.push(`${message.text()} ${JSON.stringify(message.location())}`) })
page.on('response', (response) => { if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`) })
await page.goto(base, { waitUntil: 'networkidle' })
await page.screenshot({ path: `${output}/desktop-top.png` })
await page.getByRole('button', { name: 'DeepSeek 已配置' }).click()
await page.getByRole('dialog').waitFor()
await page.keyboard.press('Escape')
await page.getByRole('dialog').waitFor({ state: 'hidden' })
await page.getByRole('tab', { name: '正解程序' }).click()
await page.getByRole('tab', { name: '数据生成器' }).click()
await page.getByRole('tab', { name: '待测程序' }).click()
await page.getByRole('button', { name: /无正解模式/ }).click()
await page.getByRole('button', { name: 'AI 分析风险并生成暴力方案' }).waitFor()
await page.getByRole('button', { name: /正解对拍/ }).click()
await page.getByRole('button', { name: '载入 A+B 演示' }).click()
await page.getByLabel('对拍轮数').fill('5')
await page.getByRole('button', { name: '编译并开始对拍' }).click()
await page.getByText('全部 5 轮输出一致。', { exact: true }).waitFor({ timeout: 30000 })
await page.locator('.result-panel').screenshot({ path: `${output}/desktop-result.png` })
const bruteRow = page.locator('tbody tr').filter({ hasText: '最大子数组和' }).first()
await bruteRow.getByRole('button', { name: '载入' }).click()
await page.getByText('AI 复杂度预估', { exact: true }).waitFor()
await page.locator('.code-panel').screenshot({ path: `${output}/desktop-analysis.png` })
const desktop = await page.evaluate(() => ({ viewport: innerWidth, scrollWidth: document.documentElement.scrollWidth }))

const mobileContext = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, reducedMotion: 'reduce' })
const mobile = await mobileContext.newPage()
mobile.on('pageerror', (error) => errors.push(String(error)))
mobile.on('console', (message) => { if (message.type() === 'error') errors.push(`${message.text()} ${JSON.stringify(message.location())}`) })
mobile.on('response', (response) => { if (response.status() >= 400) badResponses.push(`${response.status()} ${response.url()}`) })
await mobile.goto(base, { waitUntil: 'networkidle' })
await mobile.getByRole('button', { name: '载入 A+B 演示' }).click()
await mobile.screenshot({ path: `${output}/mobile-top.png` })
await mobile.getByRole('button', { name: /无正解模式/ }).click()
await mobile.getByRole('button', { name: 'AI 分析风险并生成暴力方案' }).waitFor()
await mobile.locator('.code-panel').screenshot({ path: `${output}/mobile-brute.png` })
const mobileMetrics = await mobile.evaluate(() => ({ viewport: innerWidth, scrollWidth: document.documentElement.scrollWidth, minButtonHeight: Math.min(...Array.from(document.querySelectorAll('button')).filter((button) => button.getBoundingClientRect().height > 0).map((button) => button.getBoundingClientRect().height)), overflowing: Array.from(document.querySelectorAll('body *')).filter((element) => { const rect = element.getBoundingClientRect(); return rect.right > innerWidth + 1 || rect.left < -1 }).slice(0, 30).map((element) => ({ tag: element.tagName, class: element.className, right: Math.round(element.getBoundingClientRect().right), width: Math.round(element.getBoundingClientRect().width), scrollWidth: element.scrollWidth })) }))
const report = { desktop, mobile: mobileMetrics, errors, badResponses }
await writeFile(`${output}/browser-report.json`, JSON.stringify(report, null, 2))
console.log(JSON.stringify(report))
await browser.close()
if (errors.length || badResponses.length || desktop.scrollWidth > desktop.viewport || mobileMetrics.scrollWidth > mobileMetrics.viewport) process.exit(1)

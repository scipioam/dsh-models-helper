// Offline browser checks against the built Client. No server, DSH instance,
// package download or persistent browser profile participates in this run.
import assert from 'node:assert/strict'
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'

const deps = resolve(process.env.DMH_UI_DEPS || 'temp/m5-ui')
const require = createRequire(join(deps, 'package.json'))
const { chromium } = require('playwright-core')
const folder = await mkdtemp(join(tmpdir(), 'dmh-ui-'))
const fixture = pathToFileURL(join(folder, 'index.html')).href
let browser

async function scenario(name, query, test, width = 1220) {
  const context = await browser.newContext({ offline: true, serviceWorkers: 'block', viewport: { width, height: 940 } })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', error => errors.push(error.stack))
  page.on('console', entry => { if (entry.type() === 'error') errors.push(entry.text()) })
  context.on('request', req => { if (!req.url().startsWith('file:')) errors.push(req.url()) })
  try {
    await page.goto(fixture + '?' + query)
    await test(page)
    const result = await page.evaluate(() => {
      const { calls, missing, unload, slots } = window.fixture
      unload()
      return { calls, missing: [...missing], remaining: [...slots.keys()] }
    })
    assert.deepEqual(result.remaining, [])
    assert.deepEqual(result.missing, [])
    assert.deepEqual(errors, [])
    console.log('PASS', name, '\n  RPC', result.calls.join(' → '))
  } catch (error) {
    console.error('FAIL', name, errors, await page.evaluate(() => window.fixture?.calls))
    throw error
  } finally {
    await context.close()
  }
}

async function costAndReview(page) {
  const button = name => page.getByRole('button', { name, exact:true })
  const check = name => page.getByRole('checkbox', { name })
  const header = page.locator('.dmh-cost-button')
  const amounts = async (...values) => {
    await page.waitForFunction(expected => {
      const actual = Array.from(document.querySelectorAll('#fixture-costs .dmh-cost-value'), el => el.textContent)
      return JSON.stringify(actual) === JSON.stringify(expected)
    }, values)
  }
  const project = (turns, child) => page.evaluate(([turns, child]) => window.fixture.project(turns, child), [turns, child])
  const usage = {input:1_000_000,output:0,cacheRead:0,cacheWrite:0}
  const own = { 'go-chat': { 'orion-v2': usage } }
  await button('更新中心').click()
  await amounts()
  await project({})
  await amounts()
  await project({1:own})
  await amounts('$99.00', '$99.00')
  await project({1:own}, own)
  await amounts('$198.00', '$99.00')
  await header.click()
  await page.getByText('含 1 个子智能体会话').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.dmh-cost-pop').waitFor({ state:'detached' })
  await header.click()
  await project({})
  await amounts()
  await project(undefined)
  await amounts()
  await project({1:{'go-chat':{'nova-fast':usage}}, 2:{'go-messages':{mercury:usage}}})
  await amounts('$99.00*', '—', '$99.00')
  assert.equal(await header.getAttribute('aria-expanded'), 'false')
  assert.equal(await page.evaluate(() => window.fixture.calls.includes('binding.diff')), false)

  const recommended = check(/orion-v2/)
  const add = check(/nova-fast/)
  const remove = check(/mercury/)
  await button('全部检查更新').click()
  await page.locator('.dmh-review[aria-busy=false]').waitFor()
  assert.equal(await recommended.isChecked(), true)
  assert.equal(await check(/nebula/).isChecked(), false)
  await add.check()
  await remove.check()
  await button('应用所选 (3)').click()
  await amounts('$12.00*', '$12.00', '—')
  await page.locator('.dmh-review-item > details > summary').filter({hasText:'go-messages'}).click()
  await button('预览撤销').click()
  await button('撤销未被修改的项').click()
  await amounts('$99.00*', '—', '$99.00')
  await button('全部检查更新').click()
  await page.locator('.dmh-review[aria-busy=false]').waitFor()
  for (const field of [recommended, add, remove]) {
    assert.equal(await field.isEnabled(), true)
    assert.equal(await field.isChecked(), false)
  }
  assert.deepEqual(await page.evaluate(() => window.fixture.calls.filter(method =>
    ['binding.diff','updates.apply','updates.previewUndo','updates.undo'].includes(method))),
    ['binding.diff','updates.apply','updates.previewUndo','updates.undo','binding.diff'])
}

async function catalog(page) {
  const button = name => page.getByRole('button', {name, exact:true})
  const row = name => page.locator('.dmh-model').filter({ has: page.getByText(name, {exact:true}) })
  const price = (name, value) => row(name).getByText(value, {exact:true}).waitFor()
  await price('Orion V2','0.2 / 0.8')
  await price('Nebula','—')
  await price('Atlas','免费')
  await page.locator('.dmh-provider').filter({hasText:'OpenRouter'}).click()
  await price('Orion V2','0.5 / 2')
  await page.locator('.dmh-provider').filter({hasText:'OpenCode Go'}).click()
  await button('添加模型').click()
  await button('查询公开目录').click()
  await row('Public Only').waitFor()
  assert.equal(await row('Public Only').getByRole('button',{name:'添加',exact:true}).count(), 0)
  await button('Go 账户目录').click()
  await row('Nova Lite').getByRole('button',{name:'添加',exact:true}).click()
  await button('预览撤销').waitFor()
  const writes = () => page.evaluate(() => window.fixture.log.filter(x => x.method === 'updates.apply')
    .flatMap(x => x.args.plans.map(p => [p.route, !!p.quickAdd, ...p.selection.map(s => s.id)])))
  assert.deepEqual(await writes(), [['go-chat',true,'nova-lite']])
  await button('批量选择').click()
  for (const name of ['Nova Fast','Nova Pro']) await row(name).getByRole('checkbox').check()
  await page.getByRole('searchbox', {name:'搜索名称、厂商或模型 ID'}).fill('Nova Pro')
  await page.getByText('已选 2 项，当前隐藏 1 项').waitFor()
  await button('预览添加').click()
  await button('取消').click()
  assert.equal((await writes()).length, 1)
  await button('预览添加').click()
  await button('确认添加').click()
  await button('预览撤销').waitFor()
  assert.deepEqual(await writes(), [['go-chat',true,'nova-lite'],['go-chat',false,'nova-fast','nova-pro']])
}

async function picker(page) {
  const button = name => page.getByRole('button', {name, exact:true})
  const toggle = page.getByRole('switch', {name:/provider groups/})
  const entry = page.getByRole('menuitem', {name:'Choose by provider'})
  const slots = () => page.evaluate(() => [...window.fixture.slots.keys()].filter(key => key.startsWith('conversation.input.model')).sort())
  const expected = ['conversation.input.model.options','conversation.input.model.pane']
  await toggle.waitFor()
  await page.getByText(/native list directly.*reopen the menu/).waitFor()
  assert.deepEqual(await slots(), [])
  await toggle.check()
  assert.deepEqual(await slots(), expected)
  await button('Picker').click()
  const open = page.locator('#fixture-trigger')
  for (const id of ['session-b','session-a']) {
    // One session has a stale model. The other has no choice at all.
    await page.locator('#fixture-session').selectOption(id)
    await open.click()
    await page.locator('#fixture-first').waitFor()
    assert.equal(await entry.count(), 0)
    await page.locator('#fixture-first').click()
    await open.click()
    await page.locator('#fixture-team').waitFor()
    await page.locator('#fixture-native').waitFor()
    await entry.click()
    await page.getByRole('searchbox').waitFor()
    await page.keyboard.press('Escape')
    await entry.waitFor()
  }
  await entry.click()
  const search = page.getByRole('searchbox')
  await search.fill('portal-chat orion-v2')
  await search.press('ArrowDown')
  await page.locator('.dmh-picker-model:focus').waitFor()
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.fixture.prefs.recent[0]?.routeId === 'portal-chat')
  assert.match(await open.textContent(), /^portal-chat · orion-v2/)
  await button('Separate settings').click()
  await toggle.uncheck()
  assert.deepEqual(await slots(), [])
  await button('Picker').click()
  await open.click()
  await page.locator('#fixture-team').waitFor()
  await page.locator('#fixture-native').waitFor()
  assert.equal(await entry.count(), 0)
  await button('Separate settings').click()
  await toggle.check()
  assert.deepEqual(await slots(), expected)
  await button('Picker').click()
  await open.click()
  await entry.click()
  await page.getByRole('searchbox').waitFor()
  assert.equal(await page.evaluate(() => window.fixture.calls.includes('binding.diff')), false)
}

async function navigation(page) {
  const button = name => page.getByRole('button', {name, exact:true})
  const search = page.getByRole('searchbox',{name:'Find a provider or route'})
  await search.fill('OpenRouter')
  const provider = page.locator('.dmh-provider').filter({hasText:'OpenRouter'})
  await provider.click()
  await button('Back to providers').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.dmh-provider:focus').waitFor()
  assert.equal(await search.inputValue(),'OpenRouter')
  await button('Native').click()
  await page.locator('[data-dmh-card="go-chat"]').getByRole('button',{name:'Manage in Models Helper'}).click()
  await button('Back to providers').click()
  await button('Provider settings').click()
  await page.getByText(/You can also edit providers/).waitFor()
  assert.equal(await page.locator('.dmh-app').count(),1)
  await button('Cancel').click()
  assert.equal(await page.locator('.dmh-app').count(),0)
}

try {
  for (const file of ['index.html','mock.js','mount.js']) {
    await copyFile(new URL(file, import.meta.url), join(folder,file))
  }
  await copyFile(new URL('../../lib/client.js', import.meta.url), join(folder,'client.js'))
  const react = await build({
    stdin: {
      contents: "window.React = require('react'); window.ReactDOM = require('react-dom/client')",
      resolveDir: deps,
    },
    bundle:true, platform:'browser', define:{'process.env.NODE_ENV':'"development"'}, write:false,
  })
  await writeFile(join(folder,'react.js'), react.outputFiles[0].contents)
  const executablePath = process.env.DMH_CHROMIUM
  browser = await chromium.launch({
    ...executablePath ? {executablePath} : {channel:'chrome'},
    headless:true, args:['--disable-background-networking','--disable-component-update','--disable-sync'],
  })
  console.log('Chromium',browser.version(),'React',require('react/package.json').version,'Playwright',require('playwright-core/package.json').version)
  await scenario('late projections, costs, Apply → Undo → Recheck', 'costs', costAndReview)
  await scenario('channel prices, public catalog, direct add and filtered batch', '', catalog)
  await scenario('native first choice, keyboard selection, toggle and unload', 'screen=settings&lang=en&theme=dark&nav&unselected', picker, 390)
  await scenario('narrow navigation and inline fallback without layout', 'lang=en&theme=dark&nav&noLayout', navigation, 390)
} finally {
  await browser?.close()
  await rm(folder,{recursive:true,force:true})
}

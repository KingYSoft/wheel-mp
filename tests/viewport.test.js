const assert = require('assert')
const fs = require('fs')
const vm = require('vm')
const { createRequire } = require('module')
const path = require('path')
const viewport = require('../utils/viewport')

let info = { windowWidth: 375, windowHeight: 600, screenTop: 88, pixelRatio: 3,
  safeArea: { top: 44, bottom: 722 } }
global.wx = { getWindowInfo: () => info }
const page = { setData(data, done) { this.data = data; if (done) done() } }
viewport.apply(page)
assert.match(page.data.viewportStyle, /--rpx:0.5px/)
assert.match(page.data.viewportStyle, /--safe-top:0px/)
assert.match(page.data.viewportStyle, /--safe-bottom:0px/)
info = { ...info, windowWidth: 800, windowHeight: 800, screenTop: 0,
  safeArea: { top: 82, bottom: 766 } }
viewport.apply(page)
assert.match(page.data.viewportStyle, /--rpx:0.64px/)
assert.match(page.data.viewportStyle, /--safe-top:82px/)
assert.match(page.data.viewportStyle, /--safe-bottom:34px/)
info = { ...info, windowWidth: 320 }
viewport.apply(page)
assert.match(page.data.viewportStyle, /--rpx:0.426/)
wx.getWindowInfo = () => { throw new Error('unavailable') }
let callbackCalled = false
viewport.apply(page, () => { callbackCalled = true })
assert.equal(page.data.viewportStyle, '')
assert(callbackCalled)
delete wx.getWindowInfo
viewport.apply(page)
assert.equal(page.data.viewportStyle, '')

// 直接执行页面生命周期，验证布局变化不改变业务状态。
const queries = []
let definition
let historyCount = 0
const rootRequire = createRequire(path.resolve('pages/index/index.js'))
const storage = { addHistory() { historyCount++ }, getSettings() { return {} } }
const api = {
  getWindowInfo: () => info,
  createSelectorQuery() {
    return { select() { return this }, fields() { return this }, exec(cb) { queries.push(cb) } }
  }
}
global.wx = api
vm.runInNewContext(fs.readFileSync('pages/index/index.js', 'utf8'), {
  Page(value) { definition = value }, wx: api, console,
  require(name) {
    if (name.endsWith('/draw')) return { drawWheel() {} }
    if (name.endsWith('/storage')) return storage
    if (name.endsWith('/appearance')) return { apply() {} }
    return rootRequire(name)
  }
})
const instance = Object.assign({}, definition, {
  data: { ...definition.data, vibrate: false, sound: false }, angle: 1.25, kick: 0, spinning: true,
  plan: { idx: 0, to: 8 }, sectors: [{ id: 'a', text: 'A', color: '#fff' }],
  outIds: ['b'], wheel: { title: '测试' }, tickAudios: [],
  finishAudio: { stop() {}, destroy() {} },
  setData(data, done) { Object.assign(this.data, data); if (done) done() }
})
const scales = []
const canvas = {
  getContext() { return { scale(...args) { scales.push(args) } } },
  requestAnimationFrame() { return 1 }, cancelAnimationFrame() {}
}
const measurement = (width) => [{ node: canvas, width, height: width }]
instance.onReady()
queries.shift()(measurement(280))
assert.equal(canvas.width, 840)
instance.onResize()
instance.onResize()
const stale = queries.shift()
queries.shift()(measurement(422))
stale(measurement(300))
assert.equal(instance.size, 422)
assert.equal(instance.angle, 1.25)
assert.equal(instance.plan.idx, 0)
assert.deepEqual(instance.outIds, ['b'])
assert(instance.spinning)
assert.equal(historyCount, 0)
instance.onShow()
queries.shift()(measurement(422))
assert.equal(scales.length, 2, '相同尺寸不重复重置 Canvas')
instance.onResize()
queries.shift()(measurement(0))
assert.equal(instance.size, 422, '暂时不可见时保留已有画布')
info = { ...info, pixelRatio: 2 }
instance.onResize()
queries.shift()(measurement(422))
assert.equal(canvas.width, 844, '同尺寸不同 DPR 也需更新清晰度')
instance.finishNow()
assert.equal(historyCount, 1)
instance.finishNow()
assert.equal(historyCount, 1, '只能结算一次')
instance.onResize()
const afterUnload = queries.shift()
instance.onUnload()
afterUnload(measurement(320))
assert.equal(instance.size, 422, '卸载后不再应用测量结果')

// 编辑页尺寸变化只更新布局，不重载选项或清除未保存输入。
const editRequire = createRequire(path.resolve('pages/edit/edit.js'))
vm.runInNewContext(fs.readFileSync('pages/edit/edit.js', 'utf8'), {
  Page(value) { definition = value }, wx: api,
  require: editRequire
})
const draft = { title: '未保存', options: [{ text: '输入中' }], dirty: true, batchText: '草稿' }
const editor = { ...definition, data: { ...draft },
  setData(data) { Object.assign(this.data, data) } }
editor.onResize()
for (const key of Object.keys(draft)) assert.strictEqual(editor.data[key], draft[key])
console.log('viewport and resize lifecycle tests passed')

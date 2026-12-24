const assert = require('assert')
const fs = require('fs')
const vm = require('vm')
const path = require('path')
const { createRequire } = require('module')
const { buildSectors, sectorIndexAt } = require('../utils/wheel')
const pageRequire = createRequire(path.resolve('pages/index/index.js'))

function setup({ vibration = 'ok', audio = 'ok', raf = 'ok', cancelThrows = false, platform } = {}) {
  let definition
  let now = 1000
  let sequence = 0
  const frames = new Map()
  const timers = new Map()
  const history = []
  const calls = []
  const renders = []
  const updates = []
  const fail = () => { throw new Error('unsupported') }
  const wx = {}
  if (platform) wx.getDeviceInfo = platform === 'throws' ? fail : () => ({ platform })
  if (vibration !== 'missing') {
    for (const method of ['vibrateShort', 'vibrateLong']) {
      wx[method] = vibration === 'throws' ? fail : (options) => {
        calls.push(method)
        if (vibration === 'fail') options.fail({ errMsg: 'unsupported' })
      }
    }
  }
  const sound = { play: audio === 'throws' ? fail : function() {
    assert.equal(arguments.length, 0, '原生音频方法保持无参调用')
    calls.push('play')
  }, stop: audio === 'throws' ? fail : () => {},
  destroy: audio === 'throws' ? fail : () => {}, onError() {} }
  wx.setInnerAudioOption = audio === 'throws' ? fail : () => {}
  wx.createInnerAudioContext = audio === 'throws' ? fail : () => sound
  if (audio === 'missing') {
    delete wx.setInnerAudioOption
    delete wx.createInnerAudioContext
  }
  const canvas = {
    requestAnimationFrame: raf === 'throws' ? fail : (cb) => {
      const id = sequence++
      frames.set(id, cb)
      return id
    },
    cancelAnimationFrame(id) {
      if (cancelThrows) fail()
      frames.delete(id)
    }
  }
  if (raf === 'missing') delete canvas.requestAnimationFrame
  vm.runInNewContext(fs.readFileSync('pages/index/index.js', 'utf8'), {
    Page(value) { definition = value }, wx,
    console: { warn() {} }, Date: { now: () => now },
    setTimeout(cb, delay) { const id = sequence++; timers.set(id, { cb, delay }); return id },
    clearTimeout(id) { timers.delete(id) },
    require(name) {
      if (name.endsWith('/storage')) return {
        addHistory(item) { history.push(item) },
        getSettings() { return { vibrate: true, sound: true } }, saveSettings() {}
      }
      if (name.endsWith('/draw')) return { drawWheel(ctx, state) { renders.push({ ...state }) } }
      return pageRequire(name)
    }
  })
  const page = { ...definition, data: { ...definition.data },
    angle: 0, kick: 0, spinning: false, lastSound: 0, lastVibe: 0, tickAudioIndex: 0,
    sectors: buildSectors([{ id: 'a', text: 'A', weight: 1 }, { id: 'b', text: 'B', weight: 1 }], 0),
    wheel: { title: '测试', eliminate: true }, ctx: {}, canvas, size: 300,
    tickAudios: [sound, sound], finishAudio: sound,
    setData(data) { updates.push({ ...data }); Object.assign(this.data, data) }
  }
  return { page, frames, timers, history, calls, renders, updates,
    frame(elapsed) {
      now = 1000 + elapsed
      const [id, cb] = frames.entries().next().value
      frames.delete(id)
      cb()
    },
    deadline() {
      const [id, { cb, delay }] = timers.entries().next().value
      timers.delete(id)
      now = 1000 + delay
      cb()
    }
  }
}

function checkResult(env) {
  const { page, history, timers } = env
  assert.equal(page.spinning, false)
  assert.equal(page.data.spinning, false)
  assert.equal(page.data.modalShow, true)
  assert.equal(page.data.modalText, page.sectors[page.plan.idx].text)
  assert.equal(page.data.modalCanElim, true)
  assert.equal(sectorIndexAt(page.sectors, page.angle), page.plan.idx)
  assert.equal(history.length, 1)
  assert.equal(timers.size, 0)
}

// 缺失接口、同步抛错、异步 fail 都不应打断动画或结果显示。
for (const vibration of ['ok', 'missing', 'throws', 'fail']) {
  for (const audio of ['ok', 'throws']) {
    const env = setup({ vibration, audio })
    env.page.startSpin()
    const plan = env.page.plan
    env.page.startSpin()
    assert.strictEqual(env.page.plan, plan, '转动期间不重复抽签')
    env.page.tick(1300)
    env.frame(plan.duration)
    checkResult(env)
    env.page.finishNow()
    env.page.finish(plan.idx)
    assert.equal(env.history.length, 1)
    env.page.onAgain()
    assert(env.page.data.spinning, '结算后可以再转')
    env.deadline()
    assert.equal(env.history.length, 2)
  }
}

// 帧回调不来、调度失败、取消失败仍须按原落点结算。
for (const raf of ['ok', 'missing', 'throws']) {
  const env = setup({ raf, cancelThrows: true })
  env.page.startSpin()
  const oldFrame = [...env.frames.values()][0]
  const oldTimer = [...env.timers.values()][0].cb
  env.deadline()
  checkResult(env)
  env.page.onAgain()
  const newPlan = env.page.plan
  if (oldFrame) oldFrame()
  oldTimer()
  assert.strictEqual(env.page.plan, newPlan)
  assert(env.page.spinning, '旧回调不能结算新一轮')
  assert.equal(env.history.length, 1)
}

// 隐藏只结算一次；卸载清理定时器且迟到回调不能再更新页面。
{
  const env = setup()
  env.page.startSpin()
  env.page.onHide()
  env.page.onHide()
  checkResult(env)
}
{
  const env = setup()
  env.page.startSpin()
  const frame = [...env.frames.values()][0]
  const timer = [...env.timers.values()][0].cb
  env.page.onUnload()
  frame()
  timer()
  assert.equal(env.timers.size, 0)
  assert.equal(env.frames.size, 0)
  assert.equal(env.history.length, 0)
  assert.equal(env.page.data.modalShow, false)
}
// 手机正常帧率及低帧率下，曲线、时长、反馈开关和弹框次数保持一致。
for (const fps of [30, 60, 120]) {
  for (const enabled of [true, false]) {
    const env = setup()
    env.page.data.sound = enabled
    env.page.data.vibrate = enabled
    env.page.startSpin()
    const { from, to, duration } = env.page.plan
    assert([...env.timers.values()][0].delay > duration, '兜底不提前结束动画')
    let previous = from
    let count = 0
    for (let elapsed = 0; elapsed < duration; elapsed += 1000 / fps) {
      env.frame(elapsed)
      count++
      const expected = from + (to - from) * (1 - Math.pow(1 - elapsed / duration, 4))
      assert(Math.abs(env.page.angle - expected) < 1e-10)
      assert(env.page.angle >= previous)
      previous = env.page.angle
      assert(env.page.spinning)
      assert.equal(env.page.data.modalShow, false)
      assert.equal(env.frames.size, 1, '每帧只安排一个后续回调')
      assert.equal(env.timers.size, 1, '只有一个结算定时器')
    }
    assert.equal(env.renders.length, count, '不增加逐帧绘制次数')
    assert.equal(env.updates.length, 1, '动画期间不逐帧 setData')
    env.frame(duration)
    checkResult(env)
    assert.equal(env.frames.size, 0)
    assert.equal(env.updates.filter((data) => data.modalShow).length, 1)
    assert.equal(env.renders[env.renders.length - 1].spinning, false)
    assert.equal(env.calls.includes('vibrateShort'), enabled)
    assert.equal(env.calls.includes('vibrateLong'), enabled)
    assert.equal(env.calls.includes('play'), enabled)
  }
}

// 音频初始化失败或接口缺失不能阻断页面加载、动画、关闭音效和生命周期清理。
for (const audio of ['ok', 'missing', 'throws']) {
  const env = setup({ audio })
  env.page.onLoad()
  env.page.sectors = buildSectors([{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], 0)
  env.page.startSpin()
  env.frame(env.page.plan.duration)
  checkResult(env)
  env.page.onToggleSound()
  env.page.onHide()
  env.page.onUnload()
}

// 手机切后台沿用立即结算行为，异常音频也不影响弹框和资源清理。
{
  const env = setup({ audio: 'throws' })
  env.page.startSpin()
  env.frame(500)
  env.page.onHide()
  checkResult(env)
  env.page.onUnload()
}

// 最后一帧先绘制落点再显示弹框；绘制失败时仍能显示结果。
for (const renderThrows of [false, true]) {
  const env = setup()
  env.page.startSpin()
  let rendered = false
  env.page.render = function() {
    assert.equal(this.data.modalShow, false)
    rendered = true
    if (renderThrows) throw new Error('canvas unavailable')
  }
  env.deadline()
  assert(rendered)
  checkResult(env)
}

// 旋转中替换画布，取消帧时须使用安排该帧的原画布。
{
  const env = setup()
  env.page.startSpin()
  env.page.canvas = { cancelAnimationFrame() { throw new Error('wrong canvas') } }
  env.page.finishNow()
  checkResult(env)
  assert.equal(env.frames.size, 0)
}
// 弹框关闭、淘汰到冠军、重置后再转仍使用原业务流程。
{
  const env = setup()
  env.page.outIds = []
  env.page.wheel.options = [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }]
  env.page.startSpin()
  env.frame(env.page.plan.duration)
  const eliminated = env.page.modalId
  env.page.closeModal()
  assert.equal(env.page.data.modalShow, false)
  env.page.onEliminate()
  assert.equal(env.page.data.modalShow, true)
  assert.equal(env.page.data.modalType, 'final')
  assert.equal(env.page.sectors.length, 1)
  assert.notEqual(env.page.sectors[0].id, eliminated)
  assert.equal(env.history.length, 2, '本轮结果与冠军各一条记录')
  env.page.onReset()
  assert.equal(env.page.data.modalShow, false)
  assert.equal(env.page.sectors.length, 2)
  env.page.startSpin()
  assert(env.page.spinning)
}
// 仅开发者工具启用遮挡规避；真机、桌面微信和缺失接口均保留原显示行为。
for (const platform of ['devtools', 'ios', 'android', 'ohos', 'windows', 'mac', 'throws', undefined]) {
  const env = setup({ platform })
  env.page.onLoad()
  assert.equal(env.page.data.isDevtools, platform === 'devtools')
}
console.log('spin lifecycle, mobile frame pacing and feedback compatibility tests passed')

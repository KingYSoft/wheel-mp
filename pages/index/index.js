const storage = require('../../utils/storage')
const appearance = require('../../utils/appearance')
const viewport = require('../../utils/viewport')
const { TEMPLATES } = require('../../utils/templates')
const {
  TAU,
  MIN_OPTIONS,
  mod,
  buildSectors,
  pickWinner,
  planSpin,
  sectorIndexAt,
  easeOutQuart
} = require('../../utils/wheel')
const { drawWheel } = require('../../utils/draw')

const CONFETTI_COLORS = ['#FF6B6B', '#FFA94D', '#FFD43B', '#69DB7C', '#4DABF7', '#9775FA', '#F783AC']

function makeConfetti() {
  const list = []
  for (let i = 0; i < 28; i++) {
    list.push({
      id: i,
      left: Math.round(Math.random() * 100),
      delay: (Math.random() * 0.6).toFixed(2),
      dur: (1.8 + Math.random() * 1.4).toFixed(2),
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]
    })
  }
  return list
}

function getDpr() {
  try {
    if (wx.getWindowInfo) return wx.getWindowInfo().pixelRatio || 2
  } catch (e) {
    // 忽略，使用默认值
  }
  return 2
}

Page({
  data: {
    wheelTitle: '',
    wheelDesc: '',
    activeCount: 0,
    eliminate: false,
    vibrate: true,
    sound: true,
    dark: false,
    spinning: false,
    hasOut: false,
    modalShow: false,
    modalType: 'result',
    modalText: '',
    modalColor: '#FF5A3C',
    modalCanElim: false,
    confetti: []
  },

  onLoad() {
    this.angle = 0
    this.kick = 0
    this.spinning = false
    this.outIds = []
    this.sectors = []
    this.lastVibe = 0
    this.lastSound = 0
    this.tickAudioIndex = 0
    this.modalId = ''
    this.setData({ vibrate: storage.getSettings().vibrate, sound: storage.getSettings().sound })
    wx.setInnerAudioOption({ obeyMuteSwitch: false, fail: (e) => console.warn('音频设置失败', e.errMsg) })
    this.tickAudios = [this.makeAudio('/assets/tick.wav'), this.makeAudio('/assets/tick.wav')]
    this.finishAudio = this.makeAudio('/assets/finish.wav')
  },

  makeAudio(src) {
    const audio = wx.createInnerAudioContext()
    audio.src = src
    audio.onError((e) => console.warn('音效播放失败', e.errMsg))
    return audio
  },

  onReady() {
    this.canvasReady = true
    viewport.apply(this, () => this.initCanvas())
  },

  onShow() {
    appearance.apply(this)
    viewport.apply(this, () => {
      if (this.canvasReady) this.initCanvas()
    })
    if (!this.spinning) this.loadWheel()
  },

  onResize() {
    viewport.apply(this, () => {
      if (this.canvasReady) this.initCanvas()
    })
  },

  onHide() {
    // 切走页面时动画会被暂停，直接结算，避免状态悬空
    this.finishNow()
    this.tickAudios.forEach((audio) => audio.stop())
    this.finishAudio.stop()
  },

  onUnload() {
    this.canvasReady = false
    this.canvasQueryId = (this.canvasQueryId || 0) + 1
    this.stopRaf()
    this.tickAudios.forEach((audio) => audio.destroy())
    this.finishAudio.destroy()
  },

  /* ---------- Canvas 2D 初始化 ---------- */
  initCanvas() {
    if (!this.canvasReady) return
    const queryId = this.canvasQueryId = (this.canvasQueryId || 0) + 1
    wx.createSelectorQuery()
      .select('#wheel')
      .fields({ node: true, size: true })
      .exec((res) => {
        const r = res && res[0]
        if (!this.canvasReady || queryId !== this.canvasQueryId) return
        if (!r || !r.node || r.width <= 0 || r.height <= 0) return
        const canvas = r.node
        const dpr = getDpr()
        if (this.canvas === canvas && this.size === r.width && this.canvasHeight === r.height && this.dpr === dpr) return
        const ctx = canvas.getContext('2d')
        canvas.width = r.width * dpr
        canvas.height = r.height * dpr
        ctx.scale(dpr, dpr)
        this.canvas = canvas
        this.ctx = ctx
        this.size = r.width
        this.canvasHeight = r.height
        this.dpr = dpr
        this.render()
      })
  },

  render(now) {
    if (!this.ctx) return
    drawWheel(this.ctx, {
      size: this.size,
      sectors: this.sectors,
      angle: this.angle,
      kick: this.kick,
      spinning: this.spinning,
      now: now || Date.now()
    })
  },

  /* ---------- 数据 ---------- */
  loadWheel() {
    const wheel = storage.getCurrentWheel()
    const prev = this.wheel
    if (!prev || prev.id !== wheel.id || prev.updatedAt !== wheel.updatedAt) this.outIds = []
    this.wheel = wheel
    // 兼容尚未保存描述的旧模板转盘，仅匹配标题和完整选项一致的模板。
    const template = wheel.desc === undefined && TEMPLATES.find((t) =>
      t.title === wheel.title && t.options.length === wheel.options.length &&
      t.options.every((text, index) => text === wheel.options[index].text)
    )
    this.setData({
      wheelTitle: wheel.title,
      wheelDesc: wheel.desc || (template ? template.desc : ''),
      eliminate: !!wheel.eliminate
    })
    this.rebuild()
  },

  rebuild() {
    this.sectors = buildSectors(this.wheel.options, this.wheel.themeIdx, this.outIds)
    this.setData({ activeCount: this.sectors.length, hasOut: this.outIds.length > 0 })
    this.render()
  },

  /* ---------- 旋转 ---------- */
  onCanvasTap() {
    this.startSpin()
  },

  startSpin() {
    if (this.spinning || !this.ctx) return
    if (this.sectors.length < MIN_OPTIONS) {
      wx.showToast({ title: '至少需要 2 个选项', icon: 'none' })
      return
    }
    const idx = pickWinner(this.sectors)
    const plan = planSpin(this.sectors, idx, this.angle)
    plan.idx = idx
    this.plan = plan
    this.spinning = true
    this.lastIdx = sectorIndexAt(this.sectors, this.angle)
    this.setData({ spinning: true, modalShow: false })

    const t0 = Date.now()
    const step = () => {
      if (!this.spinning) return
      const now = Date.now()
      const p = Math.min(1, (now - t0) / plan.duration)
      this.angle = plan.from + (plan.to - plan.from) * easeOutQuart(p)

      const cur = sectorIndexAt(this.sectors, this.angle)
      if (cur !== this.lastIdx) {
        this.lastIdx = cur
        this.kick = 1
        this.tick(now)
      }
      this.kick *= 0.9
      this.render(now)

      if (p < 1) this.raf = this.canvas.requestAnimationFrame(step)
      else this.finish(idx)
    }
    this.raf = this.canvas.requestAnimationFrame(step)
  },

  tick(now) {
    if (this.data.sound && now - this.lastSound >= 300) {
      this.lastSound = now
      this.tickAudios[this.tickAudioIndex].play()
      this.tickAudioIndex = (this.tickAudioIndex + 1) % this.tickAudios.length
    }
    if (this.data.vibrate && now - this.lastVibe >= 120) {
      this.lastVibe = now
      wx.vibrateShort({ type: 'light', fail: (e) => console.warn('短震动失败', e.errMsg) })
    }
  },

  stopRaf() {
    if (this.raf && this.canvas) {
      this.canvas.cancelAnimationFrame(this.raf)
    }
    this.raf = 0
  },

  finishNow() {
    if (!this.spinning) return
    this.stopRaf()
    this.angle = this.plan.to
    this.finish(this.plan.idx)
  },

  finish(idx) {
    const s = this.sectors[idx]
    this.stopRaf()
    this.angle = mod(this.plan.to, TAU)
    this.spinning = false
    this.kick = 0
    this.render()
    this.tickAudios.forEach((audio) => audio.stop())
    if (this.data.vibrate) wx.vibrateLong({ fail: (e) => console.warn('长震动失败', e.errMsg) })
    if (this.data.sound) this.finishAudio.play()

    storage.addHistory({ wheelTitle: this.wheel.title, result: s.text, color: s.color })
    this.modalId = s.id
    this.setData({
      spinning: false,
      modalShow: true,
      modalType: 'result',
      modalText: s.text,
      modalColor: s.color,
      modalCanElim: !!this.wheel.eliminate && this.sectors.length > 1,
      confetti: makeConfetti()
    })
  },

  /* ---------- 弹窗操作 ---------- */
  closeModal() {
    this.setData({ modalShow: false })
  },

  onAgain() {
    this.setData({ modalShow: false })
    this.startSpin()
  },

  onEliminate() {
    this.outIds.push(this.modalId)
    this.rebuild()
    if (this.sectors.length === 1) {
      const last = this.sectors[0]
      storage.addHistory({
        wheelTitle: this.wheel.title,
        result: last.text,
        color: last.color,
        note: '淘汰赛冠军'
      })
      this.setData({
        modalShow: true,
        modalType: 'final',
        modalText: last.text,
        modalColor: last.color,
        modalCanElim: false,
        confetti: makeConfetti()
      })
    } else {
      this.setData({ modalShow: false })
    }
  },

  /* ---------- 工具栏 ---------- */
  onToggleEliminate() {
    if (this.spinning) return
    const next = !this.data.eliminate
    this.wheel = storage.saveWheel(Object.assign({}, this.wheel, { eliminate: next }))
    if (!next && this.outIds.length) {
      this.outIds = []
      this.rebuild()
    }
    this.setData({ eliminate: next })
    wx.showToast({ title: next ? '淘汰模式：每轮淘汰一个' : '已切回普通模式', icon: 'none' })
  },

  onToggleVibrate() {
    const next = !this.data.vibrate
    storage.saveSettings({ vibrate: next })
    this.setData({ vibrate: next })
  },

  onToggleSound() {
    const next = !this.data.sound
    storage.saveSettings({ sound: next })
    this.setData({ sound: next })
    if (!next) { this.tickAudios.forEach((audio) => audio.stop()); this.finishAudio.stop() }
  },

  onToggleDark() {
    storage.saveSettings({ dark: !this.data.dark })
    appearance.apply(this)
  },

  onReset() {
    if (this.spinning) return
    this.outIds = []
    this.rebuild()
    this.setData({ modalShow: false })
  },

  onEdit() {
    if (this.spinning || !this.wheel) return
    wx.navigateTo({ url: '/pages/edit/edit?id=' + this.wheel.id })
  },

  noop() {},

  /* ---------- 分享 ---------- */
  onShareAppMessage() {
    const title = this.wheel ? '「' + this.wheel.title + '」选择困难？转一转就决定！' : '选择困难？转一转就决定！'
    return { title, path: '/pages/index/index' }
  },

  onShareTimeline() {
    return { title: '选择困难症福音：决策转盘' }
  }
})

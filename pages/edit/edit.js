const storage = require('../../utils/storage')
const appearance = require('../../utils/appearance')
const viewport = require('../../utils/viewport')
const { THEMES, themeColor, MAX_OPTIONS, MIN_OPTIONS, MAX_WEIGHT } = require('../../utils/wheel')
const { uid, clamp, shuffle } = require('../../utils/util')

const TEXT_LIMIT = 12

function decorate(options, themeIdx) {
  const total = options.reduce((sum, o) => sum + o.weight, 0) || 1
  const n = options.length
  return options.map((o, i) => ({
    id: o.id,
    text: o.text,
    weight: o.weight,
    pct: Math.round((o.weight / total) * 100),
    color: themeColor(themeIdx, i, n)
  }))
}

Page({
  data: {
    title: '',
    themeIdx: 0,
    themes: [],
    options: [],
    count: 0,
    max: MAX_OPTIONS,
    maxWeight: MAX_WEIGHT,
    focusId: '',
    batchOpen: false,
    batchText: '',
    dirty: false
  },

  onShow() {
    appearance.apply(this)
    viewport.apply(this)
  },

  onResize() {
    viewport.apply(this)
  },

  onLoad(query) {
    const wheel = (query.id && storage.getWheelById(query.id)) || storage.getCurrentWheel()
    this.base = wheel
    this.dirtyGuard = false
    this.setData({
      title: wheel.title,
      themeIdx: wheel.themeIdx || 0,
      themes: THEMES.map((t, i) => ({ idx: i, name: t.name, dots: t.colors.slice(0, 5) }))
    })
    this.setOptions(wheel.options.map((o) => ({ id: o.id, text: o.text, weight: o.weight })), false)
  },

  /* ---------- 内部：统一刷新列表 ---------- */
  setOptions(options, markDirty, extra) {
    const themeIdx = this.data.themeIdx
    const patch = Object.assign(
      { options: decorate(options, themeIdx), count: options.length },
      extra || {}
    )
    if (markDirty) {
      patch.dirty = true
      this.guardUnload()
    }
    this.setData(patch)
  },

  plainOptions() {
    return this.data.options.map((o) => ({ id: o.id, text: o.text, weight: o.weight }))
  },

  guardUnload() {
    if (this.dirtyGuard) return
    this.dirtyGuard = true
    try {
      wx.enableAlertBeforeUnload({ message: '有未保存的修改，确定要离开吗？' })
    } catch (e) {
      // 低版本忽略
    }
  },

  /* ---------- 表单事件 ---------- */
  onTitleInput(e) {
    this.setData({ title: e.detail.value, dirty: true })
    this.guardUnload()
  },

  onTextInput(e) {
    const i = e.currentTarget.dataset.index
    const patch = { dirty: true }
    patch['options[' + i + '].text'] = e.detail.value
    this.setData(patch)
    this.guardUnload()
  },

  onWeight(e) {
    const i = Number(e.currentTarget.dataset.index)
    const d = parseInt(e.currentTarget.dataset.d, 10)
    const list = this.plainOptions()
    list[i].weight = clamp(list[i].weight + d, 1, MAX_WEIGHT)
    this.setOptions(list, true)
  },

  onDelete(e) {
    const i = Number(e.currentTarget.dataset.index)
    if (this.data.options.length <= MIN_OPTIONS) {
      wx.showToast({ title: '至少保留 2 个选项', icon: 'none' })
      return
    }
    const list = this.plainOptions()
    list.splice(i, 1)
    this.setOptions(list, true)
  },

  onAdd() {
    if (this.data.options.length >= MAX_OPTIONS) {
      wx.showToast({ title: '最多 ' + MAX_OPTIONS + ' 个选项', icon: 'none' })
      return
    }
    const list = this.plainOptions()
    const id = uid('o')
    list.push({ id, text: '', weight: 1 })
    this.setOptions(list, true, { focusId: id })
  },

  onTheme(e) {
    const idx = Number(e.currentTarget.dataset.idx)
    this.setData({ themeIdx: idx, dirty: true }, () => {
      this.setOptions(this.plainOptions(), true)
    })
  },

  onShuffle() {
    this.setOptions(shuffle(this.plainOptions()), true)
  },

  onClear() {
    wx.showModal({
      title: '清空选项',
      content: '将清空所有选项，只保留两个空白项，确定吗？',
      confirmColor: '#FF5A3C',
      success: (res) => {
        if (!res.confirm) return
        this.setOptions(
          [
            { id: uid('o'), text: '', weight: 1 },
            { id: uid('o'), text: '', weight: 1 }
          ],
          true
        )
      }
    })
  },

  /* ---------- 批量添加 ---------- */
  onBatchToggle() {
    this.setData({ batchOpen: !this.data.batchOpen })
  },

  onBatchInput(e) {
    this.setData({ batchText: e.detail.value })
  },

  onBatchAdd() {
    const words = this.data.batchText
      .split(/[\n,，、;；]+/)
      .map((s) => s.trim().slice(0, TEXT_LIMIT))
      .filter(Boolean)
    if (!words.length) {
      wx.showToast({ title: '请输入内容，每行一个', icon: 'none' })
      return
    }
    // 先去掉空白占位项，再追加
    const list = this.plainOptions().filter((o) => o.text.trim())
    const room = MAX_OPTIONS - list.length
    const added = words.slice(0, Math.max(0, room))
    added.forEach((w) => list.push({ id: uid('o'), text: w, weight: 1 }))
    while (list.length < MIN_OPTIONS) list.push({ id: uid('o'), text: '', weight: 1 })
    this.setOptions(list, true, { batchText: '', batchOpen: false })
    wx.showToast({
      title: added.length < words.length ? '已添加 ' + added.length + ' 个（已达上限）' : '已添加 ' + added.length + ' 个',
      icon: 'none'
    })
  },

  /* ---------- 保存 ---------- */
  onSave() {
    const options = this.plainOptions()
      .map((o) => ({ id: o.id, text: o.text.trim(), weight: o.weight }))
      .filter((o) => o.text)
    if (options.length < MIN_OPTIONS) {
      wx.showToast({ title: '至少需要 2 个有内容的选项', icon: 'none' })
      return
    }
    storage.saveWheel(
      Object.assign({}, this.base, {
        title: this.data.title.trim() || '我的转盘',
        themeIdx: this.data.themeIdx,
        options
      })
    )
    try {
      wx.disableAlertBeforeUnload()
    } catch (e) {
      // 忽略
    }
    wx.showToast({ title: '已保存', icon: 'success', duration: 600 })
    setTimeout(() => wx.navigateBack({ delta: 1 }), 500)
  }
})

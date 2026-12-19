const storage = require('../../utils/storage')
const appearance = require('../../utils/appearance')
const viewport = require('../../utils/viewport')
const { themeColor } = require('../../utils/wheel')
const { TEMPLATES } = require('../../utils/templates')

Page({
  data: {
    wheels: [],
    templates: TEMPLATES,
    currentId: ''
  },

  onShow() {
    appearance.apply(this)
    viewport.apply(this)
    this.refresh()
  },

  onResize() {
    viewport.apply(this)
  },

  refresh() {
    const wheels = storage.getWheels().map((w) => {
      const n = w.options.length
      const dots = []
      for (let i = 0; i < Math.min(n, 6); i++) dots.push(themeColor(w.themeIdx, i, n))
      return {
        id: w.id,
        title: w.title,
        count: n,
        dots,
        preview: w.options
          .slice(0, 5)
          .map((o) => o.text)
          .join('、')
      }
    })
    this.setData({ wheels, currentId: storage.getCurrentId() })
  },

  useWheel(id) {
    storage.setCurrentId(id)
    wx.switchTab({ url: '/pages/index/index' })
  },

  onUse(e) {
    this.useWheel(e.currentTarget.dataset.id)
  },

  onEdit(e) {
    wx.navigateTo({ url: '/pages/edit/edit?id=' + e.currentTarget.dataset.id })
  },

  onDelete(e) {
    const id = e.currentTarget.dataset.id
    const target = this.data.wheels.filter((w) => w.id === id)[0]
    wx.showModal({
      title: '删除转盘',
      content: '确定删除「' + (target ? target.title : '') + '」吗？此操作不可恢复。',
      confirmColor: '#FF5A3C',
      success: (res) => {
        if (!res.confirm) return
        storage.deleteWheel(id)
        this.refresh()
      }
    })
  },

  onCreate() {
    const wheel = storage.createWheel({
      title: '新转盘',
      options: ['选项一', '选项二', '选项三']
    })
    storage.setCurrentId(wheel.id)
    wx.navigateTo({ url: '/pages/edit/edit?id=' + wheel.id })
  },

  onTemplate(e) {
    const key = e.currentTarget.dataset.key
    const t = TEMPLATES.filter((x) => x.key === key)[0]
    if (!t) return
    const wheel = storage.createWheel({ title: t.title, desc: t.desc, options: t.options, themeIdx: t.themeIdx })
    wx.showToast({ title: '已添加', icon: 'success', duration: 500 })
    setTimeout(() => this.useWheel(wheel.id), 450)
  }
})

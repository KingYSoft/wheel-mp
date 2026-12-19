const storage = require('../../utils/storage')
const appearance = require('../../utils/appearance')
const viewport = require('../../utils/viewport')
const { formatHM, dayLabel } = require('../../utils/util')

Page({
  data: {
    total: 0,
    top: [],
    groups: []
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
    const list = storage.getHistory()
    const groups = []
    const counter = {}
    list.forEach((h) => {
      const label = dayLabel(h.ts)
      let g = groups[groups.length - 1]
      if (!g || g.day !== label) {
        g = { day: label, items: [] }
        groups.push(g)
      }
      g.items.push({
        id: h.id,
        result: h.result,
        wheelTitle: h.wheelTitle,
        color: h.color || '#FF5A3C',
        note: h.note || '',
        time: formatHM(h.ts)
      })
      counter[h.result] = (counter[h.result] || 0) + 1
    })
    const top = Object.keys(counter)
      .map((k) => ({ text: k, n: counter[k] }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 3)
    this.setData({ total: list.length, top, groups })
  },

  onClear() {
    wx.showModal({
      title: '清空记录',
      content: '确定清空全部转动记录吗？',
      confirmColor: '#FF5A3C',
      success: (res) => {
        if (!res.confirm) return
        storage.clearHistory()
        this.refresh()
      }
    })
  },

  onGo() {
    wx.switchTab({ url: '/pages/index/index' })
  }
})

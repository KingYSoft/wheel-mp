// 按当前窗口布局，不把折叠姿态或机型名称当作屏幕尺寸。
function apply(page, callback) {
  let info = {}
  try {
    if (wx.getWindowInfo) info = wx.getWindowInfo()
  } catch (e) {
    // 旧环境获取失败时保留 WXSS 的 rpx 和安全区回退。
  }
  const styles = []
  if (info.windowWidth > 0) {
    styles.push('--rpx:' + Math.min(info.windowWidth, 480) / 750 + 'px')
  }
  // safeArea 使用屏幕坐标；先减去窗口原点，避免重复预留原生导航栏。
  if (info.safeArea && Number.isFinite(info.safeArea.top) && Number.isFinite(info.safeArea.bottom) && Number.isFinite(info.screenTop) && info.windowHeight > 0) {
    const top = Math.max(0, info.safeArea.top - info.screenTop)
    const bottom = Math.max(0, info.screenTop + info.windowHeight - info.safeArea.bottom)
    styles.push('--safe-top:' + Math.min(top, info.windowHeight) + 'px')
    styles.push('--safe-bottom:' + Math.min(bottom, info.windowHeight) + 'px')
  }
  page.setData({ viewportStyle: styles.join(';') }, callback)
}

module.exports = { apply }

const storage = require('./utils/storage')

App({
  onLaunch() {
    // 首次启动时写入默认转盘，保证各页面读取到的数据一致
    storage.getWheels()
  },
  globalData: {}
})

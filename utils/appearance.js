const storage = require('./storage')

function apply(page) {
  const dark = storage.getSettings().dark
  page.setData({ dark })
  const backgroundColor = dark ? '#191B29' : '#FFF4E0'
  wx.setBackgroundColor({ backgroundColor, backgroundColorTop: backgroundColor, backgroundColorBottom: backgroundColor })
  wx.setNavigationBarColor({
    frontColor: dark ? '#ffffff' : '#000000',
    backgroundColor,
    verticalBarColor: backgroundColor,
    verticalBarFrontColor: dark ? '#ffffff' : '#000000'
  })
  wx.setTabBarStyle({
    color: dark ? '#B4B8CD' : '#8D8A99',
    selectedColor: '#FF5A3C',
    backgroundColor: dark ? '#191B29' : '#FFFFFF',
    borderStyle: dark ? 'black' : 'white'
  })
  ;['wheel', 'library', 'history'].forEach((name, index) => {
    wx.setTabBarItem({ index, iconPath: 'assets/' + name + (dark ? '-dark' : '-normal') + '.png', selectedIconPath: 'assets/' + name + '-selected.png' })
  })
}

module.exports = { apply }

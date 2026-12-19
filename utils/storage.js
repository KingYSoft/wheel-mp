/**
 * 本地存储封装（纯前端，全部数据保存在 wx.setStorageSync 中）
 */
const { uid, clamp } = require('./util')
const { MAX_OPTIONS, MAX_WEIGHT } = require('./wheel')
const { TEMPLATES } = require('./templates')

const KEY = {
  WHEELS: 'wheels_v1',
  CURRENT: 'current_wheel_v1',
  HISTORY: 'history_v1',
  SETTINGS: 'settings_v1'
}
const HISTORY_LIMIT = 200
const TEXT_LIMIT = 12

function read(key, fallback) {
  try {
    const v = wx.getStorageSync(key)
    return v === '' || v === undefined || v === null ? fallback : v
  } catch (e) {
    return fallback
  }
}

function write(key, value) {
  try {
    wx.setStorageSync(key, value)
  } catch (e) {
    console.error('storage write failed', key, e)
  }
}

function normalizeOptions(list) {
  return (list || [])
    .map((x) => {
      if (typeof x === 'string') return { id: uid('o'), text: x.slice(0, TEXT_LIMIT), weight: 1 }
      return {
        id: x.id || uid('o'),
        text: String(x.text || '').slice(0, TEXT_LIMIT),
        weight: clamp(parseInt(x.weight, 10) || 1, 1, MAX_WEIGHT)
      }
    })
    .slice(0, MAX_OPTIONS)
}

function makeWheel(data) {
  const now = Date.now()
  return {
    id: uid('w'),
    title: String(data.title || '新转盘').slice(0, TEXT_LIMIT),
    desc: String(data.desc || ''),
    themeIdx: data.themeIdx || 0,
    eliminate: !!data.eliminate,
    options: normalizeOptions(data.options),
    createdAt: now,
    updatedAt: now
  }
}

function seedDefault() {
  const t = TEMPLATES[0]
  const wheel = makeWheel({ title: t.title, desc: t.desc, options: t.options, themeIdx: t.themeIdx })
  write(KEY.WHEELS, [wheel])
  write(KEY.CURRENT, wheel.id)
  return [wheel]
}

function getWheels() {
  const list = read(KEY.WHEELS, null)
  if (!list || !list.length) return seedDefault()
  return list
}

function getWheelById(id) {
  const list = getWheels()
  for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i]
  return null
}

function setCurrentId(id) {
  write(KEY.CURRENT, id)
}

function getCurrentId() {
  return read(KEY.CURRENT, '')
}

function getCurrentWheel() {
  const list = getWheels()
  const id = getCurrentId()
  for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i]
  setCurrentId(list[0].id)
  return list[0]
}

/** 新建转盘（新转盘排在最前） */
function createWheel(data) {
  const wheel = makeWheel(data)
  const list = getWheels()
  list.unshift(wheel)
  write(KEY.WHEELS, list)
  return wheel
}

/** 保存（新增或覆盖），返回保存后的转盘 */
function saveWheel(wheel) {
  const saved = Object.assign({}, wheel, {
    title: String(wheel.title || '我的转盘').slice(0, TEXT_LIMIT),
    options: normalizeOptions(wheel.options),
    updatedAt: Date.now()
  })
  const list = getWheels()
  let found = false
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === saved.id) {
      list[i] = saved
      found = true
      break
    }
  }
  if (!found) list.unshift(saved)
  write(KEY.WHEELS, list)
  return saved
}

function deleteWheel(id) {
  let list = getWheels().filter((w) => w.id !== id)
  if (!list.length) {
    seedDefault()
    return
  }
  write(KEY.WHEELS, list)
  if (getCurrentId() === id) setCurrentId(list[0].id)
}

/* ---------- 历史记录 ---------- */
function getHistory() {
  return read(KEY.HISTORY, [])
}

function addHistory(item) {
  const list = getHistory()
  list.unshift(Object.assign({ id: uid('h'), ts: Date.now() }, item))
  write(KEY.HISTORY, list.slice(0, HISTORY_LIMIT))
}

function clearHistory() {
  write(KEY.HISTORY, [])
}

/* ---------- 设置 ---------- */
function getSettings() {
  return Object.assign({ vibrate: true, sound: true, dark: false }, read(KEY.SETTINGS, {}))
}

function saveSettings(patch) {
  const next = Object.assign(getSettings(), patch)
  write(KEY.SETTINGS, next)
  return next
}

module.exports = {
  getWheels,
  getWheelById,
  getCurrentWheel,
  getCurrentId,
  setCurrentId,
  createWheel,
  saveWheel,
  deleteWheel,
  getHistory,
  addHistory,
  clearHistory,
  getSettings,
  saveSettings
}

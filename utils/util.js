const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

let seq = 0
function uid(prefix) {
  seq += 1
  return (prefix || 'id') + Date.now().toString(36) + seq.toString(36) + Math.random().toString(36).slice(2, 6)
}

const pad = (n) => (n < 10 ? '0' + n : '' + n)

function formatHM(ts) {
  const d = new Date(ts)
  return pad(d.getHours()) + ':' + pad(d.getMinutes())
}

function dayLabel(ts) {
  const d = new Date(ts)
  const now = new Date()
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((start(now) - start(d)) / 86400000)
  if (diff === 0) return '今天'
  if (diff === 1) return '昨天'
  return d.getMonth() + 1 + '月' + d.getDate() + '日'
}

function shuffle(list) {
  const arr = list.slice()
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = arr[i]
    arr[i] = arr[j]
    arr[j] = t
  }
  return arr
}

module.exports = { clamp, uid, formatHM, dayLabel, shuffle }

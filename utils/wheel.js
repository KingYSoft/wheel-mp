/**
 * 转盘核心逻辑（纯函数，不依赖 wx，可在 Node 中直接测试）
 *
 * 坐标约定（与 Canvas 一致）：
 *   - 角度 0 指向 3 点钟方向，正方向为顺时针
 *   - 转盘本地坐标：扇区 i 占据 [start, end)，整个转盘再整体旋转 angle
 *   - 指针固定在 12 点钟方向，即屏幕角度 -π/2
 *   - 某个本地角度 t 当前出现在屏幕上的角度 = t + angle
 *     因此指针指向的本地角度 = -π/2 - angle
 */
const TAU = Math.PI * 2
const POINTER_ANGLE = -Math.PI / 2
const MAX_OPTIONS = 24
const MIN_OPTIONS = 2
const MAX_WEIGHT = 5

const THEMES = [
  {
    name: '糖果',
    colors: ['#FF6B6B', '#FFA94D', '#FFD43B', '#69DB7C', '#4DABF7', '#9775FA', '#F783AC', '#38D9A9']
  },
  {
    name: '森林',
    colors: ['#2F9E44', '#94D82D', '#FFA94D', '#E8590C', '#12B886', '#1098AD', '#5C940D', '#C0842F']
  },
  {
    name: '黄昏',
    colors: ['#F76707', '#E64980', '#BE4BDB', '#7048E8', '#4263EB', '#1C7ED6', '#F59F00', '#D6336C']
  },
  {
    name: '马卡龙',
    colors: ['#FFC9C9', '#FFD8A8', '#FFEC99', '#B2F2BB', '#A5D8FF', '#D0BFFF', '#FCC2D7', '#96F2D7']
  },
  { name: '游乐园', colors: ['#FF477E', '#FFB703', '#43AA8B', '#3A86FF', '#9B5DE5', '#FB8500', '#00BBF9', '#F15BB5'] },
  { name: '恋爱信笺', colors: ['#E85D75', '#F28C8C', '#B565A7', '#FFB4A2', '#C9184A', '#A15C85', '#FF8FAB', '#D68189'] },
  { name: '萌宠派对', colors: ['#F4A261', '#84A59D', '#E76F51', '#A8DADC', '#B8A1D9', '#E9C46A', '#6D9F91', '#F28482'] },
  { name: '童话花园', colors: ['#7B2CBF', '#FF6D00', '#2D6A4F', '#D0006F', '#4361EE', '#9A6700', '#00A6A6', '#C44536'] },
  { name: '星空糖霜', colors: ['#5E60CE', '#64DFDF', '#F72585', '#7209B7', '#4895EF', '#FF9E00', '#80B918', '#B5179E'] }
]

const mod = (a, n) => ((a % n) + n) % n

/** 第 i 个选项的颜色；保证首尾相邻扇区颜色不同 */
function themeColor(themeIdx, i, n) {
  const colors = (THEMES[themeIdx] || THEMES[0]).colors
  const len = colors.length
  let c = i % len
  if (n > len && i === n - 1 && c === 0) c = Math.floor(len / 2)
  return colors[c]
}

function luminance(hex) {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

function textColorFor(hex) {
  return luminance(hex) > 0.6 ? '#2B2D42' : '#FFFFFF'
}

/**
 * 根据选项生成扇区。颜色按“完整选项列表”的位置分配，
 * 这样淘汰模式下剩余扇区的颜色保持不变。
 * @param {Array<{id,text,weight}>} options
 * @param {number} themeIdx
 * @param {Array<string>} excludeIds 被淘汰的选项 id
 */
function buildSectors(options, themeIdx, excludeIds) {
  const n = options.length
  const excluded = excludeIds || []
  const colored = options.map((o, i) => ({
    id: o.id,
    text: o.text,
    weight: o.weight || 1,
    color: themeColor(themeIdx, i, n)
  }))
  const active = colored.filter((o) => excluded.indexOf(o.id) === -1)
  const total = active.reduce((sum, o) => sum + o.weight, 0)
  let start = 0
  return active.map((o) => {
    const angle = (TAU * o.weight) / total
    const sector = {
      id: o.id,
      text: o.text,
      weight: o.weight,
      color: o.color,
      textColor: textColorFor(o.color),
      start,
      end: start + angle,
      mid: start + angle / 2,
      angle
    }
    start += angle
    return sector
  })
}

/** 按权重随机选出获胜扇区下标 */
function pickWinner(sectors, rnd) {
  const random = rnd || Math.random
  const total = sectors.reduce((sum, s) => sum + s.weight, 0)
  let r = random() * total
  for (let i = 0; i < sectors.length; i++) {
    r -= sectors[i].weight
    if (r < 0) return i
  }
  return sectors.length - 1
}

/** 当前角度下指针指向的扇区下标 */
function sectorIndexAt(sectors, angle) {
  const local = mod(POINTER_ANGLE - angle, TAU)
  for (let i = 0; i < sectors.length; i++) {
    if (local >= sectors[i].start && local < sectors[i].end) return i
  }
  return sectors.length - 1
}

/**
 * 先决定结果，再倒推动画：
 * 在获胜扇区内部（留出 14% 边距，避免压线）随机选一个落点，
 * 计算出让指针恰好指向该落点所需的最终角度，并额外多转 4~6 圈。
 */
function planSpin(sectors, idx, fromAngle, rnd) {
  const random = rnd || Math.random
  const s = sectors[idx]
  const t = s.start + s.angle * (0.14 + 0.72 * random())
  const finalMod = mod(POINTER_ANGLE - t, TAU)
  const delta = mod(finalMod - fromAngle, TAU)
  const turns = 4 + Math.floor(random() * 3)
  return {
    from: fromAngle,
    to: fromAngle + delta + turns * TAU,
    duration: 4600 + random() * 600
  }
}

const easeOutQuart = (p) => 1 - Math.pow(1 - p, 4)

module.exports = {
  TAU,
  POINTER_ANGLE,
  MAX_OPTIONS,
  MIN_OPTIONS,
  MAX_WEIGHT,
  THEMES,
  mod,
  themeColor,
  textColorFor,
  buildSectors,
  pickWinner,
  sectorIndexAt,
  planSpin,
  easeOutQuart
}

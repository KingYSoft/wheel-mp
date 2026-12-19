/**
 * 转盘绘制（Canvas 2D）
 * 注意：不使用 measureText —— 社区有真机/预览中返回 0 的反馈，
 * 这里用字符宽度估算来缩小字号和截断文字，行为在所有端上一致。
 */
const { TAU } = require('./wheel')

const INK = '#2B2D42'
const CORAL = '#FF5A3C'

function estimateWidth(text, fontSize) {
  let w = 0
  const chars = Array.from(text)
  for (let i = 0; i < chars.length; i++) {
    w += chars[i].charCodeAt(0) > 255 ? 1 : 0.6
  }
  return w * fontSize
}

function fitText(text, fontSize, maxWidth) {
  if (estimateWidth(text, fontSize) <= maxWidth) return text
  const chars = Array.from(text)
  while (chars.length > 1 && estimateWidth(chars.join('') + '…', fontSize) > maxWidth) {
    chars.pop()
  }
  return chars.join('') + '…'
}

function geometry(size) {
  const c = size / 2
  const R0 = c - 20 // 外圈半径，四周留出阴影与指针空间
  const rim = R0 * 0.085 // 外圈厚度
  const R = R0 - rim // 转盘半径
  const hub = R * 0.19 // 中心按钮半径
  return { c, R0, rim, R, hub }
}

/**
 * @param ctx   Canvas 2D 上下文（已按 dpr 缩放，使用逻辑像素）
 * @param g     { size, sectors, angle, kick, spinning, now }
 */
function drawWheel(ctx, g) {
  const size = g.size
  const sectors = g.sectors
  const angle = g.angle
  const kick = g.kick || 0
  const spinning = !!g.spinning
  const now = g.now || 0
  const { c, R0, rim, R, hub } = geometry(size)

  ctx.clearRect(0, 0, size, size)
  ctx.save()
  ctx.translate(c, c)

  // 1. 外圈 + 投影
  ctx.save()
  ctx.shadowColor = 'rgba(43,45,66,0.30)'
  ctx.shadowBlur = 16
  ctx.shadowOffsetY = 6
  ctx.beginPath()
  ctx.arc(0, 0, R0, 0, TAU)
  ctx.fillStyle = INK
  ctx.fill()
  ctx.restore()

  // 2. 外圈彩灯：转动时交替闪烁
  const LIGHTS = 20
  const phase = spinning ? Math.floor(now / 140) % 2 : 0
  const lr = R0 - rim / 2
  for (let i = 0; i < LIGHTS; i++) {
    const a = (i / LIGHTS) * TAU
    const lit = i % 2 === phase
    ctx.beginPath()
    ctx.arc(Math.cos(a) * lr, Math.sin(a) * lr, rim * 0.22, 0, TAU)
    ctx.fillStyle = lit ? '#FFE066' : '#6C6F8C'
    ctx.fill()
  }

  // 3. 转盘本体（随 angle 旋转）
  ctx.save()
  ctx.rotate(angle)
  if (!sectors.length) {
    ctx.beginPath()
    ctx.arc(0, 0, R, 0, TAU)
    ctx.fillStyle = '#E9E4DA'
    ctx.fill()
  } else {
    for (let i = 0; i < sectors.length; i++) {
      const s = sectors[i]
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, R, s.start, s.end)
      ctx.closePath()
      ctx.fillStyle = s.color
      ctx.fill()
    }
    if (sectors.length > 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'
      ctx.lineWidth = 2
      for (let i = 0; i < sectors.length; i++) {
        const s = sectors[i]
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(Math.cos(s.start) * R, Math.sin(s.start) * R)
        ctx.stroke()
      }
    }
    const baseFs = Math.max(12, Math.min(19, R * 0.115))
    const maxW = R * 0.93 - hub * 1.5
    for (let i = 0; i < sectors.length; i++) {
      const s = sectors[i]
      const arcH = s.angle * R * 0.55
      if (arcH < 9) continue // 扇区太窄，不绘制文字
      const preferredFs = Math.max(10, Math.min(baseFs, arcH * 0.66))
      // 长文字优先缩小字号，达到可读下限后才省略。
      const textWidth = estimateWidth(s.text, preferredFs)
      const fs = textWidth > maxW ? Math.max(8, preferredFs * maxW / textWidth) : preferredFs
      ctx.save()
      ctx.rotate(s.mid)
      ctx.fillStyle = s.textColor
      ctx.font = 'bold ' + fs + 'px sans-serif'
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(fitText(s.text, fs, maxW), R * 0.92, 0)
      ctx.restore()
    }
  }
  ctx.restore()

  // 4. 立体感：径向高光/暗角 + 内描边
  const grad = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R)
  grad.addColorStop(0, 'rgba(255,255,255,0.18)')
  grad.addColorStop(1, 'rgba(0,0,0,0.10)')
  ctx.beginPath()
  ctx.arc(0, 0, R, 0, TAU)
  ctx.fillStyle = grad
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, 0, R, 0, TAU)
  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  ctx.stroke()

  if (!sectors.length) {
    ctx.fillStyle = '#8D8A99'
    ctx.font = '14px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('请先添加选项', 0, -hub * 2.2)
  }

  // 5. 中心按钮
  ctx.save()
  ctx.shadowColor = 'rgba(43,45,66,0.35)'
  ctx.shadowBlur = 10
  ctx.shadowOffsetY = 3
  ctx.beginPath()
  ctx.arc(0, 0, hub + 4, 0, TAU)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.restore()
  const hg = ctx.createLinearGradient(0, -hub, 0, hub)
  hg.addColorStop(0, '#FF8A5C')
  hg.addColorStop(1, '#FF4D3A')
  ctx.beginPath()
  ctx.arc(0, 0, hub, 0, TAU)
  ctx.fillStyle = hg
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold ' + Math.round(hub * 0.62) + 'px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(spinning ? '···' : 'GO', 0, 1)

  // 6. 指针：每经过一条分隔线被“拨”一下
  const pr = R0 * 0.062
  const py = -R0 + 2
  const pointerPath = () => {
    ctx.beginPath()
    ctx.moveTo(-pr * 0.9, pr * 0.4)
    ctx.lineTo(0, pr * 3.3)
    ctx.lineTo(pr * 0.9, pr * 0.4)
    ctx.closePath()
    ctx.moveTo(pr, 0)
    ctx.arc(0, 0, pr, 0, TAU)
  }
  ctx.save()
  ctx.translate(0, py)
  ctx.rotate(-kick * 0.42)
  ctx.save()
  ctx.shadowColor = 'rgba(43,45,66,0.35)'
  ctx.shadowBlur = 8
  ctx.shadowOffsetY = 3
  pointerPath()
  ctx.fillStyle = '#FFFFFF'
  ctx.strokeStyle = '#FFFFFF'
  ctx.lineWidth = 5
  ctx.lineJoin = 'round'
  ctx.fill()
  ctx.stroke()
  ctx.restore()
  pointerPath()
  ctx.fillStyle = CORAL
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, 0, pr * 0.38, 0, TAU)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.restore()

  ctx.restore()
}

module.exports = { drawWheel, fitText, estimateWidth, geometry }

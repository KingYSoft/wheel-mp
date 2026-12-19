/**
 * 核心算法测试：node tests/wheel.test.js
 * 1. 动画终点一定落在预先选定的扇区内（含随机起始角度、不同权重）
 * 2. 抽中频率与权重成正比
 * 3. 颜色分配：相邻扇区（含首尾）颜色不同
 */
const assert = require('assert')
const { buildSectors, pickWinner, planSpin, sectorIndexAt, themeColor, THEMES, TAU } = require('../utils/wheel')

const mk = (weights) => weights.map((w, i) => ({ id: 'o' + i, text: '选项' + i, weight: w }))

// 1. 落点正确性
for (const weights of [[1, 1], [1, 1, 1], [1, 2, 3, 4, 5], new Array(24).fill(1), [5, 1, 1, 1, 1, 1, 1]]) {
  const sectors = buildSectors(mk(weights), 0)
  for (let k = 0; k < 20000; k++) {
    const from = Math.random() * 100 - 50
    const idx = pickWinner(sectors)
    const plan = planSpin(sectors, idx, from)
    assert.strictEqual(sectorIndexAt(sectors, plan.to), idx, 'landing mismatch ' + weights)
    assert.ok(plan.to > from + 4 * TAU - 1e-9, 'should spin at least 4 turns')
  }
}

// 2. 权重分布
{
  const sectors = buildSectors(mk([1, 2, 3, 4]), 0)
  const N = 200000
  const hit = [0, 0, 0, 0]
  for (let i = 0; i < N; i++) hit[pickWinner(sectors)]++
  const total = 10
  hit.forEach((h, i) => {
    const expected = (i + 1) / total
    assert.ok(Math.abs(h / N - expected) < 0.01, 'weight distribution off at ' + i)
  })
}

// 3. 淘汰后扇区面积重新归一，颜色保持不变
{
  const opts = mk([1, 1, 1, 1])
  const full = buildSectors(opts, 0)
  const part = buildSectors(opts, 0, ['o1'])
  assert.strictEqual(part.length, 3)
  assert.ok(Math.abs(part[part.length - 1].end - TAU) < 1e-9)
  assert.strictEqual(part[1].color, full[2].color)
}

// 4. 颜色：相邻（含首尾）不同
THEMES.forEach((_, ti) => {
  for (let n = 2; n <= 24; n++) {
    for (let i = 0; i < n; i++) {
      const a = themeColor(ti, i, n)
      const b = themeColor(ti, (i + 1) % n, n)
      assert.notStrictEqual(a, b, 'adjacent same color theme ' + ti + ' n=' + n + ' i=' + i)
    }
  }
})

console.log('all wheel tests passed')

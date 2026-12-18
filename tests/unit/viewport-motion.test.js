import assert from 'node:assert/strict'
import { test } from 'node:test'
import { collectVisibleNodes, columnBounds } from '../../src/viewport-motion.js'

const lanes = [
  { key: 'left', visible: true },
  { key: 'axis', visible: true },
  { key: 'right', visible: true },
  { key: 'hidden', visible: false },
]

test('型号过渡范围同时考虑纵向视口和横向裁剪', () => {
  const columns = columnBounds(lanes, 100, 500, 1, 1)
  const nodes = [
    { id: 'visible', key: 'left', anchor: 50, label: 55 },
    { id: 'outside-x', key: 'right', anchor: 50, label: 55 },
    { id: 'outside-y', key: 'left', anchor: 350, label: 355 },
    { id: 'hidden', key: 'hidden', anchor: 50, label: 55 },
    { id: 'edge', key: 'left', anchor: 108, label: 110 },
  ]
  const viewport = { left: 0, right: 200, top: 0, bottom: 100 }
  assert.deepEqual([...collectVisibleNodes(nodes, viewport, columns)], ['visible', 'edge'])
  assert.deepEqual([...collectVisibleNodes(nodes, { ...viewport, bottom: 0 }, columns)], [])
})

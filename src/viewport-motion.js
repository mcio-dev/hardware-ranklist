// 统一给型号文字与圆点预留少量边距，避免边缘处的动画突然切断。
export function collectVisibleNodes(nodes, viewport, columns) {
  const visible = new Set()
  if (viewport.bottom <= viewport.top || viewport.right <= viewport.left) return visible

  for (const node of nodes) {
    const column = columns.get(node.key)
    if (!column || column.right <= viewport.left || column.left >= viewport.right) continue

    const top = Math.min(node.anchor - 6, node.label - 11)
    const bottom = Math.max(node.anchor + 6, node.label + 11)
    if (top < viewport.bottom && bottom > viewport.top) visible.add(node.id)
  }
  return visible
}

export function columnBounds(lanes, axisWidth, chartWidth, leftCount, rightCount) {
  const twoSides = leftCount > 0 && rightCount > 0
  const available = Math.max(0, chartWidth - axisWidth)
  const result = new Map()
  let left = 0
  let pastAxis = false
  for (const lane of lanes) {
    const width =
      lane.key === 'axis'
        ? axisWidth
        : !lane.visible
          ? 0
          : twoSides
            ? available / 2 / (pastAxis ? rightCount : leftCount)
            : available / Math.max(1, leftCount + rightCount)
    if (width > 0) result.set(lane.key, { left, right: left + width })
    if (lane.key === 'axis') pastAxis = true
    left += width
  }
  return result
}

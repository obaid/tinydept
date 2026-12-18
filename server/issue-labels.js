const nameOf = (label) => (typeof label === 'string' ? label : label?.name)?.toLowerCase()

// A missing filter is the original "all issues" behavior.
export function matchingLabels(filter, labels) {
  if (!filter || !Array.isArray(labels)) return []
  const present = new Set(labels.map(nameOf))
  return filter.map(nameOf).filter((name) => present.has(name))
}

export function sameFilter(left = [], right = []) {
  return left.length === right.length && matchingLabels(left, right).length === left.length
}

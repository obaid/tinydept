// Split at Git file boundaries, never at a hunk or a line of file content.
// Keep the original headers (including quoted paths) in the visible patch.
function fileName(chunk) {
  const header = chunk.split('\n', 1)[0]
  const labels =
    chunk
      .slice(0, chunk.indexOf('\n@@') < 0 ? chunk.length : chunk.indexOf('\n@@'))
      .match(/^\+\+\+ (.+)|^--- (.+)/gm) || []
  const path = labels
    .reverse()
    .map((l) => l.slice(4).trimEnd())
    .find((p) => p !== '/dev/null')
  if (path) return path.replace(/^("?)[ab]\//, '$1')
  const rename = chunk.match(/^(?:rename|copy) to (.+)$/m)
  if (rename) return rename[1]
  const pair = header.match(/^diff --git a\/(.+) b\/\1$/)
  return pair?.[1] || header.replace(/^diff --git /, '') || 'Patch'
}

export function filesFromPatch(patch) {
  if (!patch) return []
  return patch.split(/(?=^diff --git )/m).map((text) => {
    const lines = text.split('\n')
    if (lines.at(-1) === '') lines.pop()
    let added = 0,
      removed = 0,
      hunk = false
    for (const line of lines) {
      if (line.startsWith('@@ ')) hunk = true
      else if (hunk && line.startsWith('+')) added++
      else if (hunk && line.startsWith('-')) removed++
    }
    const mode = /^new file mode /m.test(text)
      ? 'Added'
      : /^deleted file mode /m.test(text)
        ? 'Deleted'
        : /^rename from /m.test(text)
          ? 'Renamed'
          : /^copy from /m.test(text)
            ? 'Copied'
            : 'Modified'
    return {
      name: fileName(text),
      mode,
      added,
      removed,
      lines,
      binary: /^(GIT binary patch|Binary files )/m.test(text),
    }
  })
}

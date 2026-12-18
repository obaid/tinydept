export const formats = [
  'png',
  'jpg',
  'jpeg',
  'webp',
  'pdf',
  'docx',
  'txt',
  'md',
  'markdown',
  'csv',
  'json',
  'yaml',
  'yml',
]
export const fileType = (name) => name.split('.').pop().toLowerCase()
export const maxFiles = 6
export function referenceIssue(files) {
  if (files.length > maxFiles) return 'Attach up to six references.'
  for (const file of files) {
    if (
      !file.name ||
      file.name.length > 160 ||
      /[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(file.name)
    )
      return 'Choose a shorter filename without control characters or slashes.'
    if (!file.name.includes('.') || !formats.includes(fileType(file.name)))
      return 'Unsupported file. Choose a PNG, JPEG, WebP, PDF, DOCX, text, Markdown, CSV, JSON or YAML file.'
    if (!file.size) return file.name + ' is empty.'
    if (file.size > 5 * 1024 * 1024) return file.name + ' exceeds 5 MB.'
  }
  if (files.reduce((sum, f) => sum + f.size, 0) > 10 * 1024 * 1024)
    return 'References exceed 10 MB combined.'
  return ''
}

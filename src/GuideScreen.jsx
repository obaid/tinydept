import React from 'react'

// Include both views in the installed guide so it works without the public website.
const images = import.meta.glob(
  '../docs/images/{today,board,decision,rules,assign,factories,access,knowledge,preview}*.webp',
  {
    eager: true,
    import: 'default',
  },
)
const heights = {
  today: [646, 1042],
  board: [1090, 1918],
  decision: [1046, 1069],
  rules: [781, 883],
  assign: [354, 352],
  factories: [443, 827],
  access: [741, 1606],
  knowledge: [504, 820],
  preview: [968, 1576],
}

export default function GuideScreen({ name, alt, loading = 'lazy' }) {
  const [desktop, mobile] = heights[name]
  const url = (suffix) => images['../docs/images/' + name + suffix + '.webp']
  return (
    <picture>
      <source media="(max-width: 600px)" srcSet={url('-mobile')} width="698" height={mobile} />
      <img src={url('')} width="1459" height={desktop} loading={loading} alt={alt} />
    </picture>
  )
}

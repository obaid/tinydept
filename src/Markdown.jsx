import React, { memo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import './markdown.css'

const plugins = [remarkGfm]
// Reports and repository content are untrusted. No HTML or automatic image
// requests. Only explicit clicks on web links can leave the dashboard.
const components = {
  img: ({ alt }) => alt || null,
  a: ({ href, children }) =>
    /^https?:\/\//i.test(href) ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),
  table: ({ children }) => (
    <div className="mdTable">
      <table>{children}</table>
    </div>
  ),
}
const preview = { ...components, a: ({ children }) => <span>{children}</span>, input: () => null }

export default memo(function Markdown({ children, compact = false }) {
  return (
    <div className={compact ? 'md mdCompact' : 'md'}>
      <ReactMarkdown skipHtml remarkPlugins={plugins} components={compact ? preview : components}>
        {children || ''}
      </ReactMarkdown>
    </div>
  )
})

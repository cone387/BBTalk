import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeSanitize from 'rehype-sanitize'
import type { Components } from 'react-markdown'
import rehypeSearchHighlight from '../utils/searchHighlight'

interface MarkdownRendererProps {
  content: string
  className?: string
  search?: string
}

const components: Components = {
  h1: ({ children }) => (
    <h1 className="text-xl font-bold text-gray-900 my-3">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="text-lg font-bold text-gray-900 my-2">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="text-base font-semibold text-gray-900 my-2">{children}</h3>
  ),
  h4: ({ children }) => (
    <h4 className="text-sm font-semibold text-gray-900 my-1">{children}</h4>
  ),
  h5: ({ children }) => (
    <h5 className="text-sm font-semibold text-gray-900 my-1">{children}</h5>
  ),
  h6: ({ children }) => (
    <h6 className="text-sm font-semibold text-gray-900 my-1">{children}</h6>
  ),
  p: ({ children }) => (
    <p className="text-gray-800 leading-relaxed text-[15px] my-1">{children}</p>
  ),
  strong: ({ children }) => <strong className="font-bold">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  code: ({ className, children, ...props }) => {
    const isBlock = className?.includes('language-') || false
    if (isBlock) {
      return (
        <code className={`text-sm ${className ?? ''}`} {...props}>
          {children}
        </code>
      )
    }
    return (
      <code className="md-inline-code" {...props}>
        {children}
      </code>
    )
  },
  pre: ({ children }) => (
    <pre
      tabIndex={0}
      aria-label="代码，可横向滚动"
      className="md-code-block subtle-scrollbar my-2 max-w-full overflow-x-auto rounded-lg p-3 whitespace-pre [overflow-wrap:normal]"
    >
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div tabIndex={0} role="region" aria-label="表格，可横向滚动" className="my-3 max-w-full overflow-x-auto">
      <table className="min-w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border border-gray-300 bg-gray-50 p-2 text-left whitespace-nowrap">{children}</th>,
  td: ({ children }) => <td className="border border-gray-200 p-2 whitespace-nowrap">{children}</td>,
  blockquote: ({ children }) => (
    <blockquote className="md-blockquote pl-3.5 my-2 rounded-r-lg py-2 pr-3">
      {children}
    </blockquote>
  ),
  a: ({ children, href, ...props }) => (
    <a
      className="theme-primary-text hover:underline"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      {...props}
    >
      {children}
    </a>
  ),
  ul: ({ className, children, ...props }) => {
    const isTaskList = className?.includes('contains-task-list')
    return (
      <ul className={`${isTaskList ? 'md-task-list' : 'list-disc pl-5'} my-1 ${className ?? ''}`.trim()} {...props}>
        {children}
      </ul>
    )
  },
  ol: ({ children }) => (
    <ol className="list-decimal pl-5 my-1">{children}</ol>
  ),
  li: ({ className, children, ...props }) => (
    <li className={`text-gray-800 text-[15px] my-0.5 ${className ?? ''}`.trim()} {...props}>
      {children}
    </li>
  ),
}

export default function MarkdownRenderer({ content, className, search = '' }: MarkdownRendererProps) {
  return (
    <div className={`min-w-0 max-w-full [overflow-wrap:anywhere] ${className ?? ''}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSanitize, [rehypeSearchHighlight, { search }]]}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}

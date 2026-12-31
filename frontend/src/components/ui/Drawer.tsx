import Icon from './Icon'
import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'

export interface DrawerProps {
  visible: boolean
  position?: 'left' | 'right' | 'top' | 'bottom'
  width?: string
  onClose: () => void
  children: React.ReactNode
  title?: string
  className?: string
}

const Drawer: React.FC<DrawerProps> = ({
  visible,
  position = 'right',
  width = '24rem',
  onClose,
  children,
  title,
  className = ''
}) => {
  useEffect(() => {
    if (visible) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }
    
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [visible])
  
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && visible) {
        onClose()
      }
    }
    
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [visible, onClose])
  
  if (!visible) return null
  
  const positionStyles = {
    right: 'right-0 top-0 h-full',
    left: 'left-0 top-0 h-full',
    top: 'top-0 left-0 w-full',
    bottom: 'bottom-0 left-0 w-full'
  }
  
  const animationStyles = {
    right: visible ? 'translate-x-0' : 'translate-x-full',
    left: visible ? 'translate-x-0' : '-translate-x-full',
    top: visible ? 'translate-y-0' : '-translate-y-full',
    bottom: visible ? 'translate-y-0' : 'translate-y-full'
  }
  
  const node = (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title || '抽屉面板'}>
      {/* 背景遮罩 */}
      <div
        className="absolute inset-0 bg-black bg-opacity-50 transition-opacity duration-300"
        onClick={onClose}
      />
      
      {/* 抽屉内容 */}
      <div
        className={`
          absolute flex flex-col bg-white shadow-xl transition-transform duration-300
          ${positionStyles[position]}
          ${animationStyles[position]}
          ${className}
        `}
        style={{
          background: 'var(--color-surface)',
          color: 'var(--color-ink)',
          ...(position === 'left' || position === 'right'
            ? { width, maxWidth: '100vw' }
            : { height: width, maxHeight: '100dvh' }),
        }}
      >
        {/* 头部 */}
        {title && (
          <div className="shrink-0 px-6 py-4 border-b" style={{ borderColor: 'var(--color-line)' }}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold" style={{ color: 'var(--color-ink)' }}>{title}</h3>
              <button
                type="button"
                onClick={onClose}
                className="app-icon-button"
                aria-label="关闭"
              >
                <Icon name="close" className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" />
              </button>
            </div>
          </div>
        )}
        
        {/* 内容 */}
        <div className="min-h-0 flex-1 overflow-y-auto safe-area-pb">
          {children}
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node
}

export default Drawer

import Icon from '../ui/Icon'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import AppBrand from '../AppBrand'
import { getPublicSetting } from '../../config'

const destinations = [
  { path: '/', label: '记录', icon: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5' },
  { path: '/calendar', label: '日历', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
  { path: '/settings', label: '设置', icon: 'M12 8a4 4 0 100 8 4 4 0 000-8M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z' },
  { path: '/settings/appearance', label: '外观', icon: 'M12 3a9 9 0 100 18h1.5a2.5 2.5 0 000-5H12a2 2 0 01-2-2V13a1 1 0 011-1h6a4 4 0 004-4 5 5 0 00-5-5h-4zM7.5 11.5h.01M9.5 7.5h.01M14.5 7.5h.01' },
  { path: '/settings/tags', label: '标签', icon: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z' },
  { path: '/settings/welcome', label: '扉页', icon: 'M5 4h14v16H5zM8 8h8M8 12h6M8 16h4' },
  { path: '/settings/privacy', label: '隐私', icon: 'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4' },
  { path: '/settings/data', label: '数据', icon: 'M12 3v12m-4-4l4 4 4-4M4 16v5h16v-5' },
  { path: '/settings/storage', label: '存储', icon: 'M4 5h16v6H4zM4 13h16v6H4zM8 8h.01M8 16h.01' },
  { path: '/settings/status', label: '状态', icon: 'M3 12h4l3-8 4 16 3-8h4' },
]

export default function WorkspaceSidebar({ active, children, footer, isPublic = false }: {
  active: string; children?: ReactNode; footer?: ReactNode; isPublic?: boolean
}) {
  const navigate = useNavigate()
  const visibleDestinations = isPublic ? destinations.slice(0, 1)
    : active.startsWith('/settings') ? destinations : destinations.slice(0, 3)
  return <aside aria-label="桌面侧栏" className="workspace-sidebar">
    <div className="workspace-brand"><AppBrand /></div>
    {children && <div className="workspace-sidebar-content subtle-scrollbar">{children}</div>}
    <nav aria-label="工作区导航" className="workspace-nav">
      {visibleDestinations.map(item => <button key={item.path} type="button"
        aria-current={active === item.path ? 'page' : undefined}
        onClick={() => navigate(isPublic && item.path === '/' ? '/public' : item.path)}
        className="workspace-nav-link">
        <Icon aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"><path d={item.icon} /></Icon>
        {item.label}
      </button>)}
    </nav>
    <div className="workspace-sidebar-footer">{footer || <span>{getPublicSetting('VITE_SITE_COPYRIGHT') || `${getPublicSetting('VITE_SITE_NAME')} · 记录与回顾`}</span>}</div>
  </aside>
}

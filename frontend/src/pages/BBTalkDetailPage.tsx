import Icon from '../components/ui/Icon'
import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { bbtalkApi } from '../services/api/bbtalkApi'
import type { Attachment, BBTalk } from '../types'
import BBTalkEditor from '../components/BBTalkEditor'
import BBTalkItem from '../components/BBTalkItem'
import ImagePreview from '../components/ImagePreview'
import { getCurrentUser } from '../services/auth'
import WorkspaceSidebar from '../components/layout/WorkspaceSidebar'

export default function BBTalkDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [bbtalk, setBBTalk] = useState<BBTalk | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [previewImage, setPreviewImage] = useState<{ src: string; alt: string; images?: { src: string; alt: string }[] } | null>(null)
  const [readOnly, setReadOnly] = useState(!getCurrentUser())
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [copyTip, setCopyTip] = useState(false)
  const currentUser = getCurrentUser()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    const loadBBTalk = async () => {
      if (!id) {
        setError('无效的 BBTalk ID')
        setIsLoading(false)
        return
      }

      try {
        setIsLoading(true)
        setError(null)
        // 已登录时优先尝试获取完整详情接口，否则调用公开详情接口
        let data: BBTalk
        if (currentUser) {
          try {
            data = await bbtalkApi.getBBTalk(id)
            if (active) setReadOnly(false)
          } catch (error: any) {
            if (![401, 403, 404].includes(error.status)) throw error
            data = await bbtalkApi.getPublicBBTalk(id)
            if (active) setReadOnly(true)
          }
        } else {
          data = await bbtalkApi.getPublicBBTalk(id)
        }
        if (active) setBBTalk(data)
      } catch (err: any) {
        console.error('加载 BBTalk 失败:', err)
        if (active) setError(err.message || '加载失败，请检查网络后重试')
      } finally {
        if (active) setIsLoading(false)
      }
    }

    loadBBTalk()
    return () => { active = false }
  }, [id, currentUser, attempt])

  if (isLoading) {
    return (
      <div className="app-page min-h-screen flex items-center justify-center" role="status" aria-live="polite">
        <div className="text-center">
          <div className="animate-spin rounded-full h-11 w-11 border-2 border-gray-200 mx-auto mb-4" style={{ borderTopColor: 'var(--color-primary)' }}></div>
          <p className="text-sm" style={{ color: 'var(--color-muted)' }}>加载中...</p>
        </div>
      </div>
    )
  }

  if (error || !bbtalk) {
    return (
      <div className="app-page min-h-screen flex items-center justify-center p-4">
        <div className="app-surface text-center max-w-md w-full p-8">
          <div className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: 'var(--color-subtle)', color: 'var(--color-faint)' }}>
            <Icon className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </Icon>
          </div>
          <h2 className="text-xl font-semibold mb-2" style={{ color: 'var(--color-ink)' }}>暂时无法打开记录</h2>
          <p role="alert" className="text-sm mb-6" style={{ color: 'var(--color-muted)' }}>{error || '该记录可能已被删除、设为私密或需要登录查看'}</p>
          <div className="flex flex-wrap gap-3 justify-center">
            <button type="button" onClick={() => setAttempt(v => v + 1)} className="app-button theme-primary-soft">重新加载</button>
            <Link
              to={currentUser ? '/' : '/public'}
              className="app-button app-button--secondary"
            >
              返回首页
            </Link>
            {!currentUser && (
              <Link
                to={`/login?next=/detail/${id}`}
                className="app-button app-button--primary"
              >
                前往登录
              </Link>
            )}
          </div>
        </div>
      </div>
    )
  }

  const handleSaveEdit = async (data: {
    content: string
    expectedUpdatedAt?: string
    tags: string[]
    attachments: Attachment[]
    visibility: 'public' | 'private' | 'friends'
  }) => {
    setIsSaving(true)
    try {
      const tagObjects = data.tags.map(tagName => ({
        id: '',
        name: tagName,
        color: '',
        sortOrder: 0,
        createdAt: '',
        updatedAt: '',
        isDeleted: false,
      }))
      const updated = await bbtalkApi.updateBBTalk(
        bbtalk.id,
        {
          content: data.content,
          tags: tagObjects,
          visibility: data.visibility,
          attachments: data.attachments,
        },
        data.expectedUpdatedAt ?? bbtalk.updatedAt,
      )
      setBBTalk(updated)
      setIsEditing(false)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="app-page workspace-layout">
      <WorkspaceSidebar active="/" isPublic={!currentUser} />
      <main className="settings-content">
        {/* 窄窗口收起侧栏后保留返回入口。桌面通过侧栏导航。 */}
        <div className="mb-4 flex items-center justify-between lg:hidden">
          <button
            type="button"
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1)
              } else {
                navigate(currentUser ? '/' : '/public')
              }
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm transition-colors hover:bg-[var(--color-hover)]"
            style={{ color: 'var(--color-ink-secondary)' }}
          >
            <Icon className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </Icon>
            返回
          </button>

          <Link
            to={currentUser ? '/' : '/public'}
            className="inline-flex min-h-11 items-center px-2 text-sm font-medium theme-primary-text hover:underline"
          >
            查看全部记录
          </Link>
        </div>

        {/* 完整的碎碎念卡片 */}
        {isEditing ? (
          <div className="feed-surface rounded-2xl p-4 sm:p-6">
            <BBTalkEditor
              editing={bbtalk}
              isPublishing={isSaving}
              onPublish={handleSaveEdit}
              onCancelEdit={() => setIsEditing(false)}
            />
          </div>
        ) : (
          <BBTalkItem
            bbtalk={bbtalk}
            isPublic={readOnly}
            onEdit={readOnly ? undefined : () => setIsEditing(true)}
            onPreviewImage={setPreviewImage}
            onShareSuccess={() => {
              setCopyTip(true)
              setTimeout(() => setCopyTip(false), 2000)
            }}
          />
        )}

        {/* 复制成功浮动提示 */}
        {copyTip && (
          <div role="status" aria-live="polite" className="fixed top-20 left-1/2 z-50 animate-fade-in">
            <div
              className="flex items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-medium shadow-lg"
              style={{
                background: 'var(--color-surface)',
                borderColor: 'var(--color-success-border)',
                color: 'var(--color-success-text)',
              }}
            >
              <Icon className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </Icon>
              <span>链接已复制</span>
            </div>
          </div>
        )}

        {/* 图片预览 */}
        {previewImage && (
          <ImagePreview
            src={previewImage.src}
            alt={previewImage.alt}
            images={previewImage.images}
            onClose={() => setPreviewImage(null)}
          />
        )}
      </main>
    </div>
  )
}

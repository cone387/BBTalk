import { useEffect, useState } from 'react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import SettingsLayout from '../components/layout/SettingsLayout'
import Button from '../components/ui/Button'
import Icon from '../components/ui/Icon'
import Modal from '../components/ui/Modal'
import { useActionFeedback } from '../hooks/useActionFeedback'
import { useAppDispatch, useAppSelector } from '../store/hooks'
import { loadTags } from '../store/slices/tagSlice'
import { tagApi } from '../services/api'
import type { Tag } from '../types'

const PRESET_COLORS = [
  '#3B82F6', '#8B5CF6', '#EC4899', '#EF4444', '#F59E0B',
  '#10B981', '#06B6D4', '#6366F1', '#F97316', '#84CC16',
]

function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5" role="radiogroup" aria-label="标签颜色">
      {PRESET_COLORS.map(color => {
        const selected = value.toLowerCase() === color.toLowerCase()
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`颜色 ${color}`}
            onClick={() => onChange(color)}
            className="flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-110"
            style={{
              background: color,
              boxShadow: selected ? `0 0 0 2px var(--color-surface), 0 0 0 4px ${color}` : undefined,
            }}
          >
            {selected && (
              <Icon className="h-4 w-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </Icon>
            )}
          </button>
        )
      })}
    </div>
  )
}

function SortableTagRow({
  tag,
  onEdit,
  onDelete,
}: {
  tag: Tag
  onEdit: (tag: Tag) => void
  onDelete: (tag: Tag) => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: tag.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    borderColor: 'var(--color-line)',
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-3 border-b px-4 py-3 last:border-b-0"
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`拖动排序：${tag.name}`}
        className="app-icon-button !min-h-9 !min-w-9 cursor-grab touch-none active:cursor-grabbing"
      >
        <svg aria-hidden="true" className="h-4 w-3" viewBox="0 0 8 16" fill="currentColor">
          <circle cx="2" cy="2" r="1.5" /><circle cx="6" cy="2" r="1.5" />
          <circle cx="2" cy="8" r="1.5" /><circle cx="6" cy="8" r="1.5" />
          <circle cx="2" cy="14" r="1.5" /><circle cx="6" cy="14" r="1.5" />
        </svg>
      </button>

      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold"
        style={{
          color: `color-mix(in srgb, ${tag.color || '#3B82F6'} 70%, var(--color-ink))`,
          background: `color-mix(in srgb, ${tag.color || '#3B82F6'} 16%, transparent)`,
        }}
      >
        #
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" style={{ color: 'var(--color-ink)' }}>{tag.name}</p>
        <p className="text-xs" style={{ color: 'var(--color-muted)' }}>
          {tag.bbtalkCount ? `${tag.bbtalkCount} 条记录` : '暂无记录'}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button variant="ghost" size="small" onClick={() => onEdit(tag)}>
          编辑
        </Button>
        <Button variant="ghost" size="small" style={{ color: 'var(--color-danger-text)' }} onClick={() => onDelete(tag)}>
          删除
        </Button>
      </div>
    </div>
  )
}

export default function TagManagementPage() {
  const dispatch = useAppDispatch()
  const { tags: storeTags, isLoading } = useAppSelector(state => state.tag)
  const [items, setItems] = useState<Tag[]>(storeTags)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState(PRESET_COLORS[0])
  const [editingTag, setEditingTag] = useState<Tag | null>(null)
  const [editName, setEditName] = useState('')
  const [editColor, setEditColor] = useState(PRESET_COLORS[0])
  const [modalError, setModalError] = useState('')
  const [saving, setSaving] = useState(false)
  const feedback = useActionFeedback()

  useEffect(() => {
    void dispatch(loadTags())
  }, [dispatch])

  useEffect(() => {
    setItems(storeTags)
  }, [storeTags])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = items.findIndex(t => t.id === active.id)
    const newIndex = items.findIndex(t => t.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return
    const reordered = arrayMove(items, oldIndex, newIndex)
    setItems(reordered)
    const saveOrder = async () => {
      await tagApi.reorderTags(reordered.map(t => t.id))
      await dispatch(loadTags()).unwrap()
    }
    void saveOrder().catch(() => {
      feedback.report('标签排序保存失败，请重试', saveOrder)
      void dispatch(loadTags())
    })
  }

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = newName.trim().replace(/^#/, '')
    if (!trimmed) return
    setSaving(true)
    setModalError('')
    try {
      await tagApi.createTag({ name: trimmed, color: newColor })
      setNewName('')
      setNewColor(PRESET_COLORS[0])
      setCreating(false)
      await dispatch(loadTags()).unwrap()
    } catch (error) {
      setModalError(error instanceof Error ? error.message : '创建标签失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  const openEdit = (tag: Tag) => {
    setModalError('')
    setEditingTag(tag)
    setEditName(tag.name)
    setEditColor(tag.color || PRESET_COLORS[0])
  }

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editingTag) return
    const trimmed = editName.trim().replace(/^#/, '')
    if (!trimmed) return
    setSaving(true)
    setModalError('')
    try {
      await tagApi.updateTag(editingTag.id, { name: trimmed, color: editColor })
      setEditingTag(null)
      await dispatch(loadTags()).unwrap()
    } catch (error) {
      setModalError(error instanceof Error ? error.message : '保存标签失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = (tag: Tag) => {
    feedback.confirm({
      title: '删除标签',
      message: `确定删除标签「#${tag.name}」？已关联的记录不会被删除，仅移除该标签。`,
      confirmLabel: '确认删除',
      action: async () => {
        await tagApi.deleteTag(tag.id)
        await dispatch(loadTags()).unwrap()
      },
    })
  }

  return (
    <SettingsLayout
      title="标签管理"
      description="重命名、更换颜色或拖动调整标签顺序，让碎碎念井井有条。"
      active="/settings/tags"
      action={
        <Button variant="primary" onClick={() => { setModalError(''); setCreating(true) }}>
          <Icon className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14" />
          </Icon>
          新建标签
        </Button>
      }
    >
      {feedback.feedback}
      <div className="settings-body">
        <section className="settings-panel">
          {isLoading && items.length === 0 ? (
            <div className="p-8 text-center text-sm" style={{ color: 'var(--color-muted)' }}>
              加载标签中…
            </div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium" style={{ color: 'var(--color-ink)' }}>还没有标签</p>
              <p className="mt-1.5 text-sm" style={{ color: 'var(--color-muted)' }}>
                点击右上角「新建标签」，或在写碎碎念时直接输入 #标签名 创建。
              </p>
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={items.map(t => t.id)} strategy={verticalListSortingStrategy}>
                <div>
                  {items.map(tag => (
                    <SortableTagRow
                      key={tag.id}
                      tag={tag}
                      onEdit={openEdit}
                      onDelete={handleDelete}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </section>
      </div>

      {/* 新建标签弹窗 */}
      <Modal
        visible={creating}
        title="新建标签"
        onClose={() => { if (!saving) { setCreating(false); setModalError('') } }}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => { setCreating(false); setModalError('') }} disabled={saving}>取消</Button>
            <Button variant="primary" loading={saving} disabled={!newName.trim()} onClick={handleCreate}>创建</Button>
          </div>
        }
      >
        <form onSubmit={handleCreate} className="space-y-5">
          {modalError && <p role="alert" className="status-banner status-banner--danger !p-3">{modalError}</p>}
          <div>
            <label htmlFor="new-tag-name" className="app-field-label">标签名称</label>
            <input
              id="new-tag-name"
              type="text"
              value={newName}
              onChange={e => { setNewName(e.target.value); if (modalError) setModalError('') }}
              placeholder="例如：灵感、读书、日常"
              maxLength={32}
              autoFocus
              className="app-input"
            />
          </div>
          <div>
            <span className="app-field-label">标签颜色</span>
            <ColorPicker value={newColor} onChange={setNewColor} />
          </div>
        </form>
      </Modal>

      {/* 编辑标签弹窗 */}
      <Modal
        visible={Boolean(editingTag)}
        title="编辑标签"
        onClose={() => { if (!saving) { setEditingTag(null); setModalError('') } }}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => { setEditingTag(null); setModalError('') }} disabled={saving}>取消</Button>
            <Button variant="primary" loading={saving} disabled={!editName.trim()} onClick={handleSaveEdit}>保存</Button>
          </div>
        }
      >
        <form onSubmit={handleSaveEdit} className="space-y-5">
          {modalError && <p role="alert" className="status-banner status-banner--danger !p-3">{modalError}</p>}
          <div>
            <label htmlFor="edit-tag-name" className="app-field-label">标签名称</label>
            <input
              id="edit-tag-name"
              type="text"
              value={editName}
              onChange={e => { setEditName(e.target.value); if (modalError) setModalError('') }}
              maxLength={32}
              autoFocus
              className="app-input"
            />
          </div>
          <div>
            <span className="app-field-label">标签颜色</span>
            <ColorPicker value={editColor} onChange={setEditColor} />
          </div>
        </form>
      </Modal>
    </SettingsLayout>
  )
}

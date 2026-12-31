import { useRef, useState } from 'react'
import Modal from '../components/ui/Modal'
import Button from '../components/ui/Button'

type Failure = { message: string; retry?: () => Promise<unknown> }
type Confirmation = { title: string; message: string; action: () => Promise<unknown>; confirmLabel?: string }
function readable(message: string) {
  return message.replace(/Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed/gi, '网络连接失败，请检查网络后重试')
}
export function useActionFeedback() {
  const [failure, setFailure] = useState<Failure | null>(null)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const generation = useRef(0)
  const report = (message: string, retry?: Failure['retry']) => {
    generation.current += 1
    setFailure({ message: readable(message), retry })
  }
  const confirm = (value: Confirmation) => {
    if (busyRef.current) return
    generation.current += 1
    setFailure(null)
    setConfirmation(value)
  }
  const run = async (action: () => Promise<unknown>, close: boolean) => {
    if (busyRef.current) return
    const version = generation.current
    busyRef.current = true; setBusy(true)
    try {
      await action()
      if (version === generation.current) {
        setFailure(null)
        if (close) setConfirmation(null)
      }
    } catch (error) {
      if (version === generation.current) setFailure({
        message: readable(error instanceof Error ? error.message : typeof error === 'string' ? error : '操作失败，请重试'),
        retry: action,
      })
    } finally { busyRef.current = false; setBusy(false) }
  }
  const dismiss = () => {
    if (busyRef.current) return
    generation.current += 1
    setConfirmation(null); setFailure(null)
  }
  const errorPanel = failure && <div role="alert" className="status-banner status-banner--danger my-3 !p-3">
    <p className="break-words">{failure.message}</p>
    {!confirmation && <div className="mt-2 flex flex-wrap gap-2">
      {failure.retry && <button type="button" disabled={busy} className="min-h-[44px] rounded-lg border px-3 text-sm font-medium disabled:opacity-50" style={{ borderColor: 'var(--color-danger-border)' }} onClick={() => { void run(failure.retry!, false) }}>{busy ? '正在重试…' : '重试操作'}</button>}
      <button type="button" disabled={busy} className="min-h-[44px] rounded-lg px-3 text-sm" onClick={dismiss}>关闭提示</button>
    </div>}
  </div>
  return {
    report, confirm, dismiss,
    feedback: <>
      {!confirmation && errorPanel}
      <Modal
        visible={Boolean(confirmation)}
        title={confirmation?.title}
        onClose={dismiss}
        footer={
          <div className="flex justify-end gap-2.5">
            <Button type="button" variant="secondary" disabled={busy} onClick={dismiss}>取消</Button>
            <Button
              type="button"
              variant="danger"
              disabled={busy}
              onClick={() => { if (confirmation) void run(confirmation.action, true) }}
            >
              {busy ? '处理中…' : failure ? '重试操作' : confirmation?.confirmLabel ?? '确认'}
            </Button>
          </div>
        }
      >
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed" style={{ color: 'var(--color-ink-secondary)' }}>{confirmation?.message}</p>
        {errorPanel}
      </Modal>
    </>,
  }
}

import { useEffect, useRef, useState } from 'react'
import { imageCacheService } from '../services/cache/imageCache'

interface UserAvatarProps {
  src?: string | null
  label: string
  className?: string
  textClassName?: string
}

/**
 * Rewrite stored API attachment URLs (including legacy/canonical domain origins)
 * to same-origin relative paths so JWT-authenticated fetch succeeds without CORS/ORB errors.
 */
export function resolveAvatarUrl(raw: string): { url: string; requiresAuth: boolean } {
  const trimmed = raw.trim()
  if (!trimmed) return { url: '', requiresAuth: false }
  try {
    const parsed = new URL(trimmed, typeof window !== 'undefined' ? window.location.origin : 'http://localhost')
    if (parsed.pathname.startsWith('/api/v1/attachments/')) {
      return {
        url: `${parsed.pathname.replace(/\/(preview|download|content)\/$/, '/$1')}${parsed.search}`,
        requiresAuth: true,
      }
    }
  } catch {
    // Keep original URL if not parseable
  }
  return { url: trimmed, requiresAuth: false }
}

export default function UserAvatar({
  src,
  label,
  className = 'h-9 w-9',
  textClassName = 'text-sm',
}: UserAvatarProps) {
  const initial = (label || 'B').trim().slice(0, 1).toUpperCase()
  const resolved = src ? resolveAvatarUrl(src) : { url: '', requiresAuth: false }
  const [objectUrl, setObjectUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const urlRef = useRef<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setFailed(false)

    if (!resolved.url || !resolved.requiresAuth) {
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current)
        urlRef.current = null
      }
      setObjectUrl(null)
      return
    }

    const load = async () => {
      try {
        const blob = await imageCacheService.getOrFetch(resolved.url)
        if (cancelled) return
        if (!blob) {
          setFailed(true)
          return
        }
        if (urlRef.current) URL.revokeObjectURL(urlRef.current)
        const nextUrl = URL.createObjectURL(blob)
        urlRef.current = nextUrl
        setObjectUrl(nextUrl)
      } catch {
        if (!cancelled) setFailed(true)
      }
    }

    void load()
    return () => {
      cancelled = true
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current)
        urlRef.current = null
      }
    }
  }, [resolved.url, resolved.requiresAuth])

  const imgSrc = resolved.requiresAuth ? objectUrl : resolved.url

  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold theme-primary-soft ${className}`}
    >
      {imgSrc && !failed ? (
        <img
          src={imgSrc}
          alt={label}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span aria-hidden="true" className={textClassName}>{initial}</span>
      )}
    </span>
  )
}

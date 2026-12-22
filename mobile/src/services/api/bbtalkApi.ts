import { normalizeAttachmentUrl } from '../attachmentUrl';
import { apiClient } from './apiClient';
import { getApiBaseUrl } from '../../config';
import type { BBTalk, BBTalkPage, Attachment, Comment, CommentPage } from '../../types';

function transformAttachment(data: any): Attachment {
  const apiBase = getApiBaseUrl();
  // BBTalk 存储的 attachment JSON 里 url 可能是裸存储路径（如 "2026/05/xxx.jpg"）
  // 优先用 preview_url/download_url，其次用 uid 构造 preview URL，最后才用 url 字段
  let url = data.preview_url || data.download_url || '';

  if (url) {
    // 替换 host 为用户配置的 apiBase（防止后端返回内网/localhost 地址）
    if (url.startsWith('http://') || url.startsWith('https://')) {
      try {
        const parsed = new URL(url);
        const base = new URL(apiBase);
        if (/^\/api\/v1\/attachments\/files\/[^/]+\/(preview|download|content)\/?$/.test(parsed.pathname)) {
          parsed.protocol = base.protocol;
          parsed.host = base.host;
          parsed.port = base.port;
          url = parsed.toString();
        }
      } catch {}
    } else if (url.startsWith('/')) {
      url = apiBase + url;
    }
  } else if (data.uid || data.id) {
    // 用 uid 构造 preview URL
    url = `${apiBase}/api/v1/attachments/files/${data.uid || data.id}/preview`;
  } else if (data.url && (data.url.startsWith('http') || data.url.startsWith('/'))) {
    // 兼容旧数据：url 是完整 URL 或相对路径
    url = data.url.startsWith('/') ? apiBase + data.url : data.url;
  }
  const rawType = data.type || 'file';
  const mime = String(data.mime_type || '').toLowerCase();
  const fname = String(data.original_filename || data.filename || '').toLowerCase();
  let normalizedType: Attachment['type'] = rawType;
  if (rawType === 'file') {
    if (mime.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/.test(fname)) normalizedType = 'video';
    else if (mime.startsWith('audio/') || /\.(m4a|mp3|wav|aac|ogg)$/.test(fname)) normalizedType = 'audio';
    else if (mime.startsWith('image/') || /\.(jpe?g|png|gif|webp|heic)$/.test(fname)) normalizedType = 'image';
  }
  return {
    uid: data.uid || data.id || '',
    url: normalizeAttachmentUrl(url, apiBase),
    type: normalizedType,
    filename: data.filename,
    originalFilename: data.original_filename,
    fileSize: data.file_size,
    mimeType: data.mime_type,
  };
}

function transformComment(c: any): Comment {
  return { uid: c.uid, user: c.user, userDisplayName: c.user_display_name || '',
    userAvatar: c.user_avatar || '', userUsername: c.user_username || '',
    content: c.content, createdAt: c.create_time, updatedAt: c.update_time };
}

export function transformBBTalk(data: any): BBTalk {
  return {
    id: data.uid,
    content: data.content,
    visibility: data.visibility === 'public' ? 'public' : 'private',
    tags: (data.tags || []).map((t: any) => ({
      id: t.uid,
      name: t.name,
      color: t.color,
      sortOrder: t.sort_order,
      bbtalkCount: t.bbtalk_count,
    })),
    attachments: (data.attachments || []).map(transformAttachment),
    context: data.context || {},
    isPinned: data.is_pinned || false,
    commentCount: data.comment_count || 0,
    commentPreview: Array.isArray(data.comment_preview) ? data.comment_preview.map(transformComment) : undefined,
    commentsRevision: data.comments_revision,
    createdAt: data.create_time,
    updatedAt: data.update_time,
  };
}

export const bbtalkApi = {
  async getBBTalk(uid: string, options?: { signal?: AbortSignal }): Promise<BBTalk> {
    const endpoint = `/api/v1/bbtalk/${encodeURIComponent(uid)}`;
    return transformBBTalk(await (options?.signal ? apiClient.get<any>(endpoint, undefined, options) : apiClient.get<any>(endpoint)));
  },
  async getBBTalks(params?: {
    page?: number;
    search?: string;
    tags?: string[];
    created_on?: string;
    created_from?: string;
    created_to?: string;
  }, options?: { signal?: AbortSignal }): Promise<BBTalkPage> {
    const data = await (options ? apiClient.get<any>('/api/v1/bbtalk', params, options) : apiClient.get<any>('/api/v1/bbtalk', params));
    return {
      totalCount: data.total_count,
      total: data.total,
      page: data.page,
      page_size: data.page_size,
      has_more: data.has_more,
      items: data.items.map(transformBBTalk),
    };
  },

  async createBBTalk(data: {
    submissionKey?: string;
    content: string;
    tags?: string[];
    attachments?: Attachment[];
    visibility?: 'public' | 'private';
    context?: Record<string, any>;
  }, options?: { signal?: AbortSignal }): Promise<BBTalk> {
    const payload: any = {
      content: data.content,
      tags: data.tags?.length ? data.tags : undefined,
      context: {
        ...data.context,
        source: { client: 'BBTalk Mobile', version: '1.0', platform: 'mobile' },
      },
    };

    if (data.attachments?.length) {
      payload.attachments = data.attachments.map((a) => ({
        uid: a.uid, url: a.url, type: a.type,
        filename: a.filename, original_filename: a.originalFilename,
        file_size: a.fileSize, mime_type: a.mimeType,
      }));
    }
    if (data.visibility) payload.visibility = data.visibility === 'public' ? 'public' : 'private';

    const headers = data.submissionKey ? { 'Idempotency-Key': data.submissionKey } : undefined;
    const response = await (options?.signal
      ? apiClient.post<any>('/api/v1/bbtalk', payload, headers, options)
      : apiClient.post<any>('/api/v1/bbtalk', payload, headers));
    return transformBBTalk(response);
  },

  async updateBBTalk(uid: string, bbtalk: Partial<BBTalk>, expectedUpdatedAt?: string, options?: { signal?: AbortSignal }): Promise<BBTalk> {
    const payload: any = {};
    if (bbtalk.content !== undefined) payload.content = bbtalk.content;
    if (bbtalk.context !== undefined) payload.context = bbtalk.context;
    if (bbtalk.tags !== undefined) payload.tags = bbtalk.tags.map(t => t.name);
    if (bbtalk.visibility) payload.visibility = bbtalk.visibility === 'public' ? 'public' : 'private';
    if (bbtalk.attachments !== undefined) {
      payload.attachments = bbtalk.attachments.map(a => ({
        uid: a.uid, url: a.url, type: a.type,
        filename: a.filename, original_filename: a.originalFilename,
        file_size: a.fileSize, mime_type: a.mimeType,
      }));
    }
    const headers = expectedUpdatedAt ? { 'If-Match': expectedUpdatedAt } : undefined;
    const data = await (options?.signal
      ? apiClient.patch<any>(`/api/v1/bbtalk/${uid}`, payload, headers, options)
      : apiClient.patch<any>(`/api/v1/bbtalk/${uid}`, payload, headers));
    return transformBBTalk(data);
  },

  async submissionStatus(key: string): Promise<BBTalk> {
    return transformBBTalk(await apiClient.get<any>('/api/v1/bbtalk/submission-status', { key }));
  },

  async deleteBBTalk(uid: string): Promise<void> {
    await apiClient.delete(`/api/v1/bbtalk/${uid}`);
  },

  async getPublicBBTalks(params?: { page?: number }): Promise<BBTalkPage> {
    const data = await apiClient.get<any>('/api/v1/bbtalk/public', params);
    return {
      totalCount: data.total_count,
      total: data.total,
      page: data.page,
      page_size: data.page_size,
      has_more: data.has_more,
      items: data.items.map(transformBBTalk),
    };
  },

  async togglePin(uid: string): Promise<BBTalk> {
    const data = await apiClient.post<any>(`/api/v1/bbtalk/${uid}/pin`);
    return transformBBTalk(data);
  },

  async getDateCounts(params?: { year?: number; month?: number }): Promise<{ date: string; count: number }[]> {
    return apiClient.get<{ date: string; count: number }[]>('/api/v1/bbtalk/date-counts', params);
  },

  async getOnThisDay(tz?: string, limit = 10): Promise<{ date: string; timezone: string; items: BBTalk[] }> {
    let timezone = tz;
    if (!timezone) {
      try {
        timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      } catch {
        timezone = 'UTC';
      }
    }
    const data = await apiClient.get<any>('/api/v1/bbtalk/review/on-this-day', { tz: timezone, limit });
    return {
      date: data?.date || '',
      timezone: data?.timezone || timezone,
      items: Array.isArray(data?.items) ? data.items.map(transformBBTalk) : [],
    };
  },

  async getRandomReview(excludeUid?: string, limit = 1): Promise<{ items: BBTalk[]; total: number }> {
    const params: Record<string, any> = { limit };
    if (excludeUid) params.exclude_uid = excludeUid;
    const data = await apiClient.get<any>('/api/v1/bbtalk/review/random', params);
    return {
      items: Array.isArray(data?.items) ? data.items.map(transformBBTalk) : [],
      total: Number(data?.total || 0),
    };
  },

  async getCommentPage(bbtalkUid: string, page = 1): Promise<CommentPage> {
    const data = await apiClient.get<any>(`/api/v1/bbtalk/${bbtalkUid}/comments`, { page, page_size: 20 });
    return { total: data.total, page: data.page, page_size: data.page_size,
      has_more: data.has_more, items: data.items.map(transformComment), revision: data.revision };
  },

  async createComment(bbtalkUid: string, content: string): Promise<Comment> {
    const data = await apiClient.post<any>(`/api/v1/bbtalk/${bbtalkUid}/comments`, { content });
    return {
      uid: data.uid,
      user: data.user,
      userDisplayName: data.user_display_name || '',
      userAvatar: data.user_avatar || '',
      userUsername: data.user_username || '',
      content: data.content,
      createdAt: data.create_time,
      updatedAt: data.update_time,
    };
  },

  async deleteComment(bbtalkUid: string, commentUid: string): Promise<void> {
    await apiClient.delete(`/api/v1/bbtalk/${bbtalkUid}/comments/${commentUid}`);
  },
};

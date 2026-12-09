// عميل API موحد للواجهة — معالجة أخطاء بمغلف واحد
export type ApiErrorData = { code: string; message: string }

export class ApiClientError extends Error {
  code: string
  status: number
  constructor(status: number, data: ApiErrorData) {
    super(data.message)
    this.code = data.code
    this.status = status
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  })
  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }
  if (!res.ok) {
    const err = (data as { error?: ApiErrorData } | null)?.error
    throw new ApiClientError(res.status, err || { code: 'UNKNOWN', message: `HTTP ${res.status}` })
  }
  return data as T
}

export const api = {
  get: <T>(url: string) => request<T>(url),
  post: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(url: string, body?: unknown) =>
    request<T>(url, { method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) }),
}

export async function apiErrorMessage(e: unknown): Promise<string> {
  if (e instanceof ApiClientError) return e.message
  if (e instanceof Error && e.message === 'Failed to fetch') {
    return 'تعذر الوصول للخادم. تحقق من تشغيل النظام.'
  }
  return 'حدث خطأ غير متوقع.'
}

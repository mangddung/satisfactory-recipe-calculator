let currentLang = 'ko'

export function setApiLang(lang: string) {
  currentLang = lang
}

// 단일 HTML 버전에서만 등록됨: 서버 대신 HTML 안의 데이터로 답함 (standalone/localApi.ts)
export interface LocalApi {
  icons: Record<string, string>
  fetch(url: string, options: RequestInit | undefined, lang: string): Promise<unknown>
}

let localApi: LocalApi | null = null

export function setLocalApi(api: LocalApi) {
  localApi = api
}

export function getIconUrl(iconPath: string | null): string | undefined {
  if (!iconPath) return undefined
  if (localApi) return localApi.icons[iconPath]
  return `/api/icons/${iconPath}`
}

// thrown on non-2xx; body = parsed JSON error response (null if not JSON)
export type ApiError = Error & { status: number; body: unknown }

export async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  if (localApi) return localApi.fetch(url, options, currentLang) as Promise<T>
  const sep = url.includes('?') ? '&' : '?'
  const res = await fetch(`${url}${sep}lang=${encodeURIComponent(currentLang)}`, options)
  if (!res.ok) {
    const err = new Error(`API ${url} failed: ${res.status}`) as ApiError
    err.status = res.status
    err.body = await res.json().catch(() => null)
    throw err
  }
  return res.json()
}

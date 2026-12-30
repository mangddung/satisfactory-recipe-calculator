import { STANDALONE } from './standalone'

// 단일 HTML 버전(file://)에서는 쿠키가 저장되지 않아 localStorage 를 씀
export function setCookie(name: string, value: string) {
  if (STANDALONE) return localStorage.setItem(name, value)
  const exp = new Date()
  exp.setFullYear(exp.getFullYear() + 1)
  document.cookie = `${name}=${encodeURIComponent(value)};expires=${exp.toUTCString()};path=/`
}

export function getCookie(name: string): string | null {
  if (STANDALONE) return localStorage.getItem(name)
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return m ? decodeURIComponent(m[1]) : null
}

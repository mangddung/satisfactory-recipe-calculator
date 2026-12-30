// 단일 HTML 버전의 백엔드 대역: HTML 에 들어 있는 데이터로 /api/* 요청에 답함
import type { LocalApi } from '../api'
import type { Building, Conveyor, CraftableItem, Extractor, GameConstants, Item, Plan, Recipe } from '../types'
import { calculate, type CalcData, type CalcRequest } from './calculate'
import { getPlans, updatePlans } from './planFile'

interface Responses {
  '/api/items': { items: Item[] }
  '/api/recipes': { recipes: Recipe[] }
  '/api/buildings': { buildings: Building[] }
  '/api/extractors': { extractors: Record<string, Extractor> }
  '/api/conveyors': { conveyors: Conveyor[] }
  '/api/game-constants': GameConstants
  '/api/items/craftable': { items: CraftableItem[] }
}

const data: {
  languages: { languages: string[]; default: string }
  names: Record<string, Record<string, string>>
  defaultRecipes: Record<string, string>
  icons: Record<string, string>
  responses: Responses
} = JSON.parse(document.getElementById('game-data')!.textContent!)

// {id, displayName} 를 가진 항목의 이름을 요청 언어로 바꾼 복사본
function localize<T>(value: T, names: Record<string, string>): T {
  if (Array.isArray(value)) return value.map((v) => localize(v, names)) as T
  if (value === null || typeof value !== 'object') return value
  const copy = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, localize(v, names)]))
  if ('displayName' in copy) copy.displayName = names[copy.id] ?? copy.displayName
  return copy as T
}

function get<K extends keyof Responses>(url: K, lang: string): Responses[K] {
  return localize(data.responses[url], data.names[lang] ?? {})
}

const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((v) => [v.id, v]))

function calcData(lang: string): CalcData {
  return {
    items: byId(get('/api/items', lang).items),
    recipes: byId(get('/api/recipes', lang).recipes),
    buildings: byId(get('/api/buildings', lang).buildings),
    extractors: Object.values(get('/api/extractors', lang).extractors),
    constants: data.responses['/api/game-constants'],
    defaultRecipes: data.defaultRecipes,
  }
}

function craftable(lang: string) {
  const { items } = get('/api/items/craftable', lang)
  // 이름순이 언어마다 달라 다시 정렬 (calculator.py get_craftable_items 와 같은 기준)
  items.sort((a, b) =>
    (a.techTier ?? 99) - (b.techTier ?? 99) || (a.displayName < b.displayName ? -1 : a.displayName > b.displayName ? 1 : 0),
  )
  return { items }
}

async function handlePlans(url: string, options?: RequestInit) {
  if (options?.method === 'POST') {
    const plan: Plan = { ...JSON.parse(options.body as string), id: String(Date.now()), createdAt: new Date().toISOString() }
    await updatePlans((plans) => [...plans, plan])
    return plan
  }
  if (options?.method === 'DELETE') {
    const id = url.split('/')[3]
    if (id) {
      await updatePlans((plans) => plans.filter((p) => p.id !== id))
    } else {
      // 초기화: 플랜 전부 + 브라우저에 남은 설정(언어·컨베이어·채굴기 등)
      await updatePlans(() => [])
      Object.keys(localStorage).filter((k) => k.startsWith('sc_')).forEach((k) => localStorage.removeItem(k))
    }
    return { ok: true }
  }
  return { plans: getPlans() }
}

export const localApi: LocalApi = {
  icons: data.icons,
  async fetch(url, options, lang) {
    if (url.startsWith('/api/plans')) return handlePlans(url, options)
    if (url === '/api/languages') return data.languages
    if (url === '/api/items/craftable') return craftable(lang)
    if (url === '/api/calculate') return calculate(JSON.parse(options!.body as string) as CalcRequest, calcData(lang))
    return get(url as keyof Responses, lang)
  },
}

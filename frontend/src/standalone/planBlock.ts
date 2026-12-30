import type { Plan } from '../types'

// HTML 안에서 저장된 플랜이 들어가는 자리. 빌드가 이 블록을 앱 코드보다 앞(<head>)에 넣으므로 첫 번째 것이 진짜
const OPEN = '<script id="saved-plans" type="application/json">'
const CLOSE = '</script>'

export const EMPTY_PLAN_BLOCK = `${OPEN}[]${CLOSE}`

function blockRange(html: string): [number, number] {
  const start = html.indexOf(OPEN)
  if (start < 0) throw new Error('WRONG_FILE')
  const from = start + OPEN.length
  return [from, html.indexOf(CLOSE, from)]
}

export function readPlans(html: string): Plan[] {
  return JSON.parse(html.slice(...blockRange(html)))
}

export function embedPlans(html: string, plans: Plan[]): string {
  const [from, to] = blockRange(html)
  // '<' 를 이스케이프해 플랜 이름에 </script> 가 있어도 HTML 이 깨지거나 실행되지 않게 함
  return html.slice(0, from) + JSON.stringify(plans).replace(/</g, '\\u003c') + html.slice(to)
}

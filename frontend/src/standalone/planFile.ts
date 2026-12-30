// 플랜을 지금 열려 있는 HTML 파일 안에 저장.
// Chrome·Edge: File System Access API 로 파일을 직접 고침 (처음 한 번 파일 선택 + 브라우저 허용 필요)
// Firefox·Safari: 직접 쓰기를 지원하지 않아 플랜이 담긴 새 HTML 을 내려받음
import type { Plan } from '../types'
import { CAN_SAVE_IN_PLACE, FILE_NAME } from '../utils/standalone'
import { embedPlans, readPlans } from './planBlock'

type WritableHandle = FileSystemFileHandle & {
  requestPermission(options: { mode: 'readwrite' }): Promise<PermissionState>
}
type PickerWindow = typeof window & {
  showOpenFilePicker(options: object): Promise<WritableHandle[]>
}

// 앱이 화면을 그리기 전의 원본 HTML (이 모듈은 렌더보다 먼저 실행됨)
const source = `<!doctype html>\n${document.documentElement.outerHTML}`

let plans = readPlans(source)
let handle: WritableHandle | undefined

export const getPlans = () => plans

// 고른 파일을 기억해 두면 다음에 열었을 때 파일을 다시 고르지 않고 허용만 누르면 됨
function handleStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('satisfactory-calculator', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('handles')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const request = run(open.result.transaction('handles', mode).objectStore('handles'))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    }
  })
}

async function getHandle(): Promise<WritableHandle> {
  const key = location.pathname
  handle ??= await handleStore<WritableHandle | undefined>('readonly', (s) => s.get(key)).catch(() => undefined)
  if (!handle) {
    const [picked] = await (window as PickerWindow).showOpenFilePicker({
      types: [{ description: 'HTML', accept: { 'text/html': ['.html', '.htm'] } }],
    })
    if (picked.name !== FILE_NAME) throw new Error('WRONG_FILE')
    readPlans(await (await picked.getFile()).text()) // 이 앱의 파일이 아니면 여기서 실패
    handle = picked
    await handleStore('readwrite', (s) => s.put(picked, key)).catch(() => undefined)
  }
  if ((await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('PERMISSION_DENIED')
  return handle
}

export async function updatePlans(change: (plans: Plan[]) => Plan[]): Promise<void> {
  if (!CAN_SAVE_IN_PLACE) {
    plans = change(plans)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([embedPlans(source, plans)], { type: 'text/html' }))
    link.download = FILE_NAME
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
    return
  }
  const target = await getHandle()
  // 메모리가 아니라 파일의 현재 내용을 고침 → 다른 탭에서 저장한 플랜을 덮어쓰지 않음
  const html = await (await target.getFile()).text()
  const next = change(readPlans(html))
  const writable = await target.createWritable() // close() 때 한 번에 교체되므로 중간에 끊겨도 원본은 그대로
  await writable.write(embedPlans(html, next))
  await writable.close()
  plans = next
}

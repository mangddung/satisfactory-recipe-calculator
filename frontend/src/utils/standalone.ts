// 단일 HTML 버전(vite --mode standalone)인지. 웹 버전 빌드에선 항상 false
export const STANDALONE = import.meta.env.MODE === 'standalone'

// 열려 있는 HTML 파일에 바로 저장할 수 있는 브라우저인지 (Chrome·Edge). 아니면 새 파일을 내려받음
export const CAN_SAVE_IN_PLACE = 'showOpenFilePicker' in window

export const FILE_NAME = decodeURIComponent(location.pathname.split('/').pop() ?? '')

// 단일 HTML 버전 진입점 (npm run build:html). 라우터·초기 설정·관리자 없이 계산기만
import { createRoot } from 'react-dom/client'
import '../index.css'
import { setLocalApi } from '../api'
import AppShell from '../AppShell'
import CalculatorPage from '../pages/calculator/CalculatorPage'
import { localApi } from './localApi'

setLocalApi(localApi)

createRoot(document.getElementById('root')!).render(
  <AppShell>
    <CalculatorPage />
  </AppShell>,
)

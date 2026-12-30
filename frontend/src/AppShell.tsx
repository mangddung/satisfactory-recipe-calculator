import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ConfigProvider, theme } from 'antd'
import koKR from 'antd/locale/ko_KR'
import enUS from 'antd/locale/en_US'
import LangProvider from './i18n/LangProvider'
import { useLang } from './i18n'
import { STANDALONE } from './utils/standalone'

// 단일 HTML 버전은 네트워크를 안 쓰므로 인터넷이 끊겨도 요청을 멈추지 않게 함
const networkMode = STANDALONE ? 'always' : 'online'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 1000 * 60, networkMode }, mutations: { networkMode } },
})

function LocalizedShell({ children }: { children: ReactNode }) {
  const { lang } = useLang()
  return (
    <ConfigProvider
      locale={lang === 'ko' ? koKR : enUS}
      theme={{
        algorithm: theme.darkAlgorithm,
        // antd 는 파생색 계산에 실제 색 값이 필요해 var() 불가 — index.css --accent 와 같은 값 유지
        token: { colorPrimary: '#e8b84b', borderRadius: 6 },
      }}
    >
      {children}
    </ConfigProvider>
  )
}

// 웹 버전(App.tsx)과 단일 HTML 버전(standalone/main.tsx)이 같이 쓰는 데이터·언어·테마 껍데기
export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <LangProvider>
        <LocalizedShell>{children}</LocalizedShell>
      </LangProvider>
    </QueryClientProvider>
  )
}

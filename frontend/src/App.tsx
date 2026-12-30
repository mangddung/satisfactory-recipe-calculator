import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Spin } from 'antd'
import AppShell from './AppShell'
import CalculatorPage from './pages/calculator/CalculatorPage'
import SetupPage from './pages/setup/SetupPage'
import { useSetupStatus } from './api/setup'

// admin is dev-server only: in `npm run build` this branch is dropped, so admin code never reaches the bundle
const AdminPage = import.meta.env.DEV ? lazy(() => import('./pages/admin/AdminPage')) : null

// until the first setup is done, every page except /setup redirects there
function SetupGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const { data, isPending } = useSetupStatus()
  if (pathname === '/setup') return children
  if (isPending) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-app)' }}>
        <Spin />
      </div>
    )
  }
  // status error -> let the page render and show its own errors
  if (data && !data.configured) return <Navigate to="/setup" replace />
  return children
}

export default function App() {
  return (
    <AppShell>
      <BrowserRouter>
        <SetupGate>
          <Routes>
            <Route path="/" element={<CalculatorPage />} />
            {AdminPage && <Route path="/admin/*" element={<Suspense><AdminPage /></Suspense>} />}
            <Route path="/setup" element={<SetupPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </SetupGate>
      </BrowserRouter>
    </AppShell>
  )
}

import { lazy, Suspense } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { Spinner } from './components/ui'
import { NewCardAlerts } from './components/NewCardAlerts'
import { ErrorBoundary } from './components/ErrorBoundary'
import { AuthProvider, useAuth } from './lib/auth'
import Board from './pages/Board'
import FormBuilder from './pages/FormBuilder'
const Templates = lazy(() => import('./pages/Templates'))
const Reports = lazy(() => import('./pages/Reports'))
const Importer = lazy(() => import('./pages/Importer'))
import Home from './pages/Home'
import Login from './pages/Login'
import Profile from './pages/Profile'
import Landing from './pages/Landing'
const LegalPage = lazy(() => import('./pages/LegalPage'))
const LegalEditor = lazy(() => import('./pages/LegalEditor'))
const LandingEditor = lazy(() => import('./pages/LandingEditor'))
const LandingPreview = lazy(() => import('./pages/LandingPreview'))
import PublicForm from './pages/PublicForm'

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, refetchOnWindowFocus: true } } })

const Loading = () => <div className="grid min-h-screen place-items-center"><Spinner /></div>

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="grid min-h-screen place-items-center"><Spinner /></div>
  return user ? children : <Navigate to="/login" replace />
}

// HashRouter: GitHub Pages serves static files only, so routes live after the '#'.
export default function App() {
  return (
    <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <HashRouter>
          {window.self === window.top && <NewCardAlerts />}
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/f/:slug" element={<PublicForm />} />
            <Route path="/" element={<Landing />} />
            <Route path="/termos" element={<Suspense fallback={<Loading />}><LegalPage slug="termos" /></Suspense>} />
            <Route path="/privacidade" element={<Suspense fallback={<Loading />}><LegalPage slug="privacidade" /></Suspense>} />
            <Route path="/admin" element={<RequireAuth><Home /></RequireAuth>} />
            <Route path="/admin/site" element={<RequireAuth><Suspense fallback={<Loading />}><LandingEditor /></Suspense></RequireAuth>} />
            <Route path="/preview/landing" element={<Suspense fallback={<Loading />}><LandingPreview /></Suspense>} />
            <Route path="/admin/legal" element={<RequireAuth><Suspense fallback={<Loading />}><LegalEditor /></Suspense></RequireAuth>} />
            <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
            <Route path="/pipe/:pipeId" element={<RequireAuth><Board /></RequireAuth>} />
            <Route path="/pipe/:pipeId/form" element={<RequireAuth><FormBuilder /></RequireAuth>} />
            <Route path="/pipe/:pipeId/reports" element={<RequireAuth><Suspense fallback={<div className="grid min-h-screen place-items-center"><Spinner /></div>}><Reports /></Suspense></RequireAuth>} />
            <Route path="/pipe/:pipeId/import" element={<RequireAuth><Suspense fallback={<div className="grid min-h-screen place-items-center"><Spinner /></div>}><Importer /></Suspense></RequireAuth>} />
            <Route path="/pipe/:pipeId/templates" element={<RequireAuth><Suspense fallback={<div className="grid min-h-screen place-items-center"><Spinner /></div>}><Templates /></Suspense></RequireAuth>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </HashRouter>
        <Toaster position="bottom-right" richColors closeButton />
      </AuthProvider>
    </QueryClientProvider>
    </ErrorBoundary>
  )
}
